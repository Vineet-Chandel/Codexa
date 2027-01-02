---
sidebar_position: 16
title: "WebSocket"
description: "API reference for WebSocket events and message formats."
---

# API Reference — WebSocket

CodeSarthi uses a native `ws` WebSocket connection for real-time chat, typing indicators, and background job progress.

## Connection

Connect to the WebSocket server using the `/api/` endpoint. NGINX will upgrade the connection.

```javascript
const ws = new WebSocket('wss://api.codexa.in/api/?token=YOUR_JWT_TOKEN');
```

Authentication is handled either via the `token` query parameter or an `httpOnly` cookie.

## Keep-Alive (Heartbeat)

The server sends a `ping` every 30 seconds. The client must respond with a `pong` (handled automatically by standard browser WebSocket APIs).

If no response is received, the server terminates the connection.

## Client-to-Server Events

Send messages to the server as JSON strings. Every payload must include a `does` field.

### Send a Message

`does: "message"`

```json
{
  "does": "message",
  "clientMessageId": "uuid-v4-string",
  "conversationId": "mongo-id",
  "content": "Hello world",
  "messageType": "text", 
  "members": ["user-id-1", "user-id-2"],
  "type": "private", 
  "replyTo": "optional-message-id",
  "localChatKey": "client-side-key",
  "attachments": ["attachment-id-1"]
}
```

- `messageType` options: `text`, `image`, `video`, `audio`, `file`, `code`, `system`
- If `conversationId` is missing (new chat), `members` and `type` are required.

### Typing Indicator

`does: "typing"`

```json
{
  "does": "typing",
  "conversationId": "mongo-id",
  "isTyping": true,
  "members": ["user-id-1", "user-id-2"],
  "conversationType": "private"
}
```

## Server-to-Client Events

The server pushes JSON messages to the client. Switch on the `type` field.

### Receive a Message

`type: "message"`

Broadcast to all online members of the conversation when a message is sent.

```json
{
  "type": "message",
  "clientMessageId": "uuid-v4-string",
  "localChatKey": "client-side-key",
  "conversation": { ... },
  "message": {
    "_id": "mongo-message-id",
    "senderId": "...",
    "content": "Hello world",
    "createdAt": "..."
  }
}
```

### Receive Typing Indicator

`type: "typing"`

Broadcast when another user in the conversation starts or stops typing.

```json
{
  "type": "typing",
  "conversationId": "...",
  "senderId": "...",
  "isTyping": true,
  "createdAt": "2026-01-01T..."
}
```

### Contract Generation Progress

`type: "verification:generation:stage"`

Broadcast to team members when an issue's verification contract generation advances to the next stage.

```json
{
  "type": "verification:generation:stage",
  "generationId": "...",
  "issueId": "...",
  "status": "generating",
  "stage": "repository_analysis",
  "stages": ["issue_analysis", "repository_analysis", "subtask_generation", "effort_estimation", "contract_assembly"]
}
```

### Contract Generation Complete

`type: "verification:generation:completed"`

```json
{
  "type": "verification:generation:completed",
  "generationId": "...",
  "issueId": "...",
  "contractId": "..."
}
```

### Contract Generation Failed

`type: "verification:generation:failed"`

```json
{
  "type": "verification:generation:failed",
  "generationId": "...",
  "issueId": "...",
  "error": "Failed to analyze repository structure"
}
```

### Error Event

`type: "error"`

Broadcast if the server encounters an error processing a client request.

```json
{
  "type": "error",
  "event": "message",
  "message": "Invalid conversation ID"
}
```
