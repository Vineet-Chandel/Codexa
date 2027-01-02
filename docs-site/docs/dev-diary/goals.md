---
sidebar_position: 1
title: "Goals"
description: "How to track personal goals and objectives."
---

# Goals

The Goals feature in Dev Diary allows you to set, track, and manage long-term professional objectives.

## Creating a Goal

1. Navigate to **Dev Diary** → **Goals**.
2. Click **New Goal**.
3. Fill in the details:
   - **Title**: A short, descriptive name (e.g., "Learn Rust").
   - **Description**: Detailed context and criteria for success.
   - **Target Date**: When you aim to achieve this goal.

## Goal Structure

Goals in CodeSarthi are designed to be simple and flexible. 

**Model reference (`models/Goal.js`):**
- `user`: The owner of the goal.
- `title`: String.
- `description`: String.
- `targetDate`: Date.
- `status`: String (e.g., `active`, `completed`, `abandoned`).

## Managing Goals

You can update the status of your goals as you make progress. 

- **Edit**: Update the title, description, or target date.
- **Mark Complete**: Celebrate your achievements by moving goals to the completed state.
- **Delete**: Remove goals that are no longer relevant.

Your goals are completely private and only visible to you, even if you are part of a team.
