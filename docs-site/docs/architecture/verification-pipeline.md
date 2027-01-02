---
sidebar_position: 2
title: "Verification Pipeline"
description: "How the 3-agent adversarial verification system (Pramana) works."
---

# Verification Pipeline — Pramana

The Pramana pipeline is the heart of CodeSarthi's project management system. When a developer claims they have completed an issue, the system runs a three-agent adversarial verification process to validate the claim against actual code evidence.

## Why three agents?

A single AI pass can be fooled by incomplete diffs, misleading commit messages, or deleted tests. Pramana uses an adversarial approach:

- **Claimant** (advocate) — builds the strongest case that the work is done
- **Skeptic** (adversary) — independently finds evidence that the work is NOT done
- **Judge** (arbiter) — resolves disagreements using raw evidence and both analyses

This structure makes it hard for a developer to game the system — the Skeptic actively looks for shortcuts, missing tests, and scope creep.

## Pipeline overview

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant API as Backend API
    participant Queue as BullMQ Queue
    participant Worker as Evidence Worker
    participant Pkg as Evidence Package Service
    participant GH as GitHub API
    participant Engine as Verification Engine
    participant C as Claimant (Gemini)
    participant S as Skeptic (Gemini)
    participant J as Judge (Gemini)
    participant Policy as Verification Policy
    participant DB as MongoDB

    Dev->>API: POST /issues/:id/evidence
    API->>DB: Create EvidenceSubmission (SUBMITTED)
    API->>Queue: Enqueue evidence-collection job
    API-->>Dev: 202 Accepted

    Queue->>Worker: Dequeue job
    Worker->>DB: Status → COLLECTING_EVIDENCE
    Worker->>Pkg: collectEvidencePackage()
    Pkg->>GH: Fetch commits, diffs, PR reviews, CI
    Pkg-->>Worker: evidencePackage + inputHash

    Worker->>DB: Save immutable snapshot
    Worker->>DB: Status → ANALYZING
    Worker->>Engine: verifyEvidence(evidencePackage)

    Note over Engine: Step 1: Deterministic fact extraction
    Note over Engine: Step 2: Large diff handling (>80k chars)
    Note over Engine: Step 3: Build agent payloads

    par Step 4: Parallel execution
        Engine->>C: Build case FOR verification
        C-->>Engine: contract_items with satisfied/evidence_refs
    and
        Engine->>S: Find evidence AGAINST verification
        S-->>Engine: contract_items with disputed/severity
    end

    Engine->>J: Step 5: Arbitrate with raw evidence + both analyses
    J-->>Engine: verdict + confidence + judge_decisions

    Engine->>Policy: Step 6: aggregateVerdict + calculateScore
    Engine-->>Worker: Full verification result

    Worker->>DB: Save VerificationResult (immutable)
    Worker->>DB: Update EvidenceSubmission verdict
    Worker->>DB: Update Issue.verificationStatus
    Worker->>DB: Log IssueActivity
    Worker->>DB: Dispatch VERIFICATION_COMPLETED notification
