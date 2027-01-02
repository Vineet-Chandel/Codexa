---
sidebar_position: 3
title: "Saved Messages"
description: "How to use Saved Messages as a personal bookmarking system."
---

# Saved Messages

CodeSarthi includes a special "Saved Messages" conversation that acts as a personal bookmarking system and scratchpad within DevConnect.

## What is it?

Saved Messages is a private conversation where you are the only member. It allows you to:
- Forward important messages from other chats so you don't lose them.
- Save links, code snippets, or notes directly into a chat interface.
- Store files and attachments for quick access.

## Accessing Saved Messages

Navigate to **DevConnect** → **Messages**. 
You will see **Saved Messages** pinned or available in your conversation list. 

```bash
# Get or create the saved messages conversation
GET /api/saved-messages
```

## How it works

Under the hood, Saved Messages is just a standard Conversation object, but with a specific `type` of `saved_messages` and only one participant (you).

```json
{
  "type": "saved_messages",
  "members": ["your-user-id"],
  "lastMessage": "..."
}
```

Because it uses the standard WebSocket messaging architecture, you can use all standard chat features within it, including formatting, code blocks, and attachments.

## Clearing Saved Messages

If your saved messages become cluttered, you can clear the entire history:

```bash
DELETE /api/saved-messages/clear
```

This permanently deletes all messages within the Saved Messages conversation.
