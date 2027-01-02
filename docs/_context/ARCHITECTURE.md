# CodeSarthi — architecture

> System-level architecture of the CodeSarthi platform. This document covers deployment topology, layer structure, data flow, and the 3-agent verification pipeline. For field-level model docs see [`Backend/docs/MODELS.md`](./Backend/docs/MODELS.md); for API routes see [`Backend/docs/API.md`](./Backend/docs/API.md); for frontend routing see [`Frontend/docs/ROUTING.md`](./Frontend/docs/ROUTING.md).

---

## High-level topology

```mermaid
graph TB
    Browser["Browser (React SPA)"]

    subgraph "Docker Compose / cloud"
        Nginx["NGINX reverse proxy<br/>codexa.in:443"]
        FE["Frontend<br/>Vite static build<br/>:80"]
        BE["Backend<br/>Express 5 + ws<br/>:3000"]
        Mongo[(MongoDB)]
        Redis[(Redis)]
    end

    subgraph "External services"
        GitHub["GitHub API<br/>+ Webhooks"]
        Gemini["Gemini AI<br/>(verification engine,<br/>contract generation,<br/>Shastra AI chat)"]
        Cloudinary["Cloudinary<br/>(image uploads)"]
        Resend["Resend<br/>(transactional email)"]
        ElevenLabs["ElevenLabs<br/>(text-to-speech)"]
        Razorpay["Razorpay<br/>(payments)"]
    end

    Browser -->|HTTPS| Nginx
    Nginx -->|"/ → static"| FE
    Nginx -->|"/api/ → proxy"| BE
    Nginx -->|"WebSocket upgrade"| BE
    Nginx -->|"/login/google/ → proxy"| BE
    BE --> Mongo
    BE --> Redis
    BE -->|GitHub App| GitHub
    BE -->|OpenAI-compat API| Gemini
    BE -->|Groq SDK| Groq
    BE -->|Upload API| Cloudinary
    BE -->|Email API| Resend
    BE -->|TTS API| ElevenLabs
    BE -->|Payment API| Razorpay
    GitHub -->|Webhooks| BE
```

---

## Layer structure

### Frontend

| Layer | Technology | Purpose |
|---|---|---|
| **View** | React 19, JSX | UI components |
| **Routing** | React Router v7 | SPA navigation, protected routes |
| **State** | Redux Toolkit (`@reduxjs/toolkit`) | Global state (user, connections, feed, chat, blocked) |
| **Styling** | Tailwind CSS 3 + DaisyUI 5 | Utility-first CSS, dark theme via `data-theme` |
| **Animation** | Framer Motion, GSAP | Page transitions, micro-animations |
| **Data viz** | Recharts, XYFlow, Mermaid | Charts, flowcharts, architecture diagrams |
| **Rich editing** | Monaco Editor | Code blocks in notes |
| **Real-time** | Native WebSocket (+ socket.io-client for legacy) | Chat, typing indicators |
| **Search** | Fuse.js | Client-side fuzzy search |

### Backend

| Layer | Technology | Purpose |
|---|---|---|
| **HTTP** | Express 5 | REST API, cookie parsing, CORS, rate limiting |
| **WebSocket** | `ws` (native) | Real-time chat, typing indicators |
| **Auth** | JWT (cookie-based) + Google OAuth | Session management |
| **Database** | Mongoose 9 / MongoDB | Primary data store, connection pooling (maxPoolSize: 10) |
| **Cache / pub-sub** | Redis (node `redis` client) | OTP storage, session caching |
| **Job queue** | BullMQ (via `ioredis`) | Evidence collection, repo sync, contract generation |
| **Email** | Resend (primary), Nodemailer (legacy) | Transactional email |
| **File storage** | Cloudinary + Multer | Image/file uploads |
| **Payments** | Razorpay | Order creation |

---

## Backend directory structure

