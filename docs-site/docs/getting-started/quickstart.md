---
sidebar_position: 1
title: "Quickstart"
description: "Run CodeSarthi locally in 10 minutes."
---

# Quickstart

This tutorial walks you through cloning the repository, configuring environment variables, and running the backend and frontend on your machine. By the end you will have a working local instance.

## Prerequisites

| Tool | Minimum version | Check |
|------|----------------|-------|
| Node.js | 18+ | `node -v` |
| npm | 9+ | `npm -v` |
| MongoDB | 6+ (or Atlas cloud) | `mongosh --version` |
| Redis | 7+ (or cloud provider) | `redis-cli ping` |
| Git | any | `git --version` |

## 1. Clone the repository

```bash
git clone https://github.com/codexa/codexa.git
cd codesarthi
```

## 2. Set up the backend

```bash
cd Backend
cp .env.example .env
```

Open `.env` and fill in the **required** values. See the [Environment Variables](./environment-variables.md) reference for every variable.

At minimum you need:

```env
# Database
DB_LINK=mongodb://localhost:27017/codesarthi

# Auth
JWT_SECRET=change-me-to-a-random-64-char-string

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# URLs
AT_FRONT=http://localhost:5173
AT_BACK=http://localhost:3000

# AI (required for verification + resume features)
GEMINI_CHAT_API_KEY=your-gemini-key
GEMINI_VERIFICATION_ENGINE_API_KEY=your-gemini-key
GROQ_API_KEY=your-groq-key

# Email (required for OTP, notifications)
RESEND_API_KEY=your-resend-key

# File uploads
CLOUD_NAME=your-cloudinary-name
CLOUD_KEY=your-cloudinary-key
CLOUD_SECRET=your-cloudinary-secret

# Google OAuth
OAUTH_CLIENT=your-google-client-id
OAUTH_SECRET_KEY=your-google-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/login/google/callback
```

Install dependencies and start the server:

```bash
npm install
npm run dev
```

Expected output:

```
Server is running on port 3000
Database connected !
Redis Connected Successfully!
Starting Outbox Processor with interval 5000ms
```

## 3. Set up the frontend

Open a new terminal:

```bash
cd Frontend
npm install
npm run dev
```

Expected output:

```
  VITE v7.2.4  ready in 500ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

## 4. Verify it works

1. Open `http://localhost:5173` in your browser.
2. You should see the CodeSarthi landing page.
3. Click **Sign Up** and create an account with email/password.
4. After signup you land on the dashboard — you're in.

## 5. Create your first team (optional)

1. Navigate to **Teams** in the sidebar.
2. Click **Create Team**.
3. Give it a name and description.
4. You are now the team leader. See [Create Team and Project](../team-os/create-team-and-project.md) for the full tutorial.

## What's next

- [Environment Variables](./environment-variables.md) — every env var explained
- [Docker Deploy](./docker-deploy.md) — deploy with Docker Compose
- [System Overview](../architecture/system-overview.md) — understand the architecture
- [Development Setup](../contributing/development-setup.md) — set up for contributing
