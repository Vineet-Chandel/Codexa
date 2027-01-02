---
sidebar_position: 12
title: "Shastra Bot"
description: "API reference for the Shastra AI chatbot."
---

# API Reference — Shastra Bot

Endpoints for managing conversations and messages with the Shastra AI assistant.

## Conversations

### GET `/api/conversations`

List all Shastra bot conversations for the current user.

**Auth**: `userAuth`

---

### POST `/api/conversations`

Create a new conversation.

**Auth**: `userAuth`

**Request body:**

```json
{
  "title": "Help with React"
}
```

---

### GET `/api/conversations/:id`

Get a specific conversation and all its messages.

**Auth**: `userAuth`

---

### PATCH `/api/conversations/:id`

Update a conversation's title.

**Auth**: `userAuth`

---

### DELETE `/api/conversations/:id`

Delete a conversation.

**Auth**: `userAuth`

---

### POST `/api/conversations/:id/share`

Generate a public share link for a conversation.

**Auth**: `userAuth`

**Response (200):**

```json
{ "shareId": "abc123xyz" }
```

---

### GET `/api/share/:shareId`

View a shared conversation.

**Auth**: None (Public)

## Messages

### POST `/api/conversations/:id/messages`

Send a message to the bot. Triggers a response from Gemini, augmented with CodeSarthi platform knowledge.

**Auth**: `userAuth`

**Request body:**

```json
{
  "content": "How do I create a team?"
}
```

---

### PATCH `/api/messages/:id`

Edit a message you sent. Triggers a new AI response for the updated content.

**Auth**: `userAuth`

---

### PATCH `/api/messages/:id/reaction`

Add a reaction to an AI message.

**Auth**: `userAuth`

**Request body:**

```json
{
  "reaction": "👍"
}
```

---

### POST `/api/messages/:id/regenerate`

Regenerate the AI's response to a message.

**Auth**: `userAuth`

## Text-to-Speech

### POST `/api/shastra/tts`

Convert an AI response to audio using ElevenLabs.

**Auth**: `userAuth`

**Request body:**

```json
{
  "text": "To create a team, click the plus icon...",
  "language": "english" // "english", "hindi", or "hinglish"
}
```

Returns an audio stream.
