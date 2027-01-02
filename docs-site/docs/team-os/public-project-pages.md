---
sidebar_position: 10
title: "Public Project Pages"
description: "How to make projects public and discoverable on CodeSarthi."
---

# Public Project Pages

Projects can be made public to showcase your team's work to the community. Public projects appear in the global Explore page.

## Toggle visibility

By default, all projects are private and visible only to team members.

1. Go to **Project Settings**.
2. Toggle the **Public Project** switch.

```bash
PATCH /api/teams/:teamId/projects/:projectId
Body: { "isPublic": true }
```

Only team leaders and admins can change project visibility.

## What becomes public?

When a project is public, non-team members can view:
- Project title, description, and status
- Active and completed issues (title and status only)
- Overall verification metrics
- The team name and members list

Non-team members **cannot**:
- View issue descriptions, comments, or verification contracts
- View GitHub commits or PRs
- Create, claim, or comment on issues

## Explore integration

Public projects are automatically indexed in the platform's global search and appear on the [Explore API](../api-reference/explore.md):

```bash
GET /api/explore/projects
```

## Reverting to private

You can make a project private again at any time.

```bash
PATCH /api/teams/:teamId/projects/:projectId
Body: { "isPublic": false }
```

This immediately removes the project from the Explore page and revokes public access.
