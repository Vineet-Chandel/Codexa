---
sidebar_position: 3
title: "Background Jobs"
description: "How BullMQ workers and the transactional outbox pattern process async tasks."
---

# Background Jobs

CodeSarthi uses two async processing systems: **BullMQ job queues** for heavy AI workloads and a **transactional outbox** for event-driven side effects.

## Why two systems?

| System | Use case | Guarantee |
|--------|----------|-----------|
| **BullMQ** | CPU/IO-intensive jobs (AI verification, contract generation) | At-least-once delivery, retry, concurrency control |
| **Outbox** | Lightweight side effects (email, sync triggers) | At-least-once delivery, atomic with database writes |

The outbox pattern exists because writing to the database and sending an email are two separate operations. By writing events to an `EventOutbox` collection inside the same MongoDB transaction as the business data, the system guarantees that side effects are never lost — even if the server crashes mid-request.

## BullMQ queues

### Evidence collection queue

**Queue name**: `evidence-collection`
**Worker**: `workers/evidenceCollectorWorker.js`
**Trigger**: `POST /api/teams/:teamId/issues/:issueId/evidence`

```mermaid
graph LR
    A["POST /evidence"] --> B["Create EvidenceSubmission<br/>(SUBMITTED)"]
    B --> C["Enqueue job"]
    C --> D["evidenceCollectorWorker"]
    D --> E["Collect evidence<br/>from GitHub"]
    E --> F["Run 3-agent<br/>verification"]
    F --> G["Save VerificationResult"]
    G --> H["Update Issue status"]
    H --> I["Send notification"]
```

**Job lifecycle:**

1. API creates `EvidenceSubmission` with status `SUBMITTED`
2. Job is enqueued with `{ submissionId, issueId }`
3. Worker picks up the job:
   - Status → `COLLECTING_EVIDENCE`
   - Calls `evidencePackageService.collectEvidencePackage()` to fetch GitHub data
   - Saves an immutable evidence snapshot
   - Status → `ANALYZING`
   - Calls `verificationEngine.verifyEvidence()` — runs the 3-agent pipeline
   - Saves `VerificationResult` (immutable)
   - Updates `EvidenceSubmission` with verdict summary
   - Updates `Issue.verificationStatus`
   - Logs `IssueActivity`
   - Dispatches notification

### Contract generation queue

**Queue name**: `verification-contract-generation`
**Worker**: `workers/verificationContractWorker.js`
**Concurrency**: 1 (sequential processing)
**Trigger**: `POST /api/teams/:teamId/issues/:issueId/verification-contract`

**Stages** (with WebSocket progress events):

| Stage | Name | What it does |
|-------|------|-------------|
| 1 | `issue_analysis` | Analyze issue title, description, type |
| 2 | `repository_analysis` | Analyze linked repo structure |
| 3 | `subtask_generation` | Break issue into subtasks |
| 4 | `effort_estimation` | Estimate time per subtask |
| 5 | `contract_assembly` | Assemble final contract with checkpoints |

Each stage emits a WebSocket event:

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

On completion:

```json
{
  "type": "verification:generation:completed",
  "generationId": "...",
  "issueId": "...",
  "contractId": "..."
}
```

## Transactional outbox

**File**: `workers/outboxProcessor.js`
**Polling interval**: 5 seconds
**Batch size**: 50 events per poll
**Delivery**: At-least-once

### How it works

```mermaid
sequenceDiagram
    participant App as Application Code
    participant DB as MongoDB
    participant OP as Outbox Processor
    participant Ext as External Service

    App->>DB: Write business data
    App->>DB: Insert EventOutbox {type, payload, status: "pending"}
    Note over App,DB: Same database operation — atomic

    loop Every 5 seconds
        OP->>DB: Find pending events (limit 50)
        OP->>Ext: Process event (email, sync, etc.)
        OP->>DB: Update event status → "processed" or "failed"
    end
```

### Event types

| Type | Payload | Action |
|------|---------|--------|
| `SUCCESSION_NOTIFICATION` | `{ userId, teamName, role, trigger }` | Send email to new leader/admin via Resend |
| `ADMIN_FALLBACK_NOTIFICATION` | `{ ownerId, teamName }` | Send email to team owner about admin departure |
| `GITHUB_REPO_SYNC` | `{ projectId, repositoryId }` | Call `githubSyncWorker.syncRepositoryData()` |
| `VERIFICATION_CONTRACT_GENERATE` | `{ issueId }` | Call `contractGenerationService.generateContractForIssue()` |

### Event states

| Status | Meaning |
|--------|---------|
| `pending` | Awaiting processing |
| `processed` | Successfully handled |
| `failed` | Error occurred (stored in `event.error`) |

### Starting the processor

The outbox processor starts automatically when the backend boots:

```javascript
// In index.js
const { startOutboxProcessor } = require('./workers/outboxProcessor');
startOutboxProcessor(5000); // 5-second interval
```

## Redis connection architecture

BullMQ and the cache layer use separate Redis clients:

| Client | Library | Config file | Purpose |
|--------|---------|------------|---------|
| Cache | `redis` (node-redis) | `configs/redis.js` | OTP storage, session caching |
| Queue | `ioredis` | `configs/queue.js` | BullMQ job queue backend |

Both connect to the same Redis instance using `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`.
