---
slug: /
sidebar_position: 1
title: Welcome to CodeSarthi
---

# CodeSarthi Documentation


## What you can do

| Section | What it does |
|---------|-------------|
| **TeamOS** | Create teams → projects → issues. AI-generated verification contracts. 3-agent adversarial verification (Pramana pipeline). GitHub integration. Analytics. |
| **DevConnect** | Send connection requests. Real-time chat over WebSocket. Explore developers. Leaderboard. |
| **Dev Diary** | Track goals. Write notes in a block editor. Schedule tasks. Convert notes into team issues. |
| **Toolkit** | Browse tech documentation. Study with flashcards. |

## Quick links

- **New here?** Start with the [Quickstart](./getting-started/quickstart.md) — you'll have a running local instance in 10 minutes.
- **Deploying?** See [Docker Deploy](./getting-started/docker-deploy.md).
- **Building features?** Read the [System Overview](./architecture/system-overview.md) first.
- **Calling the API?** Jump to the [API Reference](./api-reference/overview.md).
- **Contributing?** Follow the [Development Setup](./contributing/development-setup.md) guide.

## Tech stack at a glance

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, Tailwind CSS 3, DaisyUI 5, Redux Toolkit, Framer Motion |
| Backend | Express 5, Mongoose 9, native WebSocket (`ws`), BullMQ |
| Infra | MongoDB, Redis, NGINX, Docker Compose |

## Architecture overview

```mermaid
graph TB
    Browser["Browser (React SPA)"]

    subgraph "Docker Compose"
        Nginx["NGINX :443"]
        FE["Frontend :80"]
        BE["Backend :3000"]
    end

    subgraph "Data stores"
        Mongo[(MongoDB)]
        Redis[(Redis)]
    end

    subgraph "External services"
        GitHub["GitHub API"]
        Gemini["Gemini AI"]
        Groq["Groq AI"]
        Cloudinary["Cloudinary"]
        Resend["Resend Email"]
    end

    Browser -->|HTTPS| Nginx
    Nginx -->|"/"| FE
    Nginx -->|"/api/"| BE
    Nginx -->|"WebSocket"| BE
    BE --> Mongo
    BE --> Redis
    BE --> GitHub
    BE --> Gemini
    BE --> Groq
    BE --> Cloudinary
    BE --> Resend
```
