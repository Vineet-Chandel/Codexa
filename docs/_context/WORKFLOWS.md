# CodeSarthi — workflows

> User-facing workflows traced end-to-end through the codebase. Each workflow shows the exact sequence of frontend navigation, API calls, backend processing, and data mutations. For API details see [`Backend/docs/API.md`](./Backend/docs/API.md); for model schemas see [`Backend/docs/MODELS.md`](./Backend/docs/MODELS.md).

---

## 1. User registration and onboarding

### 1a. Email/password signup

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/signup)
    participant BE as Backend
    participant DB as MongoDB
    participant Email as Resend

    U->>FE: Fill signup form
    FE->>BE: POST /api/auth/check-username { username }
    BE->>DB: User.findOne({ username })
    BE-->>FE: { available: true/false }

    FE->>BE: POST /api/auth/signup { gmail, password, firstName, lastName, username, ... }
    BE->>BE: Validate fields (validator lib)
    BE->>BE: Hash password (bcryptjs)
    BE->>DB: new User(...).save()
    BE->>BE: user.getJWT() → sign JWT
    BE-->>FE: Set-Cookie: token=JWT, 200 { user }
    FE->>FE: Redux dispatch(addUser(user))
    FE->>FE: Navigate to /app/dashboard
```

### 1b. Google OAuth signup

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/login)
    participant BE as Backend
    participant Google as Google OAuth
    participant DB as MongoDB

    U->>FE: Click "Continue with Google"
    FE->>BE: GET /login/google
    BE-->>FE: 302 → Google consent URL
    FE->>Google: User grants consent
    Google-->>BE: GET /login/google/callback?code=...
    BE->>Google: Exchange code → tokens
    BE->>Google: Verify id_token → { email, name, picture }
    BE->>DB: User.findOne({ gmail: email })
    alt New user
        BE->>DB: Create User with Google profile data
        BE-->>FE: 302 → AT_FRONT/complete-profile + Set-Cookie: token
        FE->>FE: Show CompleteProfile page (username selection)
        U->>FE: Enter username
        FE->>BE: POST /api/auth/complete-profile { username }
        BE->>DB: Update user.username
        BE-->>FE: 200 → Navigate to /app
    else Existing user
        BE-->>FE: 302 → AT_FRONT/app + Set-Cookie: token
    end
```

---

## 2. Team creation and member management

```mermaid
sequenceDiagram
    participant Leader as Team Leader
    participant FE as Frontend (/app/teams)
    participant BE as Backend
    participant DB as MongoDB
    participant Member as Team Member

    Leader->>FE: Create team form
    FE->>BE: POST /api/teams/ { name, description }
    BE->>DB: Create Team { ownerId, createdBy }
    BE->>DB: Create TeamMember { teamId, userId, role: "leader" }
    BE->>DB: Create Conversation { type: "team_general" }
    BE->>DB: Update Team.generalConversationId
    BE-->>FE: 201 { team }

    Leader->>FE: Generate invite link
    FE->>BE: POST /api/teams/:teamId/invite
    BE->>DB: Update Team.inviteCode (nanoid), inviteCodeExpiresAt
    BE-->>FE: { inviteCode, inviteUrl }

    Leader->>Member: Share invite link

    Member->>FE: Open /invite/:code
    FE->>BE: GET /api/teams/invite/:code
    BE->>DB: Team.findOne({ inviteCode, inviteCodeExpiresAt > now })
    BE-->>FE: { team details }
    Member->>FE: Click "Join"
    FE->>BE: POST /api/teams/join { inviteCode }
    BE->>DB: Create TeamMember { role: "member" }
    BE->>DB: Team.memberCount += 1
    BE->>DB: Push userId to generalConversation.members
    BE-->>FE: 200 { team }
```

### Ownership succession (on member leave)

