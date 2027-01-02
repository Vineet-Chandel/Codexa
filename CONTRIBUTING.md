# Contributing to CodeSarthi

Thank you for your interest in contributing to CodeSarthi! This guide covers the process from fork to merged PR.

## Getting started

1. **Fork** the repository on GitHub.
2. **Clone** your fork: `git clone https://github.com/YOUR_USERNAME/codexa.git`
3. **Set up** the development environment — see the [Development Setup](./docs-site/docs/contributing/development-setup.md) guide.

## Development workflow

### 1. Create a branch

```bash
git checkout -b feat/your-feature-name
```

Use these branch prefixes:

| Prefix | Purpose |
|--------|---------|
| `feat/` | New feature |
| `fix/` | Bug fix |
| `docs/` | Documentation |
| `refactor/` | Code refactoring |
| `test/` | Tests |
| `chore/` | Build, CI, deps |

### 2. Make your changes

- Follow the existing code style
- Add tests for new features when possible
- Update documentation if you change APIs or behavior

### 3. Commit

Use [Conventional Commits](https://www.conventionalcommits.org/):

```bash
git commit -m "feat(teams): add team archive notification"
git commit -m "fix(chat): prevent duplicate message sends"
git commit -m "docs(api): document verification endpoints"
```

### 4. Run checks

```bash
# Backend tests
cd Backend && npm test

# Frontend lint
cd Frontend && npm run lint
```

### 5. Push and open a PR

```bash
git push origin feat/your-feature-name
```

Open a Pull Request against `main`. Include:

- **What**: brief description of the change
- **Why**: motivation or issue link
- **How**: implementation approach (if non-obvious)
- **Testing**: how you verified it works

## Code structure

```
Backend/src/
├── routes/       → Define endpoints + middleware chains
├── controllers/  → Handle request/response, call services
├── services/     → Business logic
├── models/       → Mongoose schemas only
├── workers/      → Background job processors
└── Socket/       → WebSocket handlers

Frontend/src/
├── Pages/        → Top-level route components
├── components/   → Reusable UI
├── hooks/        → Custom React hooks
├── api/          → Axios API client modules
└── utils/        → Redux store, helpers
```

## Style guidelines

- Use `const`/`let`, never `var`
- Prefer `async`/`await` over raw `.then()`
- Destructure imports and parameters
- Keep functions small — extract helpers
- Comment **why**, not **what**

## Reporting issues

Open an issue on GitHub with:

- Steps to reproduce
- Expected vs actual behavior
- Environment (OS, Node version, browser)
- Screenshots if applicable

## Questions?

Reach out via the [Support](https://codexa.in/support) page or open a GitHub Discussion.