```
Backend/src/
├── index.js                     # Server entry — Express app, route mounting, DB/Redis connect
├── configs/
│   ├── Database.js              # MongoDB connection (mongoose.connect)
│   ├── redis.js                 # Redis client (node redis)
│   ├── queue.js                 # BullMQ connection (ioredis)
│   └── verificationPolicy.js   # Deterministic verdict aggregation rules
├── middlewares/
│   └── userAuth.js              # JWT cookie auth middleware
├── middleware/
│   ├── team.js                  # requireTeamMembership, requireTeamLeader, requireTeamLeaderOrAdmin
│   └── issue.js                 # requireIssueOwnerOrLeader
├── models/                      # 42 Mongoose schemas (see MODELS.md)
├── routes/                      # 35 route files (see API.md)
├── controllers/                 # 21 controller files
├── services/
│   ├── verificationEngine.js    # 3-agent AI verification pipeline (933 lines)
│   ├── contractGenerationService.js  # AI contract generation from issue
│   ├── evidencePackageService.js     # Evidence package assembly
│   ├── verificationLifecycleService.js # Post-verdict issue updates
│   ├── notificationDispatcher.js     # Project notification dispatch
│   ├── teamSuccession.js        # Ownership succession on member leave
│   ├── githubService.js         # GitHub API interactions
│   └── conflictService.js       # PR conflict detection
├── workers/
│   ├── evidenceCollectorWorker.js   # BullMQ worker — evidence collection + verification
│   ├── githubSyncWorker.js          # Repository sync (branches, commits, PRs, CI)
│   └── outboxProcessor.js          # Transactional outbox — email, sync, contract generation
└── Socket/
    ├── dualChat.js              # WebSocket server setup
    ├── Auth/
    │   └── authenticateSocket.js   # WebSocket JWT auth
    ├── Handlers/
    │   ├── messageHandler.js       # Message processing
    │   └── typingHandler.js        # Typing indicator broadcast
    └── Services/
        ├── MessageService.js       # Message persistence
        └── OnlineUserManager.js    # Online user tracking
```

---

## Authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant BE as Backend
    participant G as Google OAuth
    participant DB as MongoDB

    alt Email/password
        B->>BE: POST /api/auth/signup { gmail, password, firstName, ... }
        BE->>DB: Create User document
        BE-->>B: Set-Cookie: token=JWT (httpOnly)
    else Google OAuth
        B->>BE: GET /login/google
        BE-->>B: 302 → Google consent screen
        B->>G: User grants consent
        G-->>BE: GET /login/google/callback?code=...
        BE->>G: Exchange code → access_token → id_token
        BE->>DB: Find/create User by gmail
        BE-->>B: 302 → AT_FRONT + Set-Cookie: token=JWT
    end

    Note over B,BE: All subsequent requests include token cookie
    B->>BE: GET /api/profile/me (cookie: token)
    BE->>BE: userAuth middleware → jwt.verify → User.findById
    BE-->>B: 200 { user object }