When the team owner leaves, [`teamSuccession.js`](file:///Users/vineetchandel/Developer/Codexa-main/Backend/src/services/teamSuccession.js) handles automatic succession:

1. Find oldest admin → promote to leader
2. If no admin, find oldest active member → promote to leader
3. If no members remain → mark team as archived
4. Log succession event in `TeamAuditLog`
5. Queue `SUCCESSION_NOTIFICATION` email via `EventOutbox`

---

## 3. Project and issue lifecycle

### 3a. Create project → create issue → assign

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/app/projects)
    participant BE as Backend
    participant DB as MongoDB
    participant AI as Gemini AI

    U->>FE: Create project form
    FE->>BE: POST /api/teams/:teamId/projects/ { title, description, priority }
    BE->>DB: Create Project { teamId, createdBy }
    BE-->>FE: 201 { project }

    U->>FE: Create issue within project
    FE->>BE: POST /api/teams/:teamId/projects/:projectId/issues { title, type }
    BE->>DB: Create Issue { projectId, teamId, createdBy, status: "open" }
    Note over BE: Optionally auto-generate verification contract
    BE->>DB: Create EventOutbox { type: "VERIFICATION_CONTRACT_GENERATE", payload: { issueId } }
    BE-->>FE: 201 { issue }

    Note over BE: Outbox processor picks up the event
    BE->>AI: Generate contract from issue title + description
    AI-->>BE: Structured contract (requirements, checkpoints, edge cases)
    BE->>DB: Create VerificationContract { issueId, version: 1, status: "DRAFT" }

    U->>FE: Claim issue (self-assign)
    FE->>BE: POST /api/teams/:teamId/issues/:issueId/claim
    BE->>DB: Issue.assignedTo = userId, assignmentSource = "self_claimed"
    BE->>DB: Create AssignmentEvent
    BE-->>FE: 200 { issue }
```

### 3b. Issue status progression

```
open → in_progress → done → needs_review → changes_requested → done
                                 ↓
                     (verification pipeline)
                                 ↓
              UNVERIFIED → VERIFIED / PARTIALLY_VERIFIED / NOT_VERIFIED / NEEDS_HUMAN_REVIEW
```

---

## 4. Evidence submission and verification (Pramana pipeline)

This is the most complex workflow in the system.

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant FE as Frontend (issue detail)
    participant API as Backend API
    participant DB as MongoDB
    participant Queue as BullMQ
    participant Worker as EvidenceCollectorWorker
    participant Pkg as EvidencePackageService
    participant GH as GitHub API
    participant Engine as VerificationEngine
    participant C as Claimant
    participant S as Skeptic
    participant J as Judge

    Dev->>FE: Select commits, add developer note
    FE->>API: POST /api/issues/:issueId/evidence { artifacts: [{ type: "commit", sha }], notes }
    API->>DB: Create EvidenceSubmission { status: "SUBMITTED", contractId, contractVersion }
    API->>Queue: Enqueue "evidence-collection" job { submissionId, issueId }
    API-->>FE: 202 Accepted

    Queue->>Worker: Process job
    Worker->>DB: submission.status = "COLLECTING_EVIDENCE"

    Worker->>Pkg: collectEvidencePackage({ submissionId, issueId, artifacts })
    Pkg->>DB: Load Issue, VerificationContract, Repository
    Pkg->>GH: For each artifact commit SHA → fetch commit details + file diffs
    Pkg->>GH: Fetch PR reviews, PR comments, CI workflow runs
    Pkg->>Pkg: Compute summaryStats (totalFilesChanged, totalAdditions, testFilesCount)
    Pkg->>Pkg: Compute inputHash (SHA-256 of normalized evidence)
    Pkg-->>Worker: evidencePackage

    Worker->>DB: Save snapshot + inputHash on submission
    Worker->>DB: submission.status = "ANALYZING"

    Worker->>Engine: verifyEvidence(evidencePackage)

    Note over Engine: 1. Extract deterministic facts
    Engine->>Engine: Commit counts, file stats, deleted tests, scope analysis

    Note over Engine: 2. Handle large diffs (>80k chars)
    Engine->>Engine: Summarize non-contract-relevant files

    Note over Engine: 3. Parallel Claimant + Skeptic
    par
        Engine->>C: "Build strongest case FOR verification"
        C-->>Engine: Claimant analysis (with schema validation)
    and
        Engine->>S: "Find evidence AGAINST verification"
        S-->>Engine: Skeptic analysis (with schema validation)
    end

    Note over Engine: 4. Sequential Judge
    Engine->>J: Arbitrate with raw evidence + both analyses + deterministic facts
    J-->>Engine: Final verdict { verdict, confidence, per-checkpoint decisions }

    Note over Engine: 5. Deterministic policy
    Engine->>Engine: aggregateVerdict() + calculateScore()

    Engine-->>Worker: Complete result (verdict, checkpoints, quality metrics, observability)

    Worker->>DB: Create VerificationResult (immutable)
    Worker->>DB: Update EvidenceSubmission.verdictSummary
    Worker->>DB: handleVerificationVerdict() → update Issue.verificationStatus
    Worker->>DB: Create IssueActivity log
    Worker->>DB: Dispatch ProjectNotification (VERIFICATION_COMPLETED)

    FE->>API: GET /api/issues/:issueId/verification
    API->>DB: VerificationResult.findOne({ issueId }).sort({ createdAt: -1 })
    API-->>FE: { verdict, confidence, checkpointVerdicts, claimantAnalysis, skepticAnalysis, judgeVerdict }
```

