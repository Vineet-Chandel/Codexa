---
sidebar_position: 10
title: "GitHub"
description: "API reference for GitHub App integration endpoints."
---

# API Reference — GitHub

Endpoints for the GitHub App integration: installation, webhooks, and syncing repository data.

## Installation and Setup

### GET `/api/github/install`

Redirects the user to the GitHub App installation page.

**Auth**: `userAuth`

---

### GET `/api/github/setup`

Callback endpoint after GitHub App installation.

**Auth**: None (GitHub redirect)

**Query parameters:**
- `installation_id`: GitHub installation ID
- `setup_action`: e.g., "install", "update"

---

### GET `/api/github/repositories`

List all repositories accessible to the installed GitHub App for the current user.

**Auth**: `userAuth`

---

### POST `/api/projects/:projectId/github/repository`

Connect a specific repository to a CodeSarthi project.

**Auth**: `userAuth`, `teamMember` (Leader or Admin)

**Request body:**

```json
{
  "repositoryId": "12345678"
}
```

## Data Syncing

### POST `/api/projects/:projectId/github/sync`

Trigger a background sync of the connected repository's data (branches, commits, PRs). Uses the outbox pattern.

**Auth**: `userAuth`, `teamMember`

---

### GET `/api/projects/:projectId/github/commits`

List commits from the connected repository.

**Auth**: `userAuth`, `teamMember`

---

### GET `/api/projects/:projectId/github/commits/:sha`

Get details of a specific commit, including file diffs.

**Auth**: `userAuth`, `teamMember`

## Webhooks

### POST `/api/github/webhook/`

Receives webhook events from the GitHub App.

**Auth**: Verified via `x-hub-signature-256` header using `GITHUB_WEBHOOK_SECRET`.

**Supported events:**
- `push`: Sync new commits and branch updates
- `pull_request`: Sync PR status and review data
- `installation`: Handle app installation and removal
