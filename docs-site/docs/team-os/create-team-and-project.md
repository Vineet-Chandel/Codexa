---
sidebar_position: 1
title: "Create a Team and Project"
description: "Tutorial: create your first team, invite members, and set up a project."
---

# Create a Team and Project

This tutorial walks you through creating a team, inviting a member, and setting up your first project with an issue. By the end you will have a working project board.

## Prerequisites

- A running CodeSarthi instance (see [Quickstart](../getting-started/quickstart.md))
- A registered account

## 1. Create a team

1. Log in and navigate to **Teams** in the sidebar.
2. Click **Create Team**.
3. Fill in:
   - **Name**: e.g., "Backend Squad"
   - **Description**: e.g., "Core API development team"
4. Click **Create**.

**What happens behind the scenes:**

```mermaid
sequenceDiagram
    participant You as You
    participant FE as Frontend
    participant BE as Backend
    participant DB as MongoDB

    You->>FE: Fill form + click Create
    FE->>BE: POST /api/teams/ { name, description }
    BE->>DB: Create Team { ownerId: you, createdBy: you }
    BE->>DB: Create TeamMember { role: "leader", status: "active" }
    BE->>DB: Create Conversation { type: "team_general" }
    BE->>DB: Update Team.generalConversationId
    BE-->>FE: 201 { team }
    FE-->>You: Redirect to team dashboard
```

You are now the **team leader**. This is the only role that can delete the team, transfer ownership, or manage invite links.

## 2. Invite a team member

1. In your team dashboard, click **Invite Members**.
2. Click **Generate Invite Link**.
3. Copy the link and share it with your teammate.

The invite link format: `https://codexa.in/invite/<code>`

Invite codes expire after the configured duration. You can regenerate them at any time.

**When your teammate clicks the link:**

```mermaid
sequenceDiagram
    participant M as Teammate
    participant FE as Frontend
    participant BE as Backend
    participant DB as MongoDB

    M->>FE: Open /invite/:code
    FE->>BE: GET /api/teams/invite/:code
    BE->>DB: Team.findOne({ inviteCode, inviteCodeExpiresAt > now })
    BE-->>FE: { team details }
    M->>FE: Click "Join"
    FE->>BE: POST /api/teams/join { inviteCode }
    BE->>DB: Create TeamMember { role: "member" }
    BE->>DB: Team.memberCount += 1
    BE->>DB: Add user to generalConversation.members
    BE-->>FE: 200 { team }
```

## 3. Create a project

1. Inside your team, click **Projects** → **Create Project**.
2. Fill in:
   - **Title**: e.g., "Auth Service"
   - **Description**: what this project covers
   - **Priority**: low / medium / high / urgent
3. Click **Create**.

The project starts in `planning` status. You can change it to `active` when work begins.

## 4. Create an issue

1. Inside the project, click **Create Issue**.
2. Fill in:
   - **Title**: e.g., "Implement password reset flow"
   - **Type**: `feature`, `bug`, `task`, `improvement`, `epic`, or `story`
   - **Priority**: `low`, `medium`, `high`, `urgent`, or `critical`
   - **Description**: describe what needs to be done
3. Optionally: click **Generate Description** to let the AI write a detailed description from your title.
4. Click **Create**.

The issue starts with status `open` and `verificationStatus: "unverified"`.

## 5. Assign the issue

Two ways to assign:

- **Self-claim**: the developer clicks **Claim** on the issue → `POST /api/teams/:teamId/issues/:issueId/claim`
- **Leader assigns**: the leader selects a member → `POST /api/teams/:teamId/issues/:issueId/assign`

## What's next

Now that you have a team, project, and issue:

- [Issue Lifecycle](./issue-lifecycle.md) — the full issue workflow from open to verified
- [Verification Contracts](./verification-contracts.md) — generate AI contracts for issues
- [GitHub Integration](./github-integration.md) — connect a GitHub repo for code evidence
- [Manage Team Members](./manage-team-members.md) — roles, permissions, succession