### Human review override

When a verification result has `humanReviewRequired: true` or status is `NEEDS_HUMAN_REVIEW`:

```mermaid
sequenceDiagram
    participant Leader as Team Leader
    participant FE as Frontend
    participant API as Backend
    participant DB as MongoDB

    Leader->>FE: Review verification result
    Leader->>FE: Click "Approve" or "Reject" with reason
    FE->>API: POST /api/issues/:issueId/evidence/:submissionId/resolve { decision, reason }
    API->>DB: Update VerificationResult.humanReviewDecision { decision, reason, reviewedBy }
    API->>DB: Update VerificationResult.finalStatus
    API->>DB: Update Issue.verificationStatus (HUMAN_APPROVED or HUMAN_REJECTED)
    API->>DB: Create IssueActivity log
    API-->>FE: 200 { updated result }
```

---



```mermaid
graph LR

    A --> B --> C --> D --> E --> F --> G --> H --> I --> J --> K
```

Each step calls a dedicated save endpoint:

| Step | API endpoint | Saved to |
|---|---|---|


| Feature | Endpoint | AI provider |
|---|---|---|

---

## 6. GitHub integration flow

### 6a. Install GitHub App

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant BE as Backend
    participant GH as GitHub

    U->>FE: Click "Connect GitHub"
    FE->>BE: GET /api/github/install
    BE->>BE: Generate state token, save GithubInstallState
    BE-->>FE: 302 → github.com/apps/:slug/installations/new?state=...
    U->>GH: Select repositories to grant access
    GH-->>BE: GET /api/github/setup?installation_id=...&state=...
    BE->>BE: Verify state token
    BE->>DB: Create Repository records for each repo
    BE-->>FE: 302 → frontend with success
```

### 6b. Webhook-driven sync

```mermaid
sequenceDiagram
    participant GH as GitHub
    participant BE as Backend
    participant DB as MongoDB
    participant Worker as githubSyncWorker

    GH->>BE: POST /api/github/webhook/ { event: "push", ... }
    BE->>BE: Verify webhook signature (GITHUB_WEBHOOK_SECRET)
    BE->>DB: Save GithubEvent (idempotency)
    BE->>DB: Create EventOutbox { type: "GITHUB_REPO_SYNC" }

    Note over BE: Outbox processor picks up event
    BE->>Worker: syncRepositoryData(projectId, repositoryId)
    Worker->>GH: Fetch branches, commits, PRs, CI runs
    Worker->>DB: Upsert Branch, Commit, PullRequest, CIExecution documents
    Worker->>DB: Repository.syncStatus = "COMPLETED"