```

---

## Verification pipeline — Pramana (3-agent adversarial)

The heart of CodeSarthi's project management system. When a developer submits evidence for a completed issue, the system runs a three-agent adversarial verification pipeline.

### Pipeline overview

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant API as Backend API
    participant Queue as BullMQ Queue
    participant Worker as Evidence Collector Worker
    participant Pkg as Evidence Package Service
    participant GH as GitHub API
    participant Engine as Verification Engine
    participant C as Claimant Agent (Gemini)
    participant S as Skeptic Agent (Gemini)
    participant J as Judge Agent (Gemini)
    participant Policy as Verification Policy
    participant DB as MongoDB

    Dev->>API: POST /issues/:id/evidence { artifacts, notes }
    API->>DB: Create EvidenceSubmission (status: SUBMITTED)
    API->>Queue: Enqueue evidence-collection job
    API-->>Dev: 202 Accepted

    Queue->>Worker: Dequeue job
    Worker->>DB: Update submission (status: COLLECTING_EVIDENCE)
    Worker->>Pkg: collectEvidencePackage()
    Pkg->>GH: Fetch commits, diffs, PR reviews, CI status
    Pkg-->>Worker: evidencePackage + inputHash
    Worker->>DB: Save immutable snapshot

    Worker->>DB: Update submission (status: ANALYZING)
    Worker->>Engine: verifyEvidence(evidencePackage)

    Note over Engine: Step 1: Deterministic fact extraction
    Engine->>Engine: extractDeterministicFacts()
    Note over Engine: Commit counts, file stats, test deletions, scope analysis

    Note over Engine: Step 2: Large diff handling
    Engine->>Engine: handleLargeDiffs() — chunk/summarize if >80k chars

    Note over Engine: Step 3: Build agent payloads
    Engine->>Engine: buildAgentPayload() for claimant & skeptic

    Note over Engine: Step 4: Parallel agent execution
    par Claimant (advocate)
        Engine->>C: Analyze evidence — build strongest case FOR verification
        C-->>Engine: { contract_items[{ satisfied, evidence_refs, confidence }] }
    and Skeptic (adversary)
        Engine->>S: Analyze evidence — find evidence AGAINST verification
        S-->>Engine: { contract_items[{ disputed, evidence_refs, severity }] }
    end

    Note over Engine: Step 5: Judge arbitration
    Engine->>J: Arbitrate with raw evidence + both analyses
    J-->>Engine: { verdict, confidence, contract_items[{ judge_decision }] }

    Note over Engine: Step 6: Deterministic policy aggregation
    Engine->>Policy: aggregateVerdict(checkpointVerdicts)
    Engine->>Policy: calculateScore(checkpointVerdicts)

    Engine-->>Worker: Full verification result

    Worker->>DB: Save VerificationResult (immutable audit trail)
    Worker->>DB: Update EvidenceSubmission with verdict summary
    Worker->>DB: Update Issue.verificationStatus
    Worker->>DB: Log IssueActivity
    Worker->>DB: Dispatch VERIFICATION_COMPLETED notification
```

### Agent roles

| Agent | Model | Role | Output schema |
|---|---|---|---|
| **Claimant** | Gemini 3.6 Flash | Advocate — builds the strongest case that each contract checkpoint is satisfied | `{ agent: "claimant", contract_items: [{ satisfied, evidence_refs, explanation, confidence }] }` |
| **Skeptic** | Gemini 3.6 Flash | Adversary — independently finds evidence that requirements are NOT satisfied | `{ agent: "skeptic", contract_items: [{ disputed, evidence_refs, explanation, severity, confidence }] }` |
| **Judge** | Gemini 3.6 Flash | Arbiter — resolves disagreements using raw evidence, deterministic facts, and both analyses | `{ agent: "judge", verdict, confidence, contract_items: [{ judge_decision, reasoning }] }` |

### Deterministic safeguards

Before any AI agent runs, the engine extracts hard facts that cannot be hallucinated:

- Actual commit count vs claimed count
- File change statistics (additions, deletions, test files)
- Deleted test file detection
- Assertion count decrease detection
- Out-of-scope file detection
- Deadline compliance

### Verdict policy

