# CodeSarthi


[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## What is CodeSarthi?


| Section | What it does |
|---------|-------------|
| **TeamOS** | Teams → Projects → Issues → AI Verification. 3-agent adversarial verification (Pramana). GitHub integration. Analytics. |
| **DevConnect** | Connection requests. Real-time chat (WebSocket). Developer discovery. Leaderboard. |
| **Dev Diary** | Goals tracking. Block-editor notes. Schedules. Convert notes to issues. |
| **Toolkit** | Tech documentation viewer. Flashcards. |

## Tech stack

| Layer | Technologies |
|-------|-------------|
| **Frontend** | React 19, Vite, Tailwind CSS 3, DaisyUI 5, Redux Toolkit, Framer Motion, GSAP |
| **Backend** | Express 5, Mongoose 9, native WebSocket (`ws`), BullMQ |
| **Infrastructure** | MongoDB, Redis, NGINX, Docker Compose |

## Getting started

### Prerequisites

- Node.js 18+
- MongoDB 6+ (or Atlas)
- Redis 7+ (or cloud provider)

### Quick start

```bash
# Clone
git clone https://github.com/codexa/codexa.git
cd codesarthi

# Backend
cd Backend
cp .env.example .env
# Edit .env with your credentials (see docs)
npm install
npm run dev

# Frontend (new terminal)
cd Frontend
npm install
npm run dev
```

Open `http://localhost:5173` — you're in.

### Docker

```bash
docker compose up --build
```

Runs NGINX (:443), Frontend (:80), and Backend (:3000).

## Documentation

Full documentation is available at the [docs site](./docs-site/):

- [Quickstart](./docs-site/docs/getting-started/quickstart.md)
- [Environment Variables](./docs-site/docs/getting-started/environment-variables.md)
- [System Architecture](./docs-site/docs/architecture/system-overview.md)
- [Verification Pipeline](./docs-site/docs/architecture/verification-pipeline.md)
- [API Reference](./docs-site/docs/api-reference/overview.md)
- [Contributing](./CONTRIBUTING.md)

## Architecture

```
Browser → NGINX (:443) → Frontend (:80) + Backend (:3000) → MongoDB + Redis
                                ↕
                    GitHub API, Gemini AI, Groq AI,
                    Cloudinary, Resend, ElevenLabs
```

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full system design with Mermaid diagrams.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for development setup, branch naming, and PR guidelines.

## License

MIT
