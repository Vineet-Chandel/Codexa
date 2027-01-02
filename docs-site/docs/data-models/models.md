---
sidebar_position: 1
title: "Data Models"
description: "Core Mongoose schemas powering the CodeSarthi backend."
---

# Data Models

CodeSarthi uses MongoDB with Mongoose. This page outlines the core domain entities and their relationships.

## Core Entities

### User (`models/user.js`)
The central entity for authentication and profile data.
- **Fields**: `firstName`, `lastName`, `username`, `gmail`, `password`, `photoUrl`, `skills`, `about`, `isVerified`, `tier`, `isAdmin`.

### Team (`models/Team.js`)
Represents an organization or group of developers.
- **Fields**: `name`, `description`, `ownerId` (ref `User`), `avatar`, `memberCount`, `isPublic`.

### TeamMember (`models/TeamMember.js`)
Maps users to teams with specific roles.
- **Fields**: `teamId` (ref `Team`), `userId` (ref `User`), `role` (`leader`, `admin`, `member`), `status` (`active`, `removed`), `joinedAt`.

### Project (`models/Project.js`)
A collection of work items within a Team.
- **Fields**: `teamId` (ref `Team`), `name`, `description`, `status` (`active`, `completed`, `archived`), `isPublic`.

### Issue (`models/issue.js`)
A specific work item inside a Project.
- **Fields**: `projectId` (ref `Project`), `title`, `description`, `type`, `priority`, `status`, `assignedTo` (ref `User`), `allocatedTime`, `deadline`, `verificationStatus`.

## Verification Models

### VerificationContract (`models/verificationContract.js`)
The AI-generated criteria for completing an issue.
- **Fields**: `issueId` (ref `Issue`), `requirements`, `checkpoints` (array of conditions with priorities), `subtasks`, `totalEstimatedMinutes`, `status`, `version`.

### EvidenceSubmission (`models/evidenceSubmission.js`)
A record of code submitted for verification.
- **Fields**: `issueId` (ref `Issue`), `submitterId` (ref `User`), `contractId` (ref `VerificationContract`), `status`, `githubDataSnapshot` (immutable reference to commits/PRs).

### VerificationResult (`models/verificationResult.js`)
The immutable output of the 3-agent Pramana pipeline.
- **Fields**: `submissionId` (ref `EvidenceSubmission`), `verdict` (`VERIFIED`, `NOT_VERIFIED`, etc.), `confidence`, `checkpointVerdicts`, `pipelineDurationMs`.

## Social and Chat Models

### Connection (`models/connection.js`)
Friend/Connection requests between users.
- **Fields**: `sender` (ref `User`), `receiver` (ref `User`), `status` (`pending`, `accepted`, `rejected`).

### Conversation (`models/conversation.js`)
A chat container.
- **Fields**: `members` (array of ref `User`), `type` (`private`, `group`, `team_general`, `team_issue`), `lastMessage`.

### Message (`models/message.js`)
An individual chat message.
- **Fields**: `conversationId` (ref `Conversation`), `senderId` (ref `User`), `content`, `messageType`, `replyTo`.
