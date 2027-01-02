---
sidebar_position: 6
title: "GitHub Integration"
description: "How to install the GitHub App, connect a repository, and sync data."
---

# GitHub Integration

Connect a GitHub repository to a project to enable code evidence collection, commit tracking, and CI status monitoring.

## Install the GitHub App

1. Navigate to **Team Settings** → **GitHub**.
2. Click **Install GitHub App**.
3. You are redirected to GitHub to authorize the CodeSarthi app.
4. Select the repositories you want to grant access to.
5. Complete the installation.

```bash
GET /api/github/install
# Redirects to GitHub App installation page
```

After installation, the setup callback is triggered:

```bash
GET /api/github/setup?installation_id=...&setup_action=install
```

## Connect a repository

1. Inside a project, click **Settings** → **Connect Repository**.
2. Select from your accessible repositories.
3. Click **Connect**.

```bash
# List accessible repos
GET /api/github/repositories

# Connect repo to project
POST /api/projects/:projectId/github/repository
Body: { "repositoryId": "..." }
```

## Sync repository data

After connecting, trigger a sync to pull branches, commits, PRs, and CI data:

```bash
POST /api/projects/:projectId/github/sync
```

This creates a `GITHUB_REPO_SYNC` event in the outbox, which the outbox processor picks up and calls `githubSyncWorker.syncRepositoryData()`.

### What gets synced

| Data | Stored in | Purpose |
|------|-----------|---------|
| Branches | `Branch` model | Track active branches |
| Commits | `Commit` model | Commit history, diffs |
| Pull Requests | `PullRequest` model | PR status, reviews |
| CI Executions | `CIExecution` model | Test pass/fail status |

## View commits

```bash
# List project commits
GET /api/projects/:projectId/github/commits

# Commit details with diff
GET /api/projects/:projectId/github/commits/:sha
```

## Webhooks

The GitHub App sends webhook events to:

```bash
POST /api/github/webhook/
```

Webhook payloads are verified using `GITHUB_WEBHOOK_SECRET` signature validation. The webhook handler processes push events, PR events, and installation events.

## Required environment variables

| Variable | Purpose |
|----------|---------|
| `GITHUB_APP_ID` | GitHub App identifier |
| `GITHUB_APP_PRIVATE_KEY` | RSA private key for JWT signing |
| `GITHUB_WEBHOOK_SECRET` | Webhook payload signature verification |
| `GITHUB_APP_SLUG` | App URL slug for install link |

## Notify leader to link repo

If a project doesn't have a connected repository, any team member can request the leader to connect one:

```bash
POST /api/teams/:teamId/projects/:projectId/notify-leader
```
