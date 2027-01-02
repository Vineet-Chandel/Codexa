---
sidebar_position: 1
title: "Development Setup"
description: "Set up your development environment for contributing to CodeSarthi."
---

# Development Setup

This guide walks you through forking the repository, running the development environment, running tests, and submitting a pull request.

## 1. Fork and clone

```bash
# Fork the repo on GitHub, then:
git clone https://github.com/YOUR_USERNAME/codexa.git
cd codesarthi
```

## 2. Set up the backend

```bash
cd Backend
cp .env.example .env
```

Edit `.env` with your local credentials. See [Environment Variables](../getting-started/environment-variables.md) for the full reference.

```bash
npm install
npm run dev
```

Verify the server starts:

```
Server is running on port 3000
Database connected !
Redis Connected Successfully!
```

## 3. Set up the frontend

Open a new terminal:

```bash
cd Frontend
npm install
npm run dev
```

Verify Vite starts:

```
  VITE v7.2.4  ready in 500ms
  ➜  Local:   http://localhost:5173/
```

## 4. Run tests

```bash
cd Backend
npm test
```

This runs Jest. Currently there is one test file: `src/tests/verificationEngine.test.js`.

Expected output:

```
PASS  src/tests/verificationEngine.test.js
  Verification Engine
    ✓ should ... (xxx ms)

Test Suites: 1 passed, 1 total
Tests:       X passed, X total
```

## 5. Project structure

```
CodeSarthi/
├── Backend/
│   ├── src/
│   │   ├── index.js           # Entry point
│   │   ├── configs/           # DB, Redis, queue, policy configs
│   │   ├── controllers/       # Route handlers (22 files)
│   │   ├── middleware/        # Team/issue RBAC middleware
│   │   ├── middlewares/       # Auth middleware (userAuth)
│   │   ├── models/            # Mongoose schemas (45 files)
│   │   ├── routes/            # Route definitions (36 files)
│   │   ├── services/          # Business logic (12 files)
│   │   ├── workers/           # Background job workers (4 files)
│   │   ├── Socket/            # WebSocket handlers
│   │   └── tests/             # Test files
│   ├── docs/                  # API.md, MODELS.md
│   └── package.json
├── Frontend/
│   ├── src/
│   │   ├── App.jsx            # Route definitions
│   │   ├── Pages/             # Page components
│   │   ├── components/        # Shared components
│   │   └── utils/             # Redux store, helpers
│   ├── docs/                  # ROUTING.md
│   └── package.json
├── nginx/                     # Reverse proxy config
├── docs-site/                 # Docusaurus documentation site
├── docker-compose.yml
└── ARCHITECTURE.md
```

## 6. Branch naming

Use these prefixes:

| Prefix | Use for |
|--------|---------|
| `feat/` | New features |
| `fix/` | Bug fixes |
| `docs/` | Documentation changes |
| `refactor/` | Code refactoring |
| `test/` | Adding or updating tests |
| `chore/` | Build, CI, dependency updates |

Example: `feat/add-issue-labels`, `fix/websocket-reconnect`

## 7. Commit messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat(teams): add team archive endpoint
fix(chat): handle empty message content
docs(api): add verification contract endpoints
refactor(auth): extract JWT logic to util
test(verification): add adversarial edge cases
```

## 8. Submit a pull request

1. Create your feature branch: `git checkout -b feat/your-feature`
2. Make your changes
3. Run tests: `npm test`
4. Run the linter (frontend): `cd Frontend && npm run lint`
5. Commit with a conventional commit message
6. Push and open a PR against `main`
7. Fill in the PR template describing your changes

## Code conventions

### Backend

- **Route files**: define routes and middleware chains, delegate to controllers
- **Controllers**: handle request/response, call services
- **Services**: contain business logic, call models
- **Models**: define Mongoose schemas, no business logic
- **Workers**: process background jobs, import services

### Frontend

- **Pages/**: top-level route components
- **components/**: reusable UI components
- **hooks/**: custom React hooks
- **utils/**: Redux store, helper functions

### Style

- No semicolons (backend follows existing style)
- Use `const` and `let`, never `var`
- Async/await over raw promises
- Destructure imports and function parameters
