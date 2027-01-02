---
sidebar_position: 5
title: "Auth and RBAC"
description: "How authentication and role-based access control work in CodeSarthi."
---

# Auth and RBAC

CodeSarthi uses cookie-based JWT authentication with Google OAuth as an alternative sign-in method. Access control is enforced at three levels: platform, team, and issue.

## Authentication methods

### Email/password

```mermaid
sequenceDiagram
    participant B as Browser
    participant BE as Backend
    participant DB as MongoDB

    B->>BE: POST /api/auth/signup { gmail, password, firstName, lastName, username }
    BE->>BE: Validate fields (validator lib)
    BE->>BE: Hash password (bcryptjs, 10 rounds)
    BE->>DB: new User({...}).save()
    BE->>BE: user.getJWT() → jwt.sign({_id}, JWT_SECRET, {expiresIn: "1d"})
    BE-->>B: Set-Cookie: token=JWT (httpOnly, secure, sameSite)
    BE-->>B: 200 { user }
```

### Google OAuth

```mermaid
sequenceDiagram
    participant B as Browser
    participant BE as Backend
    participant G as Google OAuth
    participant DB as MongoDB

    B->>BE: GET /login/google
    BE-->>B: 302 → Google consent screen
    B->>G: User grants consent
    G-->>BE: GET /login/google/callback?code=...&state=...
    BE->>BE: Verify CSRF state cookie
    BE->>G: Exchange code → access_token + id_token
    BE->>G: Verify id_token → { email, name, picture }
    BE->>DB: User.findOne({ gmail: email })

    alt New user
        BE->>DB: Create User with Google profile data
        BE-->>B: 302 → /complete-profile + Set-Cookie: google_signup (10min)
        Note over B: User picks a username
        B->>BE: POST /api/auth/complete-profile { username, password }
        BE->>DB: Update user with username + hashed password
        BE-->>B: Set-Cookie: token=JWT + redirect to /app
    else Existing user
        BE-->>B: 302 → /app + Set-Cookie: token=JWT
    end
```

## JWT token

| Property | Value |
|----------|-------|
| Algorithm | HS256 (default) |
| Payload | `{ _id: user._id }` |
| Expiry | 1 day (`expiresIn: "1d"`) |
| Storage | `token` cookie |
| Cookie flags | `httpOnly: true`, `secure: true` (production), `sameSite: "none"` (production) / `"lax"` (dev) |
| Max age | 8 hours (`maxAge: 8 * 60 * 60 * 1000`) |

## Middleware stack

### `userAuth`

**File**: `middlewares/userAuth.js`

Runs on every protected route. Extracts `token` from cookies, verifies with `jwt.verify`, loads the user from MongoDB, and attaches `req.user`.

```
Request → cookieParser → cors → userAuth → route handler
                                   ↓
                          jwt.verify(token, JWT_SECRET)
                                   ↓
                          User.findById(decoded._id)
                                   ↓
                          req.user = user
```

If the token is missing or invalid, the middleware returns `401`.

### `requireTeamMembership`

**File**: `middleware/team.js`

Checks that `req.user` is an active member of the team identified by `:teamId`. Attaches `req.membership` (the `TeamMember` document).

### `requireTeamLeader`

**File**: `middleware/team.js`

Requires `req.membership.role === "leader"`. Returns `403` otherwise.

### `requireTeamLeaderOrAdmin`

**File**: `middleware/team.js`

Requires `req.membership.role` to be either `"leader"` or `"admin"`.

### `requireIssueOwnerOrLeader`

**File**: `middleware/issue.js`

Allows access if the user is the issue creator, a team leader, or a team admin.

## Role hierarchy

### Platform level

| Field | Type | Purpose |
|-------|------|---------|
| `User.isAdmin` | Boolean | Platform-wide admin access |
| `User.tier` | String | Feature tier: `Saarthi Free`, `Saarthi Pro`, `Saarthi Team` |

### Team level

| Role | Can create issues | Can manage members | Can delete team | Can transfer ownership |
|------|------------------|--------------------|-----------------|----------------------|
| `leader` | ✅ | ✅ | ✅ | ✅ |
| `admin` | ✅ | ✅ (limited) | ❌ | ❌ |
| `member` | ✅ | ❌ | ❌ | ❌ |

The `leader` role is always singular per team. When a leader leaves, the succession engine promotes the most senior admin. See `services/teamSuccession.js`.

### Issue level

Issue mutations (archive, delete) check:

1. Is the user the issue creator? → allowed
2. Is the user a team leader? → allowed
3. Is the user a team admin? → allowed (for delete only)
4. Otherwise → `403`

## WebSocket authentication

WebSocket connections reuse the same JWT:

1. Extract token from cookie header, OR from `?token=` query parameter
2. Call `authenticateSocket(token)` → `jwt.verify` → `User.findById`
3. If invalid → close connection with code `1008 Unauthorized`
4. If valid → set `socket.userId` and add to online user map

## Email verification

After signup, users can verify their email:

1. `GET /api/auth/verify-email` → generates a 6-digit OTP, stores in Redis (5-minute TTL), sends via Resend
2. `POST /api/auth/verify-email { otp }` → verifies against Redis, sets `User.isVerified = true`

## Password reset

Two flows:

1. **Logged in**: `PATCH /api/auth/reset-password { oldPassword, newPassword }` — verify old password first
2. **Forgot password**: `POST /api/auth/forgot-password { email }` → send reset link → `PATCH /api/auth/forgot-password/:token { newPassword }`

## Rate limiting

Rate limiters are applied per-route using `express-rate-limit`:

| Route | Window | Max requests |
|-------|--------|-------------|
| `POST /api/bot/chat` | Per route config | Rate limited |
| `POST /api/teams/join` | Per route config | Rate limited |
| `POST /api/issues/generate-description` | Per route config | Rate limited |
| `POST /api/conversations/:id/messages` | Per route config | Rate limited |
| `POST /api/messages/:id/regenerate` | Per route config | Rate limited |

## What's next

- [API Reference — Authentication](../api-reference/authentication.md) — endpoint details
- [API Reference — Teams](../api-reference/teams.md) — team management endpoints
