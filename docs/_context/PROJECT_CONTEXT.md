# PROJECT_CONTEXT.md — CodeSarthi Single Source of Truth

> **Purpose**: This file is the single source of truth from which all docs pages are written. Every claim is verified against the codebase. Items marked `TODO(verify)` require manual confirmation.
>
> **Last updated**: 2026-09-25

---

## 1. Product summary


**Domain**: `codexa.in`

### Five product sections

| Section | Internal name | Purpose |
|---------|--------------|---------|
| **Project Management** | TeamOS | Teams → Projects → Issues → Verification. AI-generated contracts, 3-agent adversarial verification (Pramana pipeline), GitHub integration, analytics, announcements |
| **Interaction** | DevConnect | Connection requests, real-time chat (WebSocket), attachments, explore/leaderboard, user feed |
| **Dev Diary** | Dev Diary | Goals tracking, notes (block editor), schedules/calendar, folders, convert-note-to-issue |
| **Toolkit** | Toolkit | Tech documentation viewer, flashcards, blog content |

---

## 2. Tech stack

### Frontend

| Technology | Version | Purpose |
|-----------|---------|---------|
| React | 19.2.0 | UI framework |
| React Router DOM | 7.11.0 | SPA routing |
| Vite | 7.2.4 | Build tool + dev server |
| Tailwind CSS | 3.4.19 | Utility-first CSS |
| DaisyUI | 5.5.19 | Tailwind component library |
| Framer Motion | 13.2.0 | Animations |
| GSAP | 3.15.0 | Advanced animations |
| Redux Toolkit | 2.11.2 | Global state management |
| Recharts | 3.10.1 | Data visualization |
| XYFlow | 12.11.6 | Flowcharts / architecture diagrams |
| Mermaid | 11.17.2 | Diagram rendering |
| Monaco Editor | 4.7.0 | Code editor in notes |
| Fuse.js | 7.5.0 | Client-side fuzzy search |
| socket.io-client | 4.8.3 | Legacy WebSocket client |
| Axios | 1.13.2 | HTTP client |
| Radix UI | 1.4.3 | Accessible UI primitives |
| Lucide React | 0.577.0 | Icons |

### Backend

| Technology | Version | Purpose |
|-----------|---------|---------|
| Express | 5.2.1 | HTTP framework |
| Mongoose | 9.0.2 | MongoDB ODM |
| `ws` | 8.20.0 | Native WebSocket server |
| BullMQ | 6.2.0 | Job queue (Redis-backed) |
| `ioredis` | 6.0.0 | Redis client (BullMQ) |
| `redis` | 5.10.0 | Redis client (cache/OTP) |
| `@google/genai` | 2.21.0 | Gemini AI SDK |
| OpenAI SDK | 6.35.0 | OpenAI-compat API (Gemini endpoint) |
| Groq SDK | 1.1.2 | Groq AI (LLaMA models) |
| jsonwebtoken | 9.0.3 | JWT auth |
| bcryptjs | 3.0.3 | Password hashing |
| Cloudinary | 2.9.0 | Image storage |
| Multer | 2.0.2 | File upload parsing |
| Resend | 6.10.0 | Transactional email (primary) |
| Nodemailer | 9.0.5 | Email (legacy/fallback) |
| Razorpay | 2.9.6 | Payment gateway |
| google-auth-library | 11.0.0 | Google OAuth |
| express-rate-limit | 8.6.1 | Rate limiting |
| nanoid | 3.3.4 | Short ID generation |
| jsonrepair | 3.15.0 | Repair malformed JSON from AI |
| Jest | 30.5.1 | Testing |

### Infrastructure

