---
sidebar_position: 3
title: "Convert Note to Issue"
description: "How to convert your personal notes directly into team issues."
---

# Convert Note to Issue

CodeSarthi allows you to seamlessly bridge your personal Dev Diary with your team's workflow by converting personal notes directly into trackable issues.

## Why convert notes?

Often, ideas start as rough concepts in your personal notes. Converting them saves time and preserves the original context:
- Brainstorming technical architectures
- Drafting feature specs
- Capturing meeting notes that result in action items
- Jotting down bugs during exploration

## How to convert

1. Navigate to **Dev Diary** → **Notes**.
2. Open the note you want to convert.
3. Click the **Convert to Issue** button (usually in the note's action menu).
4. A dialog will appear asking for issue details:
   - **Target Team**: Select which team the issue belongs to.
   - **Target Project**: Select the project within the team.
   - **Issue Type**: e.g., Feature, Bug, Task.
   - **Priority**: e.g., Low, Medium, High.
   - **Deadline**: Optional target date.
   - **Allocated Time**: Estimated time in minutes.

The note's title becomes the issue title, and the note's content becomes the issue description.

## Under the hood

When you trigger the conversion, the frontend calls the standard issue creation endpoint, pre-filled with your note data:

```bash
POST /api/teams/:teamId/projects/:projectId/issues
Body: {
  "title": "<Note Title>",
  "description": "<Note Content>",
  "type": "task",
  ...
}
```

## What happens to the original note?

The original note remains in your Dev Diary. Converting it creates a *copy* of the content in the new issue. Future edits to the note will not affect the issue, and vice versa.
