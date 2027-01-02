---
sidebar_position: 1
title: "Connections and Feed"
description: "Tutorial: connect with developers, manage requests, and explore the feed."
---

# Connections and Feed

This tutorial walks you through connecting with other developers, managing requests, and discovering new people on CodeSarthi.

## Send a connection request

1. Find a developer through **Explore** or by visiting their profile.
2. Click **Connect**.

```bash
POST /api/request/send/:toUserName
```

The request appears in the other user's **Received Requests** list.

## Accept or reject a request

1. Navigate to **Connections** → **Requests**.
2. Click **Accept** or **Reject** on each request.

```bash
POST /api/request/review/:status/:connectionId
# status: "accepted" or "rejected"
```

Once accepted, both users can chat with each other.

## View your connections

```bash
GET /api/user/connections
```

Returns all accepted connections with user profiles.

## Remove a connection

```bash
DELETE /api/user/connections/:connectionUserId
```

## Block a user

```bash
POST /api/block/:toUserName
```

Blocked users cannot send you connection requests or messages.

```bash
# View blocked users
GET /api/user/blocked

# Unblock
DELETE /api/user/blocked/:blockedConUserId
```

## Explore developers

The **Explore** page shows:

- **Developers**: browse users by skills, activity
- **Leaderboard**: top contributors ranked by activity
- **Public projects**: discover open projects
- **Global search**: search across users and projects

```bash
GET /api/explore/developers
GET /api/explore/leaderboard
GET /api/explore/projects
GET /api/explore/search?q=react
GET /api/explore/metrics
```

## User feed

```bash
GET /api/user/feed
```

Returns a discovery feed of developers you might want to connect with, filtered to exclude existing connections and blocked users.

## Manage sent requests

```bash
# List pending sent requests
GET /api/user/requests/send

# Cancel a sent request
DELETE /api/user/requests/send/:requestId
```