| Component | Technology |
|-----------|-----------|
| Reverse proxy | NGINX (HTTP/2, TLS 1.2+1.3, Let's Encrypt) |
| Container orchestration | Docker Compose (3 services) |
| Database | MongoDB (external managed) |
| Cache / Queue backend | Redis (external managed) |
| CI/CD | None (TODO) |

---

## 3. Architecture

### 3.1 Request flow (HTTP)

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as NGINX :443
    participant FE as Frontend :80
    participant BE as Backend :3000
    participant DB as MongoDB
    participant R as Redis

    B->>N: HTTPS request
    alt Static asset (/)
        N->>FE: proxy_pass
        FE-->>B: HTML/JS/CSS
    else API call (/api/*)
        N->>BE: proxy_pass
        BE->>BE: cookieParser → CORS → userAuth middleware
        BE->>DB: Mongoose query
        BE->>R: Cache read/write (optional)
        BE-->>B: JSON response
    end
```

### 3.2 Async job flow

```mermaid
graph LR
    subgraph "BullMQ (Redis-backed)"
        Q1["evidence-collection queue"]
        Q2["verification-contract-generation queue"]
    end

    subgraph Workers
        ECW["evidenceCollectorWorker"]
        VCW["verificationContractWorker"]
    end

    subgraph "Outbox (MongoDB polling)"
        OP["outboxProcessor<br/>(5s interval)"]
    end

    Q1 --> ECW
    Q2 --> VCW
    ECW -->|"collect → verify → save"| DB[(MongoDB)]
    VCW -->|"analyze → generate → save"| DB

    OP -->|"SUCCESSION_NOTIFICATION"| Resend[Resend Email]
    OP -->|"ADMIN_FALLBACK_NOTIFICATION"| Resend
    OP -->|"GITHUB_REPO_SYNC"| GSW["githubSyncWorker"]
    OP -->|"VERIFICATION_CONTRACT_GENERATE"| CGS["contractGenerationService"]

    GSW -->|"branches, commits, PRs, CI"| GitHub[GitHub API]
    GSW --> DB
    CGS -->|"Gemini AI"| Gemini[Gemini API]
    CGS --> DB
```

### 3.3 Real-time flow (WebSocket)

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as NGINX
    participant WS as ws Server (Backend :3000)
    participant DB as MongoDB

    B->>N: wss://codexa.in/api/ (Upgrade)
    N->>WS: WebSocket upgrade
    WS->>WS: authenticateSocket(JWT from cookie or ?token=)
    WS->>WS: addSocket(userId, socket)

    loop Heartbeat (30s)
        WS->>B: ping
        B->>WS: pong
    end

    B->>WS: {"does":"message", "conversationId", "content", ...}
    WS->>DB: Save Message + update Conversation
    WS->>WS: broadcastService(members, payload)
    WS-->>B: {"type":"message", "conversation", "message"}

    B->>WS: {"does":"typing", "conversationId", "isTyping":true}
    WS-->>B: {"type":"typing", "conversationId", "senderId", "isTyping":true}
```

### 3.4 AI pipeline flow — 3-agent verification (Pramana)

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant API as Backend API
    participant Queue as BullMQ
    participant Worker as evidenceCollectorWorker
    participant Pkg as evidencePackageService
    participant GH as GitHub API
    participant Engine as verificationEngine
    participant C as Claimant (Gemini)
    participant S as Skeptic (Gemini)
    participant J as Judge (Gemini)
    participant Policy as verificationPolicy
    participant DB as MongoDB

    Dev->>API: POST /issues/:id/evidence
    API->>DB: Create EvidenceSubmission (SUBMITTED)
    API->>Queue: Enqueue evidence-collection job
    API-->>Dev: 202 Accepted

    Queue->>Worker: Dequeue
    Worker->>DB: Status → COLLECTING_EVIDENCE
    Worker->>Pkg: collectEvidencePackage()
    Pkg->>GH: Fetch commits, diffs, PR reviews, CI
    Pkg-->>Worker: evidencePackage + inputHash

    Worker->>DB: Status → ANALYZING
    Worker->>Engine: verifyEvidence(evidencePackage)

    Note over Engine: Step 1: Deterministic fact extraction
    Note over Engine: Step 2: Large diff handling (>80k chars)
    Note over Engine: Step 3: Build agent payloads

    par Step 4: Parallel execution
        Engine->>C: Advocate — build case FOR verification
        C-->>Engine: {contract_items[{satisfied, evidence_refs}]}
    and
        Engine->>S: Adversary — find evidence AGAINST
        S-->>Engine: {contract_items[{disputed, severity}]}
    end

    Engine->>J: Step 5: Arbitrate with raw evidence + both analyses
    J-->>Engine: {verdict, confidence, contract_items[{judge_decision}]}

    Engine->>Policy: Step 6: aggregateVerdict() + calculateScore()
    Engine-->>Worker: Full verification result

    Worker->>DB: Save VerificationResult (immutable)
    Worker->>DB: Update Issue.verificationStatus
    Worker->>DB: Dispatch VERIFICATION_COMPLETED notification
```

---

## 4. Folder tree

```
Backend/src/
├── index.js                          # Server entry — Express, route mounting, DB/Redis connect
├── configs/
│   ├── Database.js                   # MongoDB connection (mongoose.connect)
│   ├── redis.js                      # Redis client (node redis)
│   ├── queue.js                      # BullMQ connection (ioredis)
│   ├── verificationPolicy.js         # Deterministic verdict aggregation rules
│   ├── botKnowledge.js               # Shastra AI knowledge base
│   └── uploadPolicy.js               # File upload size/type constraints
├── middlewares/
│   └── userAuth.js                   # JWT cookie auth → req.user
├── middleware/
│   ├── team.js                       # requireTeamMembership, requireTeamLeader, requireTeamLeaderOrAdmin
│   └── issue.js                      # requireIssueOwnerOrLeader
├── models/                           # 45 Mongoose schemas
├── routes/                           # 36 route files
├── controllers/                      # 22 controller files
├── services/
│   ├── verificationEngine.js         # 3-agent AI verification pipeline
│   ├── contractGenerationService.js  # AI contract generation from issue
│   ├── evidencePackageService.js     # Evidence package assembly (GitHub data)
│   ├── verificationLifecycleService.js  # Post-verdict issue updates
│   ├── notificationDispatcher.js     # Project notification dispatch
│   ├── notificationPolicyService.js  # Notification policy rules
│   ├── teamSuccession.js             # Ownership succession on member leave
│   ├── githubService.js              # GitHub API interactions
│   ├── conflictService.js            # PR conflict detection
│   ├── description.service.js        # AI issue description generation
│   └── elevenLabs.service.js         # ElevenLabs TTS integration
├── workers/
│   ├── evidenceCollectorWorker.js    # BullMQ: evidence → verification pipeline
│   ├── verificationContractWorker.js # BullMQ: AI contract generation
│   ├── githubSyncWorker.js           # Sync branches, commits, PRs, CI
│   └── outboxProcessor.js            # Transactional outbox (5s polling)
├── utils/
│   ├── validation.js                 # Request body validation
│   ├── statusMapping.js              # Status enum helpers
│   ├── successionEngine.js           # Succession algorithm
│   ├── handleRouteError.js           # Error handler
│   └── buffer.js                     # Buffer utilities
├── Socket/
│   ├── dualChat.js                   # WebSocket server setup (native ws)
│   ├── Auth/authenticateSocket.js    # WebSocket JWT auth
│   ├── Handlers/
│   │   ├── messageHandler.js         # Chat message processing
│   │   └── typingHandler.js          # Typing indicator broadcast
│   └── Services/
│       ├── MessageService.js         # Message persistence + conversation mgmt
│       ├── BroadcastService.js       # Broadcast to online users
│       ├── OnlineUserManager.js      # Online user tracking
│       ├── HeartbeatService.js       # Heartbeat management
│       └── teamBroadcast.js          # Team-scoped broadcast
└── tests/
    └── verificationEngine.test.js    # Verification engine unit tests

Frontend/src/
├── App.jsx                           # Route definitions (React Router v7)
├── main.jsx                          # ReactDOM render entry
├── Body.jsx                          # Protected layout wrapper
├── ProtectedRoute.jsx                # Auth guard component
├── Pages/                            # Page components by section
│   ├── auth/                         # Login, Signup
│   ├── PROJECT-MANAGER/              # TeamOS project management
│   ├── DISCUSSION/                   # Discussion forums
│   ├── SCHEDULER/                    # Schedule/calendar
│   ├── Shastra/                      # Shastra AI chatbot
│   ├── Toolkit/                      # Tech docs + flashcards
│   ├── Dashboard.jsx                 # User dashboard
│   ├── MainDashboard.jsx             # Main dashboard
│   ├── Teams.jsx                     # Team listing
│   ├── Projects.jsx                  # Project listing
│   ├── Notes.jsx                     # Notes editor (135KB)
│   ├── Explore.jsx                   # Explore/leaderboard
│   └── ...
├── components/                       # Shared UI components
├── api/                              # API client modules (Axios)
├── hooks/                            # Custom React hooks
├── socket/                           # WebSocket client
├── utils/                            # Redux store, helpers
├── seo/                              # SEO metadata
└── lib/                              # Utility libraries
```

---

## 5. Full route table

> All routes are mounted under `/api` prefix. Auth column: `—` = no auth, `ua` = `userAuth`, `tm` = `requireTeamMembership`, `tl` = `requireTeamLeader`, `tla` = `requireTeamLeaderOrAdmin`, `rl` = rate limited.

### Authentication

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/check-username` | — | Check username availability |
| POST | `/auth/complete-profile` | — | Complete profile after Google OAuth |
| GET | `/login/google` | — | Initiate Google OAuth flow |
| GET | `/login/google/callback` | — | Google OAuth callback |
| POST | `/auth/signup` | — | Email/password registration |
| POST | `/auth/signin` | — | Email/password login |
| POST | `/auth/signout` | — | Clear auth cookie |
| GET | `/auth/verify-email` | ua | Send email verification OTP |
| POST | `/auth/verify-email` | ua | Verify email OTP |
| PATCH | `/auth/reset-password` | ua | Reset password (logged in) |
| POST | `/auth/forgot-password` | — | Request password reset email |
| POST | `/auth/forgot-password/:token` | — | Validate reset token |
| PATCH | `/auth/forgot-password/:token` | — | Set new password via reset token |

### Profile & Social

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/profile/me` | ua | Get current user profile |
| GET | `/profile/update-identity` | ua | Get identity fields for editing |
| PATCH | `/profile/update-identity` | ua | Update identity fields |
| POST | `/profile/me/delete` | ua | Initiate account deletion |
| DELETE | `/profile/me/delete` | ua | Confirm account deletion |
| POST | `/profile/others` | — | View another user's public profile |
| GET | `/users/me/activity-feed` | ua | Activity feed |
| POST | `/profile-pic/upload` | ua | Upload profile picture |
| POST | `/profile-pic/remove` | ua | Remove profile picture |

### Connections (DevConnect)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/request/send/:toUserName` | ua | Send connection request |
| POST | `/block/:toUserName` | ua | Block user |
| POST | `/request/review/:status/:connectionId` | ua | Accept/reject connection request |
| GET | `/user/connections` | ua | List connections |
| GET | `/user/blocked` | ua | List blocked users |
| DELETE | `/user/blocked/:blockedConUserId` | ua | Unblock user |
| DELETE | `/user/connections/:connectionUserId` | ua | Remove connection |
| GET | `/user/requests/received` | ua | List received requests |
| GET | `/user/requests/send` | ua | List sent requests |
| DELETE | `/user/requests/send/:requestId` | ua | Cancel sent request |
| GET | `/user/feed` | ua | User discovery feed |

### Chat (DevConnect)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/chats` | ua | List conversations |
| POST | `/send-message` | ua | Send message (HTTP fallback) |
| POST | `/get-message/:conversationId` | ua | Fetch messages (paginated) |
| GET | `/saved-messages` | ua | Get saved messages conversation |
| DELETE | `/saved-messages/clear` | ua | Clear saved messages |
| PUT | `/messages/:id` | ua | Edit message |
| DELETE | `/messages/:id` | ua | Delete message |

### Attachments

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/attachments/upload` | ua | Upload file attachment |
| DELETE | `/attachments/:attachmentId` | ua | Delete attachment |

### Teams (TeamOS)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/teams/` | ua | Create team |
| GET | `/teams/mine` | ua | List my teams |
| POST | `/teams/join` | ua+rl | Join via invite code |
| GET | `/teams/invite/:code` | — | Get invite details (public) |
| GET | `/teams/:teamId` | ua+tm | Team details |
| GET | `/teams/:teamId/workspace` | ua+tm | Full workspace data |
| GET | `/teams/:teamId/members` | ua+tm | List members |
| POST | `/teams/:teamId/leave` | ua+tm | Leave team |
| PATCH | `/teams/:teamId` | ua+tl | Update team |
| PATCH | `/teams/:teamId/archive` | ua+tl | Archive team |
| DELETE | `/teams/:teamId` | ua+tl | Delete team |
| POST | `/teams/:teamId/invite` | ua+tl | Generate invite code |
| DELETE | `/teams/:teamId/members/:userId` | ua+tl | Remove member |
| PATCH | `/teams/:teamId/members/:userId/role` | ua+tl | Update member role |
| POST | `/teams/:teamId/transfer-ownership` | ua+tl | Transfer ownership |
| POST | `/teams/:teamId/logo/upload` | ua+tl | Upload team logo |

### Projects (TeamOS)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/teams/:teamId/projects/` | ua+tm | Create project |
| GET | `/teams/:teamId/projects/` | ua+tm | List projects |
| GET | `/teams/:teamId/projects/:projectId` | ua+tm | Project details |
| PATCH | `/teams/:teamId/projects/:projectId` | ua+tm | Update project |
| PATCH | `/teams/:teamId/projects/:projectId/archive` | ua+tl | Archive project |
| DELETE | `/teams/:teamId/projects/:projectId` | ua+tl | Delete project |
| POST | `/teams/:teamId/projects/:projectId/issues` | ua+tm | Create issue |
| GET | `/teams/:teamId/projects/:projectId/issues` | ua+tm | List issues |
| POST | `/teams/:teamId/projects/:projectId/notify-leader` | ua+tm | Notify leader to link repo |
| GET | `/teams/:teamId/projects/:projectId/notifications` | ua+tm | Get project notifications |
| POST | `/teams/:teamId/projects/:projectId/notifications/read-all` | ua+tm | Mark all read |
| POST | `/teams/:teamId/projects/:projectId/notifications/:id/read` | ua+tm | Mark one read |
| POST | `/teams/:teamId/projects/:projectId/banner/upload` | ua+tm | Upload project banner |
| POST | `/teams/:teamId/projects/:projectId/banner/github` | ua+tm | Fetch banner from GitHub |
| DELETE | `/teams/:teamId/projects/:projectId/banner` | ua+tm | Remove banner |
| POST | `/teams/:teamId/projects/:projectId/regenerate-slug` | ua+tl | Regenerate public slug |

### Issues (TeamOS)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/teams/:teamId/issues/` | ua+tm | List issues (team-wide) |
| GET | `/teams/:teamId/issues/:issueId` | ua+tm | Issue details |
| PATCH | `/teams/:teamId/issues/:issueId` | ua+tm | Update issue |
| PATCH | `/teams/:teamId/issues/:issueId/archive` | ua+owner/leader | Archive issue |
| DELETE | `/teams/:teamId/issues/:issueId` | ua+tla | Delete issue |
| POST | `/teams/:teamId/issues/:issueId/claim` | ua+tm | Self-claim issue |
| POST | `/teams/:teamId/issues/:issueId/assign` | ua+tla | Assign issue to member |
| POST | `/teams/:teamId/issues/:issueId/unclaim` | ua+tm | Unclaim issue |
| GET | `/teams/:teamId/issues/:issueId/comments` | ua+tm | List comments |
| POST | `/teams/:teamId/issues/:issueId/comments` | ua+tm | Add comment |
| PATCH | `/teams/:teamId/issues/:issueId/comments/:commentId` | ua+tm | Edit comment |
| DELETE | `/teams/:teamId/issues/:issueId/comments/:commentId` | ua+tm | Delete comment |

### Issue AI features

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/issues/generate-description` | ua+rl | AI-generate issue description (Groq) |

### Verification contracts (Pramana)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/issues/:issueId/contracts/` | ua | Generate AI verification contract |
| POST | `/issues/:issueId/contracts/manual` | ua | Create manual contract |
| GET | `/issues/:issueId/contracts/` | ua | Get current contract |
| GET | `/issues/:issueId/contracts/state` | ua | Get generation state |
| GET | `/issues/:issueId/contracts/versions` | ua | List contract versions |
| PATCH | `/issues/:issueId/contracts/` | ua | Update contract |
| POST | `/issues/:issueId/contracts/approve` | ua | Approve contract |
| POST | `/issues/:issueId/contracts/regenerate` | ua | Regenerate contract |
| DELETE | `/issues/:issueId/contracts/` | ua | Delete contract |

### Evidence & verification (3-agent pipeline)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/issues/:issueId/evidence` | ua | Submit evidence for verification |
| GET | `/issues/:issueId/evidence` | ua | List evidence submissions |
| GET | `/issues/:issueId/evidence/:submissionId` | ua | Evidence submission details |
| GET | `/issues/:issueId/verification` | ua | Latest verification result |
| POST | `/issues/:issueId/verification/run` | ua | Trigger verification run |
| POST | `/issues/:issueId/evidence/:submissionId/resolve` | ua | Human review resolve |

### Announcements (TeamOS)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/teams/:teamId/projects/:projectId/announcements/` | tm | List announcements |
| POST | `/teams/:teamId/projects/:projectId/announcements/` | tm | Create announcement |
| PATCH | `/teams/:teamId/projects/:projectId/announcements/:id` | tm | Update announcement |
| DELETE | `/teams/:teamId/projects/:projectId/announcements/:id` | tm | Delete announcement |
| POST | `/teams/:teamId/projects/:projectId/announcements/:id/vote` | tm | Vote on poll |

### Analytics (TeamOS)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/teams/:teamId/projects/:projectId/analytics/completion-rate` | tm | Issue completion rate |
| GET | `/teams/:teamId/projects/:projectId/analytics/assignment-split` | tm | Assignment distribution |
| GET | `/teams/:teamId/projects/:projectId/analytics/idle-members` | tm | Idle members report |
| GET | `/teams/:teamId/projects/:projectId/analytics/project-breakdown` | tm | Project breakdown |
| GET | `/teams/:teamId/projects/:projectId/analytics/contribution-trend` | tm | Contribution trend |
| GET | `/teams/:teamId/projects/:projectId/analytics/verification-activity` | tm | Verification activity |

### Ledger (capacity tracking)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/developers/:id/capacity` | ua | Developer capacity |
| GET | `/teams/:id/capacity-heatmap` | ua | Team capacity heatmap |

### GitHub integration

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/github/install` | ua | Start GitHub App installation |
| GET | `/github/setup` | — | GitHub App setup callback |
| GET | `/github/repositories` | ua | List accessible repos |
| POST | `/projects/:projectId/github/repository` | ua | Connect repo to project |
| POST | `/projects/:projectId/github/sync` | ua | Trigger repo sync |
| GET | `/projects/:projectId/github/commits` | ua | List project commits |
| GET | `/projects/:projectId/github/commits/:sha` | ua | Commit details + diff |
| POST | `/github/webhook/` | — (signature) | GitHub webhook receiver |

### Personal projects

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/personal-projects/` | ua | Create personal project |
| GET | `/personal-projects/` | ua | List personal projects |
| GET | `/personal-projects/:projectId` | ua | Personal project details |
| PATCH | `/personal-projects/:projectId` | ua | Update personal project |
| DELETE | `/personal-projects/:projectId` | ua | Delete personal project |
| GET | `/personal-projects/:projectId/notifications` | ua | Get notifications |
| POST | `/personal-projects/:projectId/notifications/read-all` | ua | Mark all read |
| POST | `/personal-projects/:projectId/notifications/:id/read` | ua | Mark one read |
| POST | `/personal-projects/:projectId/banner/upload` | ua | Upload banner |
| POST | `/personal-projects/:projectId/banner/github` | ua | Fetch GitHub banner |
| DELETE | `/personal-projects/:projectId/banner` | ua | Remove banner |
| POST | `/personal-projects/:projectId/regenerate-slug` | ua | Regenerate public slug |

### Public views

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/public/projects/:slug` | — | Public project details |
| GET | `/public/projects/:slug/issues` | — | Public project issues |
| GET | `/public/projects/:slug/commits` | — | Public project commits |


| Method | Path | Auth | Description |
|--------|------|------|-------------|


| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/generate-exp-pointer` | ua | Generate experience bullets |
| POST | `/generate-edu-pointer` | ua | Generate education bullets |
| POST | `/generate-skills` | ua | Generate skills list |
| POST | `/generate-summary` | ua | Generate professional summary |
| POST | `/improve-pointer` | ua | Improve bullet point |
| POST | `/generate-project-pointer` | ua | Generate project bullets |

### TTS

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/shastra/tts` | ua | Text-to-speech (ElevenLabs) |

### Shastra AI bot

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/bot/chat` | ua+rl | Send message to AI bot |
| GET | `/conversations` | ua | List bot conversations |
| POST | `/conversations` | ua | Create conversation |
| GET | `/conversations/:id` | ua | Get conversation |
| PATCH | `/conversations/:id` | ua | Update conversation |
| DELETE | `/conversations/:id` | ua | Delete conversation |
| GET | `/share/:shareId` | — | View shared conversation |
| POST | `/conversations/:id/share` | ua+rl | Share conversation |
| POST | `/conversations/:id/messages` | ua+rl | Post message |
| PATCH | `/messages/:id/reaction` | ua | React to message |
| POST | `/messages/:id/regenerate` | ua+rl | Regenerate AI response |
| PATCH | `/messages/:id` | ua+rl | Edit message |

### Goals (Dev Diary)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/goals` | ua | List goals |
| GET | `/goals/:id` | ua | Goal details |
| POST | `/goals` | ua | Create goal |
| PUT | `/goals/:id` | ua | Update goal |
| DELETE | `/goals/:id` | ua | Delete goal |
| PATCH | `/goals/:id/archive` | ua | Archive goal |
| POST | `/goals/:id/comments` | ua | Add comment |
| PUT | `/goals/:id/comments/:commentId` | ua | Edit comment |
| DELETE | `/goals/:id/comments/:commentId` | ua | Delete comment |
| POST | `/goals/:id/comments/:commentId/reactions` | ua | Toggle reaction |
| POST | `/goals/upload-photos` | ua | Upload goal photos (max 5) |
| DELETE | `/goals/photo` | ua | Remove goal photo |

### Schedules (Dev Diary)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/schedules` | ua | List schedules |
| GET | `/schedules/analytics` | ua | Schedule analytics |
| POST | `/schedules` | ua | Create schedule |
| PATCH | `/schedules/:id` | ua | Update schedule |
| DELETE | `/schedules/:id` | ua | Delete schedule |

### Notes (Dev Diary)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/notes` | ua | List notes |
| GET | `/notes/:id` | ua | Get note |
| POST | `/notes` | ua | Create note |
| PUT | `/notes/:id` | ua | Update note |
| DELETE | `/notes/:id` | ua | Soft delete note |
| PATCH | `/notes/:id/restore` | ua | Restore deleted note |
| DELETE | `/notes/:id/permanent` | ua | Permanently delete |
| POST | `/notes/:id/shastra` | ua | Shastra AI action on note |
| POST | `/notes/:id/convert-to-issue` | ua | Convert note to team issue |
| POST | `/notes/upload-image` | ua | Upload image for note |

### Folders (Dev Diary)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/folders` | ua | List folders |
| POST | `/folders` | ua | Create folder |
| PUT | `/folders/:id` | ua | Rename folder |
| DELETE | `/folders/:id` | ua | Delete folder |

### Explore

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/explore/metrics` | ua | Platform metrics |
| GET | `/explore/projects` | ua | Public projects |
| GET | `/explore/developers` | ua | Explore developers |
| GET | `/explore/leaderboard` | ua | Leaderboard |
| GET | `/explore/search` | ua | Global search |

### Platform operations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/feedback` | — | Submit feedback (with photo) |
| POST | `/create-review` | — | Submit product review |
| POST | `/submit-request` | — | Submit support request |
| POST | `/newsletter/subscribe` | — | Subscribe to newsletter |
| GET | `/newsletter/unsubscribe` | — | Unsubscribe |
| POST | `/create-order` | — | Create Razorpay payment order |

---

## 6. Data model

### Entity-relationship diagram

```mermaid
erDiagram
    Users ||--o{ Team : "owns (ownerId)"
    Users ||--o{ TeamMember : "userId"
    Team ||--o{ TeamMember : "teamId"
    Team ||--o{ Project : "teamId"
    Project ||--o{ Issue : "projectId"
    Team ||--o{ Issue : "teamId"
    Users ||--o{ Issue : "createdBy / assignedTo"
    Issue ||--o{ VerificationContract : "issueId"
    Issue ||--o{ EvidenceSubmission : "issueId"
    Issue ||--o{ VerificationResult : "issueId"
    EvidenceSubmission ||--|| VerificationResult : "submissionId"
    VerificationContract ||--o{ EvidenceSubmission : "contractId"
    Repository ||--o{ Commit : "repositoryId"
    Repository ||--o{ Branch : "repositoryId"
    Repository ||--o{ PullRequest : "repositoryId"
    Repository ||--o{ CIExecution : "repositoryId"
    Issue ||--o{ Comment : "issueId"
    Issue ||--o{ IssueActivity : "issueId"
    Users ||--o{ Note : "owner"
    Users ||--o{ Goals : "owner"
    Users ||--o{ ConnectionRequest : "requesterId / receiverId"
    Users ||--o{ BotConversation : "userId"
    BotConversation ||--o{ BotMessage : "conversationId"
    Users ||--o{ Conversation : "members"
    Conversation ||--o{ Message : "conversation_id"
    Team ||--o{ Announcement : "teamId"
    Announcement ||--o{ PollResponse : "announcementId"
    Project ||--o{ ProjectNotification : "projectId"
```

### Core models (key fields)

**Detailed schemas for all 45 models are in [`Backend/docs/MODELS.md`](../../Backend/docs/MODELS.md).**

| Model | Collection | Key fields | Indexes |
|-------|-----------|------------|---------|
| User | Users | gmail✱, username✱, password, firstName, lastName, skills[], tier, isAdmin, isVerified | gmail (unique), username (unique) |
| Team | Team | name, ownerId→Users, createdBy→Users, inviteCode, status, memberCount, generalConversationId, logo | ownerId |
| TeamMember | TeamMember | teamId→Team, userId→Users, role, status, isPinned | (teamId,userId) unique, userId |
| Project | Project | teamId→Team, title, status, priority, visibility, githubRepo, publicSlug, banner, links[] | (teamId,status), (teamId,createdAt) |
| Issue | Issue | teamId, projectId→Project, type, title, description, status, verificationStatus, priority, assignedTo, deadline, allocatedTime, ledgerStatus | (projectId,status), (teamId,assignedTo) |
| VerificationContract | VerificationContract | issueId→Issue, version, status, source, requirements[], checkpoints[], subtasks[], totalEstimatedMinutes, readinessScore | (issueId,version) unique, (issueId,status) |
| VerificationResult | VerificationResult | issueId, submissionId, contractId, status, verdict, confidence, claimant/skeptic/judgeAnalysis, checkpointVerdicts[], stats, qualityMetrics, agentObservability[], humanReviewDecision | (issueId,createdAt), submissionId unique |
| EvidenceSubmission | EvidenceSubmission | issueId, contractId, submittedBy, artifacts[], status, verdictSummary | (issueId,createdAt), (contractId,contractVersion) |
| Conversation | conversation | type (private/group/team_general/team_issue/saved_messages), members[], teamId, issueId, lastMessage, unreadCounts[] | (teamId,type) |
| Message | message | conversation_id, sender_id, content, messageType, attachments[], replyTo, status | — |
| Goals | Goals | name, status, progress, owner→Users, priority, category, description, tags[], photos[], comments[], sourceIssueId | sourceIssueId |
| Note | Notes | owner→Users, title, blocks[], tags[], noteType, folderId, linkedIssueId, pinned, favorite | (owner,isDeleted,updatedAt), tags, projectId, goalId, folderId |
| ConnectionRequest | ConnectionRequest | requesterId→Users, receiverId→Users, status (REQUESTED/REJECTED) | (fromUserId,toUserId) unique |
| Repository | Repository | projectId, owner, name, installationId, syncStatus, lastSyncAt | — |

---

## 7. Queues, workers, and background jobs

### BullMQ queues

| Queue | Worker | Concurrency | Trigger | Pipeline |
|-------|--------|-------------|---------|----------|
| `evidence-collection` | `evidenceCollectorWorker.js` | default | POST `/issues/:id/evidence` → enqueue | Collect evidence → snapshot → 3-agent verify → save VerificationResult → update Issue → notify |
| `verification-contract-generation` | `verificationContractWorker.js` | 1 | POST `/issues/:id/contracts/` → enqueue | Stages: issue_analysis → repository_analysis → subtask_generation → effort_estimation → contract_assembly. WebSocket progress events. |

### Outbox processor (transactional outbox pattern)

| Event type | Action |
|-----------|--------|
| `SUCCESSION_NOTIFICATION` | Email new leader/admin via Resend |
| `ADMIN_FALLBACK_NOTIFICATION` | Email team owner about admin departure |
| `GITHUB_REPO_SYNC` | Invoke `githubSyncWorker.syncRepositoryData()` |
| `VERIFICATION_CONTRACT_GENERATE` | Invoke `contractGenerationService.generateContractForIssue()` |

Polling interval: **5 seconds**, batch size: **50 events**, at-least-once delivery.

### Cron jobs

None found in code. The outbox processor uses `setInterval` (not a cron).

---

## 8. WebSocket events

**Protocol**: Native WebSocket (`ws` library), NOT Socket.IO.
**URL**: `wss://codexa.in/api/` (proxied by NGINX).
**Auth**: JWT from `token` cookie or `?token=` query parameter.
**Heartbeat**: 30-second ping, stale connections terminated.

### Client → Server

| `does` field | Fields | Handler |
|-------------|--------|---------|
| `message` | clientMessageId, conversationId, content, messageType (text/image/video/audio/file/code/system), members, type (private/group), replyTo, localChatKey, attachments | `messageHandler.js` |
| `typing` | conversationId, isTyping (boolean), messageType, members, conversationType | `typingHandler.js` |

### Server → Client

| `type` field | Fields | Source |
|-------------|--------|--------|
| `message` | clientMessageId, localChatKey, conversation (populated), message | Chat broadcast |
| `typing` | conversationId, senderId, isTyping, createdAt | Typing broadcast |
| `error` | event, message | Error response |
| `verification:generation:stage` | generationId, issueId, status, stage, stages | VC worker progress |
| `verification:generation:completed` | generationId, issueId, status, contractId | VC worker done |
| `verification:generation:failed` | generationId, issueId, status, error | VC worker error |

---

## 9. Auth flow

### JWT cookie authentication

1. User signs up or signs in → server calls `user.getJWT()` → `jwt.sign({_id}, JWT_SECRET, {expiresIn: "1d"})`
2. Token set as httpOnly cookie: `{ httpOnly: true, secure: NODE_ENV==="production", sameSite: production ? "none" : "lax", maxAge: 8h }`
3. `userAuth` middleware on protected routes: extract `token` from cookies → `jwt.verify` → `User.findById` → set `req.user`

### Google OAuth flow

1. `GET /login/google` → redirect to Google consent screen (with CSRF state cookie)
2. Google callback → `GET /login/google/callback?code=&state=`
3. Verify state, exchange code for tokens, verify `id_token`
4. If existing user → set JWT cookie, redirect to `/app`
5. If new user → set temporary `google_signup` cookie (10min), redirect to `/complete-profile`
6. `POST /auth/complete-profile` → create user, set JWT cookie

### Roles

| Level | Roles | Enforcement |
|-------|-------|-------------|
| Platform | `isAdmin` (boolean on User) | Manual check in routes |
| Team | `leader`, `admin`, `member` (TeamMember.role) | `requireTeamMembership`, `requireTeamLeader`, `requireTeamLeaderOrAdmin` middleware |
| Issue | Creator, team leader, team admin | `requireIssueOwnerOrLeader` middleware |

### Tiers

| Tier | Description |
|------|-------------|
| `Saarthi Free` | Default tier |
| `Saarthi Pro` | Pro features |
| `Saarthi Team` | Team features |

---

## 10. Environment variables

| Name | Purpose | Required | Example |
|------|---------|----------|---------|
| `DB_LINK` | MongoDB connection string | ✅ | `mongodb+srv://<user>:<pass>@cluster.mongodb.net/codesarthi` |
| `PORT` | Server port | — | `3000` |
| `JWT_SECRET` | JWT signing secret | ✅ | `<random-64-char-string>` |
| `NODE_ENV` | Environment | — | `development` |
| `CLOUD_NAME` | Cloudinary cloud name | ✅ | `my-cloud` |
| `CLOUD_KEY` | Cloudinary API key | ✅ | `123456789` |
| `CLOUD_SECRET` | Cloudinary API secret | ✅ | `<secret>` |
| `EMAIL` | Nodemailer sender email | — | `noreply@example.com` |
| `PASSWORD` | Nodemailer app password | — | `<app-password>` |
| `REDIS_HOST` | Redis host | ✅ | `redis.example.com` |
| `REDIS_PORT` | Redis port | ✅ | `6379` |
| `REDIS_USERNAME` | Redis username | — | `default` |
| `REDIS_PASSWORD` | Redis password | ✅ | `<password>` |
| `AT_FRONT` | Frontend URL | ✅ | `http://localhost:5173` |
| `AT_BACK` | Backend URL | ✅ | `http://localhost:3000` |
| `AT_PORT` | API path prefix | — | `/api` |
| `AT_SYSTEM_API` | Production URL | — | `https://codexa.in` |
| `RESEND_API_KEY` | Resend email API key | ✅ | `re_<key>` |
| `RAZORPAY_KEY_ID` | Razorpay key ID | — | `rzp_test_<id>` |
| `RAZORPAY_SECRET` | Razorpay secret | — | `<secret>` |
| `GEMINI_CHAT_API_KEY` | Gemini AI key (Shastra AI) | ✅ | `<api-key>` |
| `GEMINI_VERIFICATION_ENGINE_API_KEY` | Gemini AI key (verification) | ✅ | `<api-key>` |
| `GROQ_DESCRIPTION_API_KEY` | Groq key (issue descriptions) | — | `gsk_<key>` |
| `GROQ_CONTRACT_API_KEY` | Groq key (contract gen) | — | `gsk_<key>` |
| `OAUTH_CLIENT` | Google OAuth client ID | ✅ | `<client-id>.apps.googleusercontent.com` |
| `OAUTH_SECRET_KEY` | Google OAuth client secret | ✅ | `GOCSPX-<secret>` |
| `GOOGLE_REDIRECT_URI` | OAuth redirect URI | ✅ | `http://localhost:3000/login/google/callback` |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS API key | — | `<api-key>` |
| `ELEVENLABS_ENGLISH_VOICE_ID` | English voice ID | — | `<voice-id>` |
| `ELEVENLABS_HINDI_VOICE_ID` | Hindi voice ID | — | `<voice-id>` |
| `ELEVENLABS_HINGLISH_VOICE_ID` | Hinglish voice ID | — | `<voice-id>` |
| `ELEVENLABS_MODEL_ID` | ElevenLabs model | — | `eleven_flash_v2_5` |
| `GITHUB_APP_ID` | GitHub App ID | — | `123456` |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App RSA private key | — | `-----BEGIN RSA PRIVATE KEY-----\n...` |
| `GITHUB_WEBHOOK_SECRET` | GitHub webhook secret | — | `<secret>` |
| `GITHUB_APP_SLUG` | GitHub App slug | — | `codexa-app` |

> **Note**: `REDIS_URL` is used in `configs/queue.js` as fallback (`redis://localhost:6379`) but is NOT in `.env.example`. TODO(verify): confirm if this needs to be documented separately.

---

## 11. AI pipelines

### a) 3-Agent verification engine (Pramana)

**File**: `services/verificationEngine.js`
**Model**: Gemini 3.6 Flash (all three agents)
**Input**: Evidence package (commits, diffs, PR reviews, CI results, verification contract checkpoints)

| Stage | Description |
|-------|-------------|
| 1. Deterministic facts | Extract commit counts, file stats, test deletions, assertion decreases, out-of-scope files, deadline compliance |
| 2. Large diff handling | Chunk/summarize diffs exceeding 80,000 characters |
| 3. Agent payloads | Build structured prompts for Claimant and Skeptic |
| 4. Claimant + Skeptic (parallel) | **Claimant**: advocate — build strongest case FOR each checkpoint. **Skeptic**: adversary — find evidence AGAINST |
| 5. Judge arbitration | Resolve disagreements using raw evidence + both analyses |
| 6. Policy aggregation | `verificationPolicy.js`: weighted scoring (Critical=5×, High=3×, Normal=1×, Optional=0.5×) → deterministic verdict |

**Verdict statuses**: `VERIFIED`, `PARTIALLY_VERIFIED`, `NOT_VERIFIED`, `NEEDS_HUMAN_REVIEW`, `UNVERIFIABLE`, `FAILED`

### b) Verification contract generation

**File**: `services/contractGenerationService.js`
**Model**: Gemini AI
**Input**: Issue title + description + repo context
**Output**: Requirements[], checkpoints[], subtasks[], effort estimates, edge cases, expected behaviors


**File**: `routes/aiWork.js`
**Model**: Groq (LLaMA)

| Stage | Route | Purpose |
|-------|-------|---------|

**Additional generators**: experience pointers, education pointers, skills list, summary, project pointers, JD generation, pointer improvement.

### d) Issue description generation

**File**: `services/description.service.js`
**Model**: Groq (via `GROQ_DESCRIPTION_API_KEY`)

### e) Shastra AI chatbot

**File**: `controllers/bot.controller.js`
**Knowledge base**: `configs/botKnowledge.js` (23KB)
**Model**: Gemini (via `GEMINI_CHAT_API_KEY`)

### f) Text-to-speech

**File**: `services/elevenLabs.service.js`
**Model**: ElevenLabs Flash v2.5
**Languages**: English, Hindi, Hinglish (separate voice IDs)

---

## 12. Known gaps and TODOs

| # | Item | Status |
|---|------|--------|
| 1 | No CI/CD pipeline | No `.github/workflows/` found |
| 2 | Duplicate route mounting | Every router mounted under both `/api` and `/` in index.js |
| 3 | Only 1 test file | `verificationEngine.test.js` |
| 4 | Filename typos | `userPreferennce.js`, `passwordManagment.js` |
| 5 | Dual Redis clients | `redis` (node-redis) for cache + `ioredis` for BullMQ |
| 6 | `REDIS_URL` mismatch | Used in `queue.js` but absent from `.env.example` |
| 7 | TODO(verify) | `paymentGateway.js` — routes may be partially implemented |
| 8 | TODO(verify) | Frontend `.env` — confirm exact `VITE_` variable names |
| 9 | Legacy socket.io-client | Frontend has `socket.io-client` but backend uses native `ws` |
| 10 | No pagination middleware | Pagination handled inline per route |
| 11 | TODO(verify) | `convoImgVideo.js` route file — may contain additional media upload routes |
| 12 | TODO(verify) | `passwordManagment.js` — contains 67KB of code, likely includes additional OTP/reset routes beyond what's in API.md |
| 13 | No CORS configuration for WebSocket | WebSocket auth relies on JWT only |
