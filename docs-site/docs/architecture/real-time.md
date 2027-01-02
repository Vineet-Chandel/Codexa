---
sidebar_position: 4
title: "Real-time Architecture"
description: "How WebSocket connections power real-time chat and live updates."
---

# Real-time Architecture

CodeSarthi uses the native `ws` library (not Socket.IO) for real-time communication. WebSocket connections handle chat messages, typing indicators, and verification progress updates.

## Connection flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant N as NGINX
    participant WS as WebSocket Server

    B->>N: wss://codexa.in/api/ (Upgrade)
    N->>WS: Forward upgrade to backend:3000
    WS->>WS: Extract token from cookie or ?token= query
    WS->>WS: authenticateSocket(token) → jwt.verify → User.findById

    alt Auth success
        WS->>WS: socket.userId = user._id
        WS->>WS: addSocket(userId, socket)
        Note over WS: Connection established
    else Auth failure
        WS-->>B: close(1008, "Unauthorized")
    end

    loop Every 30 seconds
        WS->>B: ping
        B->>WS: pong
        Note over WS: If no pong → terminate stale connection
    end
```

## Server setup

**File**: `Socket/dualChat.js`

The WebSocket server is mounted on the same HTTP server as Express:

```javascript
const { WebSocketServer } = require("ws");

module.exports = (server) => {
    const wss = new WebSocketServer({ server });
    // ...
};
```

This means WebSocket and HTTP share port 3000. NGINX routes upgrade requests to the backend.

## Authentication

Two authentication methods:

1. **Cookie** (primary): extract `token` from the `Cookie` header
2. **Query parameter** (fallback): extract from `?token=<jwt>` in the URL

Both go through `authenticateSocket()` in `Socket/Auth/authenticateSocket.js`, which runs `jwt.verify` + `User.findById`.

## Online user management

**File**: `Socket/Services/OnlineUserManager.js`

Users are tracked in an in-memory `Map<userId, Set<WebSocket>>`. One user can have multiple connections (multiple tabs/devices).

| Function | Purpose |
|----------|---------|
| `addSocket(userId, ws)` | Register a new connection |
| `removeSocket(userId, ws)` | Unregister on disconnect |
| `getSocket(userId)` | Get all sockets for a user |
| `isOnline(userId)` | Check if user has active connections |
| `getOnlineUsers()` | Get the full map |

## Message handling

### Inbound messages (client → server)

All messages are JSON with a `does` field that determines the handler:

| `does` | Handler | Description |
|--------|---------|-------------|
| `message` | `messageHandler.js` | Send a chat message |
| `typing` | `typingHandler.js` | Toggle typing indicator |

### Message handler flow

```mermaid
graph TD
    A["Client sends {does: 'message', ...}"] --> B["Parse JSON"]
    B --> C{"Conversation exists?"}
    C -->|No| D["Create Conversation<br/>(private or group)"]
    C -->|Yes| E["Load Conversation"]
    D --> F["Save Message to DB"]
    E --> F
    F --> G["Update Conversation.lastMessage"]
    G --> H["broadcastService(members, payload)"]
    H --> I["For each member:<br/>getSocket(userId) → ws.send()"]
```

**Message fields:**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `clientMessageId` | string | ✅ | Client-generated UUID for dedup |
| `conversationId` | string | — | Existing conversation ID |
| `content` | string | ✅ | Message content |
| `messageType` | string | ✅ | `text`, `image`, `video`, `audio`, `file`, `code`, `system` |
| `members` | array | — | User IDs (for new conversations) |
| `type` | string | — | `private` or `group` |
| `replyTo` | string | — | Reply-to message ID |
| `localChatKey` | string | — | Client-side conversation key |
| `attachments` | array | — | Attachment IDs |

### Typing handler flow

Typing events are **broadcast-only** — they are not persisted:

```javascript
// typingHandler.js
broadcastService(members, {
    type: "typing",
    conversationId,
    senderId: socket.userId,
    isTyping,
    createdAt: new Date()
});
```

## Outbound events (server → client)

| `type` | Source | Fields |
|--------|--------|--------|
| `message` | Chat broadcast | `clientMessageId`, `localChatKey`, `conversation`, `message` |
| `typing` | Typing broadcast | `conversationId`, `senderId`, `isTyping`, `createdAt` |
| `error` | Error handler | `event`, `message` |
| `verification:generation:stage` | Contract worker | `generationId`, `issueId`, `status`, `stage`, `stages` |
| `verification:generation:completed` | Contract worker | `generationId`, `issueId`, `status`, `contractId` |
| `verification:generation:failed` | Contract worker | `generationId`, `issueId`, `status`, `error` |

## Broadcast service

**File**: `Socket/Services/BroadcastService.js`

Sends a message to all online members of a conversation:

```javascript
function broadcastService(memberIds, payload) {
    for (const memberId of memberIds) {
        const sockets = getSocket(memberId);
        if (sockets) {
            for (const ws of sockets) {
                ws.send(JSON.stringify(payload));
            }
        }
    }
}
```

## Team broadcast

**File**: `Socket/Services/teamBroadcast.js`

Broadcasts to all online members of a team. Used for verification progress events sent to team members.

## Heartbeat

The server pings every connected client every 30 seconds. If no pong response is received before the next ping cycle, the connection is terminated:

```javascript
const interval = setInterval(() => {
    allUsers.forEach((sockets, userId) => {
        sockets.forEach((ws) => {
            if (!ws.isAlive) {
                ws.terminate();
                return;
            }
            ws.isAlive = false;
            ws.ping();
        });
    });
}, 30000);
```

## Conversation types

| Type | Created by | Use |
|------|-----------|-----|
| `private` | First DM between two users | 1:1 chat |
| `group` | User creates group | Multi-user chat |
| `team_general` | Team creation | Auto-created team channel |
| `team_issue` | Issue creation | Issue-specific discussion |
| `saved_messages` | First save action | Personal bookmarks |
