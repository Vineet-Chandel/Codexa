---
sidebar_position: 1
title: "System Overview"
description: "High-level architecture of the CodeSarthi platform."
---

# System Overview

This page explains how CodeSarthi's components connect, how data flows through the system, and what runs where.

## Deployment topology

CodeSarthi runs as three Docker containers behind an NGINX reverse proxy.

```mermaid
graph TB
    Browser["Browser (React 19 SPA)"]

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

## Layer structure

### Frontend

| Layer | Technology | Purpose |
|-------|-----------|---------|
| View | React 19, JSX | UI components |
| Routing | React Router v7 | SPA navigation, protected routes |
| State | Redux Toolkit | Global state (user, connections, feed, chat, blocked) |
| Styling | Tailwind CSS 3 + DaisyUI 5 | Utility-first CSS, dark theme via `data-theme` |
| Animation | Framer Motion, GSAP | Page transitions, micro-animations |
| Data viz | Recharts, XYFlow, Mermaid | Charts, flowcharts, architecture diagrams |
| Rich editing | Monaco Editor | Code blocks in notes |
| Real-time | Native WebSocket | Chat, typing indicators |
| Search | Fuse.js | Client-side fuzzy search |

### Backend

| Layer | Technology | Purpose |
|-------|-----------|---------|
| HTTP | Express 5 | REST API, cookie parsing, CORS, rate limiting |
| WebSocket | `ws` (native) | Real-time chat, typing indicators |
| Auth | JWT (cookie-based) + Google OAuth | Session management |
| Database | Mongoose 9 / MongoDB | Primary data store (maxPoolSize: 10) |
| Cache | Redis (`redis` client) | OTP storage, session caching |
| Job queue | BullMQ (`ioredis`) | Evidence collection, repo sync, contract generation |
| Email | Resend (primary), Nodemailer (legacy) | Transactional email |
| File storage | Cloudinary + Multer | Image/file uploads |
| Payments | Razorpay | Order creation |

## Request flow

Every HTTP request follows this path:

```
Browser → NGINX (:443)
  ├─ /            → Frontend (:80)  → static HTML/JS/CSS
  ├─ /api/*       → Backend (:3000) → Express middleware stack → route handler
  └─ /login/google/* → Backend (:3000) → Google OAuth flow
```

The Express middleware stack runs in this order:

1. `cookieParser()` — parse cookies from the request
2. `cors()` — validate origin against `AT_FRONT`
3. `express.json()` — parse JSON body
4. Route-specific middleware:
   - `userAuth` — verify JWT, attach `req.user`
   - `requireTeamMembership` — verify team membership, attach `req.membership`
   - `requireTeamLeader` / `requireTeamLeaderOrAdmin` — role checks
   - Rate limiters — per-route (e.g., bot chat, team join)

## Data stores

### MongoDB

Primary data store. Holds all 45 collections (see [Data Models](../data-models/models.md)). Connected via Mongoose with `maxPoolSize: 10`.

Key index patterns:
- Unique: `Users.gmail`, `Users.username`, `(TeamMember.teamId, TeamMember.userId)`
- Query: `(Issue.projectId, Issue.status)`, `(Note.owner, Note.isDeleted, Note.updatedAt)`
- Sparse: `Team.inviteCode`

### Redis

Serves two purposes with two separate client libraries:

| Client | Library | Purpose |
|--------|---------|---------|
| Cache client | `redis` (node-redis) | OTP storage, session caching |
| Queue client | `ioredis` | BullMQ job queue backend |

## Background processing

Three background processing systems run inside the backend process:

1. **BullMQ workers** — Redis-backed job queues for evidence collection and contract generation
2. **Outbox processor** — polls MongoDB every 5 seconds for pending events (email, sync, contract triggers)
3. **GitHub sync worker** — invoked by the outbox to sync repository data

See [Background Jobs](./background-jobs.md) for details.

## Real-time communication

WebSocket connections are handled by the native `ws` library, mounted on the same HTTP server.

```
Browser → wss://codexa.in/api/ → NGINX (Upgrade) → Backend (ws server)
```

Two message types: `message` (persisted + broadcast) and `typing` (broadcast only). See [Real-time Architecture](./real-time.md) for details.

## What's next

- [Verification Pipeline](./verification-pipeline.md) — the 3-agent AI system
- [Auth and RBAC](./auth-and-rbac.md) — JWT, OAuth, roles
- [Background Jobs](./background-jobs.md) — BullMQ + outbox pattern
- [Real-time Architecture](./real-time.md) — WebSocket internals