```

---

## 7. Real-time chat (DevConnect)

```mermaid
sequenceDiagram
    participant A as User A (Browser)
    participant WS as WebSocket Server
    participant DB as MongoDB
    participant B as User B (Browser)

    A->>WS: Connect wss://... (JWT in cookie)
    WS->>WS: authenticateSocket(token) → User
    WS->>WS: addSocket(userId, socket)

    A->>WS: { does: "message", conversationId, content, messageType: "text" }
    WS->>WS: messageHandler()
    WS->>DB: Create/find Conversation
    WS->>DB: Create Message { conversation_id, sender_id, content }
    WS->>DB: Update Conversation.lastMessage

    WS->>WS: getSocket(recipientUserId)
    WS->>B: JSON { type: "message", ... }

    Note over WS: Typing indicators
    A->>WS: { does: "typing", conversationId, isTyping: true }
    WS->>B: JSON { type: "typing", isTyping: true }
```

---

## 8. Goal tracking and scheduling (Lakshya)

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/app/goals)
    participant BE as Backend
    participant DB as MongoDB

    U->>FE: Create goal { name, priority, category, targetDate }
    FE->>BE: POST /api/goals { name, status: "Not Started", priority, ... }
    BE->>DB: Create Goals { owner: userId }
    BE-->>FE: 201 { goal }

    U->>FE: Create schedule block
    FE->>BE: POST /api/schedules { title, startTime, endTime, goal: goalId }
    BE->>DB: Create Schedules { owner, goal }
    BE-->>FE: 201 { schedule }

    U->>FE: Update goal progress
    FE->>BE: PUT /api/goals/:id { progress: 75, status: "In Progress" }
    BE->>DB: Update Goals
    BE-->>FE: 200 { goal }

    U->>FE: View schedule analytics
    FE->>BE: GET /api/schedules/analytics
    BE->>DB: Aggregate Schedules by status, time
    BE-->>FE: 200 { completion rate, distribution }
```

---

## 9. Notes and Dev Diary

### Note creation with Shastra AI action

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/app/notes)
    participant BE as Backend
    participant AI as Gemini AI
    participant DB as MongoDB

    U->>FE: Create note with blocks
    FE->>BE: POST /api/notes { title, content, blocks, noteType, tags }
    BE->>DB: Create Note { owner }
    BE-->>FE: 201 { note }

    U->>FE: Click "Shastra AI" on note
    FE->>BE: POST /api/notes/:id/shastra { action }
    BE->>DB: Load note content
    BE->>AI: Process note with Shastra AI
    AI-->>BE: AI-enhanced content
    BE-->>FE: 200 { result }

    U->>FE: Convert note to issue
    FE->>BE: POST /api/notes/:id/convert-to-issue { projectId }
    BE->>DB: Create Issue from note content
    BE->>DB: Update Note.linkedIssueId
    BE-->>FE: 200 { issue }
```

---

## 10. Explore and discovery

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend (/app/explore)
    participant BE as Backend
    participant DB as MongoDB

    U->>FE: Open explore page
    FE->>BE: GET /api/explore/metrics
    BE->>DB: Aggregate user count, project count, issue stats
    BE-->>FE: { totalUsers, totalProjects, ... }

    par
        FE->>BE: GET /api/explore/projects
        BE->>DB: Project.find({ visibility: "public" })
        BE-->>FE: [projects]
    and
        FE->>BE: GET /api/explore/developers
        BE->>DB: User.find() with pagination
        BE-->>FE: [users]
    and
        FE->>BE: GET /api/explore/leaderboard
        BE->>DB: Aggregate by contributions
        BE-->>FE: [rankings]
    end

    U->>FE: Search
    FE->>BE: GET /api/explore/search?q=...
    BE->>DB: Text search across Users, Projects
    BE-->>FE: { users, projects }
```
