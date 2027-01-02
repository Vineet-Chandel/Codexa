---
sidebar_position: 1
title: "API Overview"
description: "Base URL, authentication, errors, and conventions for the CodeSarthi API."
---

# API Reference — Overview

This section documents every HTTP endpoint in the CodeSarthi backend. All routes are mounted under the `/api` prefix.

## Base URL

| Environment | Base URL |
|-------------|----------|
| Local dev | `http://localhost:3000/api` |
| Production | `https://codexa.in/api` |

## Authentication

Most endpoints require a valid JWT token in the `token` cookie. The token is set automatically when you sign in via the web app.

For programmatic access, include the cookie in your requests:

```bash
# Sign in and capture the cookie
curl -c cookies.txt -X POST http://localhost:3000/api/auth/signin \
  -H "Content-Type: application/json" \
  -d '{"gmail": "you@example.com", "password": "your-password"}'

# Use the cookie on subsequent requests
curl -b cookies.txt http://localhost:3000/api/profile/me
```

### Auth levels

Routes use these middleware combinations:

| Short code | Middleware | Meaning |
|------------|-----------|---------|
| — | None | Public endpoint |
| `userAuth` | `userAuth` | Must be logged in |
| `+ membership` | `userAuth` + `requireTeamMembership` | Must be an active team member |
| `+ leader` | `userAuth` + `requireTeamLeader` | Must be the team leader |
| `+ leader/admin` | `userAuth` + `requireTeamLeaderOrAdmin` | Must be leader or admin |
| `+ rate limit` | `userAuth` + `express-rate-limit` | Rate-limited endpoint |

## Request format

- **Content-Type**: `application/json` for all POST/PATCH/PUT requests
- **File uploads**: `multipart/form-data` (uses Multer)
- **URL parameters**: `:paramName` in the path (e.g., `:teamId`, `:issueId`)
- **Query parameters**: standard query string (e.g., `?page=1&limit=20`)

## Response format

All responses return JSON. Successful responses typically have this shape:

```json
{
  "message": "Success message",
  "data": { ... }
}
```

Or for list endpoints:

```json
{
  "data": [ ... ],
  "total": 42,
  "page": 1,
  "limit": 20
}
```

## Error responses

Errors return an appropriate HTTP status code with a JSON body:

```json
{
  "message": "Error description"
}
```

| Status | Meaning |
|--------|---------|
| `400` | Bad request — validation failed, missing fields |
| `401` | Unauthorized — missing or invalid JWT |
| `403` | Forbidden — insufficient role/permissions |
| `404` | Not found — resource does not exist |
| `409` | Conflict — duplicate resource (e.g., username taken) |
| `429` | Too many requests — rate limit exceeded |
| `500` | Internal server error |

## Pagination

Pagination is handled inline per route. Common query parameters:

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | number | `1` | Page number (1-indexed) |
| `limit` | number | `20` | Items per page |

Not all list endpoints support pagination. Check individual endpoint docs.

## WebSocket API

Real-time features use native WebSocket, not REST. See the [WebSocket Reference](./websocket.md) for connection details and message formats.

## Route sections

| Section | Description | Link |
|---------|-------------|------|
| Authentication | Signup, signin, OAuth, email verification, password reset | [Auth](./authentication.md) |
| Profile | User profile CRUD, profile picture | [Profile](./profile.md) |
| Connections | Connection requests, blocking, feed | [Connections](./connections.md) |
| Chat | Conversations, messages, attachments | [Chat](./chat.md) |
| Teams | Team CRUD, members, invites | [Teams](./teams.md) |
| Projects | Project CRUD, banners, notifications | [Projects](./projects.md) |
| Issues | Issue CRUD, comments, assignment | [Issues](./issues.md) |
| Verification | Contracts, evidence, results | [Verification](./verification.md) |
| GitHub | App install, repo sync, webhooks | [GitHub](./github.md) |
| Shastra Bot | AI chatbot conversations | [Shastra Bot](./shastra-bot.md) |
| Goals/Notes/Schedules | Dev diary endpoints | [Dev Diary](./goals-notes-schedules.md) |
| Explore | Discovery, leaderboard, search | [Explore](./explore.md) |
| Platform | Feedback, newsletter, payments | [Platform](./platform.md) |
| WebSocket | Real-time events | [WebSocket](./websocket.md) |
