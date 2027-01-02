---
sidebar_position: 7
title: "Analytics and Insights"
description: "How to use team analytics to track velocity and AI verification rates."
---

# Analytics and Insights

CodeSarthi provides team analytics to help you understand velocity, bottleneck areas, and AI verification success rates.

## Dashboard overview

The TeamOS dashboard shows key metrics calculated in real-time.

```bash
GET /api/analytics/teams/:teamId
```

Returns:
- **Total Issues**: total issues across all projects
- **Completed Issues**: issues in `verified` status
- **Verification Rate**: percentage of submissions that pass the AI pipeline on the first try
- **Active Members**: members who have claimed or updated issues in the last 7 days

## Project-level analytics

Each project tracks its own progress.

```bash
GET /api/analytics/teams/:teamId/projects/:projectId
```

Returns:
- **Completion Percentage**: calculated based on issue statuses
- **Open Issues by Priority**: breakdown of `critical`, `high`, `medium`, `low`
- **Time Allocated vs Actual**: tracks the `allocatedTime` field against submission timestamps

## Individual contributions

The Team Ledger tracks all activity points (XP) earned by members. XP is awarded for:
- Creating issues
- Completing and verifying issues (highest reward)
- Reviewing human-fallback verifications

```bash
# Get team ledger
GET /api/teams/:teamId/ledger
```

These points contribute to the member's global profile and ranking on the DevConnect leaderboard.

## Global leaderboard

Your verified work in TeamOS contributes to your public ranking.

```bash
GET /api/explore/leaderboard
```

Rankings are updated daily based on a composite score of AI-verified tasks, GitHub commits, and platform activity.