```

## Step-by-step breakdown

### Step 1: Deterministic fact extraction

Before any AI agent runs, the engine extracts hard facts that cannot be hallucinated:

| Fact | How it's computed | Why it matters |
|------|-------------------|----------------|
| Actual commit count | Count artifacts in evidence package | Catch "I made 10 commits" claims with only 2 |
| File change statistics | Count additions, deletions per file | Detect massive deletions or trivial changes |
| Test file detection | Regex match on file paths (`*.test.*`, `*.spec.*`) | Flag deleted or missing tests |
| Assertion count changes | Parse test files for assertion patterns | Catch weakened tests |
| Out-of-scope files | Compare changed files against contract scope | Detect scope creep or unrelated changes |
| Deadline compliance | Compare submission date against issue deadline | Objective lateness detection |

These facts are injected into every agent prompt. The agent cannot contradict them.

### Step 2: Large diff handling

If the total diff exceeds 80,000 characters, the engine chunks it into manageable pieces and generates summaries. This prevents token limit issues while preserving critical details.

### Step 3: Build agent payloads

The engine constructs structured prompts for each agent containing:

- The verification contract (checkpoints to evaluate)
- The evidence package (commits, diffs, PR data)
- The deterministic facts from Step 1
- Agent-specific instructions (advocate vs. adversary)

### Step 4: Parallel agent execution

Both agents run in parallel against Gemini 3.6 Flash:

| Agent | Role | Output schema |
|-------|------|---------------|
| **Claimant** | Advocate — build the strongest possible case that each checkpoint is satisfied | `{ agent: "claimant", contract_items: [{ satisfied, evidence_refs, explanation, confidence }] }` |
| **Skeptic** | Adversary — independently find evidence that requirements are NOT met | `{ agent: "skeptic", contract_items: [{ disputed, evidence_refs, explanation, severity, confidence }] }` |

### Step 5: Judge arbitration

The Judge receives:

1. The raw evidence (not just summaries)
2. The Claimant's full analysis
3. The Skeptic's full analysis
4. The deterministic facts

It resolves disagreements and produces a per-checkpoint decision:

```json
{
  "agent": "judge",
  "verdict": "PARTIALLY_VERIFIED",
  "confidence": 72,
  "contract_items": [
    {
      "checkpoint_id": "cp-1",
      "judge_decision": "VERIFIED",
      "reasoning": "Claimant's evidence is stronger..."
    }
  ]
}
```

### Step 6: Deterministic policy aggregation

The `verificationPolicy.js` module applies deterministic rules — no AI involved in this step.

**Priority weighting:**

| Checkpoint priority | Weight multiplier |
|--------------------|-------------------|
| CRITICAL / Required | 5× |
| HIGH | 3× |
| NORMAL | 1× |
| OPTIONAL / Suggested | 0.5× |

**Verdict rules (applied in order):**

1. Any CRITICAL checkpoint fails → `NOT_VERIFIED` or `PARTIALLY_VERIFIED`
2. Any CRITICAL checkpoint needs review → `NEEDS_HUMAN_REVIEW`
3. All checkpoints verified → `VERIFIED`
4. Any checkpoint needs review → `NEEDS_HUMAN_REVIEW`
5. Fallback → `PARTIALLY_VERIFIED`

## Verdict statuses

| Status | Meaning |
|--------|---------|
| `VERIFIED` | All checkpoints pass. Issue can be closed. |
| `PARTIALLY_VERIFIED` | Some checkpoints pass. Developer needs to address gaps. |
| `NOT_VERIFIED` | Critical failures detected. Evidence does not support completion. |
| `NEEDS_HUMAN_REVIEW` | Ambiguous evidence. A human must make the final call. |
| `UNVERIFIABLE` | Evidence is insufficient to make any determination. |
| `FAILED` | Pipeline error (timeout, API failure). Can be retried. |

## Evidence package contents

The evidence package is assembled by `evidencePackageService.js` from GitHub data:

| Data | Source | Use |
|------|--------|-----|
| Commits | GitHub Commits API | Change attribution, timeline |
| Diffs | GitHub Compare API | Code change analysis |
| PR reviews | GitHub PR Review API | Peer review signals |
| CI status | GitHub Actions API | Test pass/fail status |
| Contract checkpoints | MongoDB VerificationContract | Requirements to verify against |

## Immutability

Every verification run produces an immutable `VerificationResult` document. These are never updated — only new results are created. This provides a complete audit trail of every verification attempt.

The `inputHash` field enables idempotency: if the same evidence is submitted again, the system can return the cached result (currently disabled to force fresh runs).

## Observability

Each result includes:

- `pipelineDurationMs` — total pipeline execution time
- `agentObservability` — per-agent timing, token usage, model versions
- `modelVersions` — exact model identifiers used
- `promptVersions` — prompt template versions

## What's next

- [Submit Evidence](../team-os/submit-evidence.md) — how to submit evidence as a developer
- [Verification Contracts](../team-os/verification-contracts.md) — how contracts define what gets verified
- [Background Jobs](./background-jobs.md) — how BullMQ processes verification jobs
