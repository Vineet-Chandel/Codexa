---
sidebar_position: 3
title: "Issue Lifecycle"
description: "How to create, assign, track, and verify issues."
---

# Issue Lifecycle

Issues flow through a defined lifecycle from creation to verified completion. This guide covers each stage.

## Lifecycle overview

```mermaid
stateDiagram-v2
    [*] --> open: Create issue
    open --> in_progress: Claim / Assign
    in_progress --> under_review: Submit evidence
    under_review --> verified: AI verifies (VERIFIED)
    under_review --> in_progress: AI rejects (NOT_VERIFIED)
    under_review --> needs_review: AI uncertain (NEEDS_HUMAN_REVIEW)
    needs_review --> verified: Human approves
    needs_review --> in_progress: Human rejects
    verified --> closed: Close issue
    open --> closed: Close without verification
    in_progress --> closed: Close without verification
```

## Create an issue

Inside a project, click **Create Issue** or use the API:

```bash
POST /api/teams/:teamId/projects/:projectId/issues
Body: {
  "title": "Implement password reset",
  "type": "feature",
  "priority": "high",
  "description": "...",
  "deadline": "2026-02-01T00:00:00Z",
  "allocatedTime": 480
}
```

### Issue types

`feature`, `bug`, `task`, `improvement`, `epic`, `story`

### Priority levels

`low`, `medium`, `high`, `urgent`, `critical`

### AI-generated descriptions

Click **Generate Description** or call:

```bash
POST /api/issues/generate-description
Body: { "title": "Implement password reset" }
```

Uses Groq (LLaMA) to generate a detailed issue description from the title.

## Assign an issue

Two assignment methods:

| Method | Who | Endpoint |
|--------|-----|----------|
| **Self-claim** | Any team member | `POST /issues/:issueId/claim` |
| **Leader assigns** | Leader or admin | `POST /issues/:issueId/assign { assignedTo }` |

To unclaim: `POST /issues/:issueId/unclaim`

## Update an issue

```bash
PATCH /api/teams/:teamId/issues/:issueId
Body: { "status": "in_progress", "priority": "urgent" }
```

Updates are logged as `IssueActivity` records for the audit trail.

## Comments

Add discussion context to issues:

```bash
# Add comment
POST /api/teams/:teamId/issues/:issueId/comments
Body: { "content": "Looks good, but add error handling" }

# Edit comment
PATCH /api/teams/:teamId/issues/:issueId/comments/:commentId
Body: { "content": "Updated comment" }

# Delete comment
DELETE /api/teams/:teamId/issues/:issueId/comments/:commentId
```

## Verification workflow

The core CodeSarthi differentiator — AI-verified task completion:

1. **Generate a contract** — defines what "done" means (see [Verification Contracts](./verification-contracts.md))
2. **Do the work** — write code, make commits, open PRs
3. **Submit evidence** — point the system at your GitHub activity (see [Submit Evidence](./submit-evidence.md))
4. **AI verifies** — the 3-agent Pramana pipeline evaluates your work
5. **Review result** — check the verdict and address gaps

### Verification statuses

| Status | Meaning | Next step |
|--------|---------|-----------|
| `unverified` | No verification attempted | Generate contract, submit evidence |
| `pending` | Verification in progress | Wait for result |
| `verified` | All checkpoints passed | Close the issue |
| `partially_verified` | Some checkpoints passed | Address gaps, resubmit |
| `not_verified` | Critical failures | Fix issues, resubmit |
| `needs_human_review` | Ambiguous evidence | Leader reviews manually |
| `failed` | Pipeline error | Retry |

## Archive an issue

```bash
PATCH /api/teams/:teamId/issues/:issueId/archive
```

Requires issue owner or team leader/admin.

## Delete an issue

```bash
DELETE /api/teams/:teamId/issues/:issueId
```

Requires team leader or admin.