The [`verificationPolicy.js`](file:///Users/vineetchandel/Developer/Codexa-main/Backend/src/configs/verificationPolicy.js) applies deterministic aggregation:

| Priority weight | Multiplier |
|---|---|
| CRITICAL / Required | 5× |
| HIGH | 3× |
| NORMAL | 1× |
| OPTIONAL / Suggested | 0.5× |

Rules: Critical failures → `NOT_VERIFIED` or `PARTIALLY_VERIFIED`. Critical reviews → `NEEDS_HUMAN_REVIEW`. All verified → `VERIFIED`. Any review items → `NEEDS_HUMAN_REVIEW`. Otherwise → `PARTIALLY_VERIFIED`.

---

## Background job architecture

```mermaid
graph LR
    subgraph "BullMQ (Redis-backed)"
        Q1["evidence-collection queue"]
    end

    subgraph Workers
        ECW["evidenceCollectorWorker"]
    end

    subgraph "Outbox (MongoDB polling)"
        OP["outboxProcessor<br/>(5s interval)"]
    end

    Q1 --> ECW
    ECW -->|"collect → verify → save"| DB[(MongoDB)]

    OP -->|"SUCCESSION_NOTIFICATION"| Resend[Resend Email]
    OP -->|"ADMIN_FALLBACK_NOTIFICATION"| Resend
    OP -->|"GITHUB_REPO_SYNC"| GSW["githubSyncWorker"]
    OP -->|"VERIFICATION_CONTRACT_GENERATE"| CGS["contractGenerationService"]

    GSW -->|"branches, commits, PRs, CI"| GitHub[GitHub API]
    GSW --> DB
    CGS -->|"Gemini AI"| Gemini[Gemini API]
    CGS --> DB
```

**Evidence collector**: BullMQ worker that processes evidence submissions through the full pipeline: collect → snapshot → verify → save result → update issue → notify.

**Outbox processor**: Polls `EventOutbox` collection every 5 seconds. Handles email dispatch, repository sync triggers, and contract generation triggers. Implements at-least-once delivery semantics.

**GitHub sync worker**: Invoked by outbox or API call. Syncs branches, commits (30 most recent), pull requests (30 open + 20 closed), and CI workflow runs (20 most recent).

---

## Real-time communication

WebSocket (native `ws`) mounted on the same HTTP server. NGINX proxies WebSocket upgrades from `/api/` path.

```
Browser → wss://codexa.in/api/ → NGINX (Upgrade header) → Backend (ws server)
```

Authentication: JWT from cookie or `?token=` query param.
Heartbeat: 30-second ping interval, stale connections terminated.
Message types: `typing` (indicator broadcast) and `message` (persisted + broadcast).

---

## Deployment

| Component | Container | Port |
|---|---|---|
| NGINX | `nginx` | 80, 443 |
| Frontend | `frontend` | 80 (static) |
| Backend | `backend` | 3000 |
| MongoDB | external managed | — |
| Redis | external managed | — |

SSL: Let's Encrypt certificates at `/etc/letsencrypt/live/codexa.in/`. TLS 1.2+1.3, HTTP/2 enabled. All HTTP → HTTPS redirect. `www` → non-`www` redirect.

---

## Environment variables

See [`Backend/.env.example`](file:///Users/vineetchandel/Developer/Codexa-main/Backend/.env.example) for the full list. Major groups:

| Group | Variables | Purpose |
|---|---|---|
| Database | `DB_LINK` | MongoDB connection string |
| Server | `PORT`, `JWT_SECRET`, `NODE_ENV` | Express config |
| Redis | `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD` | Cache/queue store |
| URLs | `AT_FRONT`, `AT_BACK`, `AT_PORT`, `AT_SYSTEM_API` | Frontend/backend URLs, API prefix |
| Cloudinary | `CLOUD_NAME`, `CLOUD_KEY`, `CLOUD_SECRET` | Image uploads |
| Email | `EMAIL`, `PASSWORD`, `RESEND_API_KEY` | Nodemailer + Resend |
| Payments | `RAZORPAY_KEY_ID`, `RAZORPAY_SECRET` | Razorpay integration |
| OAuth | `OAUTH_CLIENT`, `OAUTH_SECRET_KEY`, `GOOGLE_REDIRECT_URI` | Google sign-in |
| TTS | `ELEVENLABS_API_KEY`, `ELEVENLABS_*_VOICE_ID`, `ELEVENLABS_MODEL_ID` | Text-to-speech |
| GitHub | `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `GITHUB_APP_SLUG` | GitHub App integration |
