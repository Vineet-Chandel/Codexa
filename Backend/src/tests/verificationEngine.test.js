const OpenAI = require('openai');
const crypto = require('crypto');
const {
    verifyEvidence,
    extractDeterministicFacts,
    validateClaimantOutput,
    validateSkepticOutput,
    validateJudgeOutput
} = require('../services/verificationEngine');

jest.mock('openai', () => {
    const mockCreate = jest.fn();
    return jest.fn().mockImplementation(() => ({
        chat: {
            completions: {
                create: mockCreate
            }
        }
    }));
});

describe('Verification Engine Test Suite', () => {
    let mockCreate;

    beforeEach(() => {
        jest.clearAllMocks();
        require('../services/ai/aiRouter').resetAIRouterForTests();
        const aiClientInstance = new OpenAI();
        mockCreate = aiClientInstance.chat.completions.create;
    });

    describe('1. Deterministic Facts Extraction', () => {
        it('should correctly flag commit count mismatches', () => {
            const evidence = {
                commits: [{ sha: '123' }, { sha: '456' }],
                humanContext: { claimedCommitCount: 5 }
            };
            const facts = extractDeterministicFacts(evidence);
            expect(facts.actual_commit_count).toBe(2);
            expect(facts.developer_claimed_commit_count).toBe(5);
            expect(facts.commit_count_match).toBe(false);
        });

        it('should detect deleted tests', () => {
            const evidence = {
                commits: [
                    {
                        sha: '123',
                        message: 'remove old test',
                        files: [{ filename: 'src/test/auth.test.js', isTest: true, status: 'removed' }]
                    }
                ]
            };
            const facts = extractDeterministicFacts(evidence);
            expect(facts.deleted_test_files).toHaveLength(1);
            expect(facts.deleted_test_files[0].filename).toBe('src/test/auth.test.js');
        });

        it('should flag out-of-scope files', () => {
            const evidence = {
                summaryStats: { changedFiles: ['src/ui/Button.js', 'src/db/migrate.js'] },
                contract: {
                    checkpoints: [{ description: 'Update the src/ui/Button.js component' }]
                }
            };
            const facts = extractDeterministicFacts(evidence);
            expect(facts.out_of_scope_files).toContain('src/db/migrate.js');
            expect(facts.out_of_scope_files).not.toContain('src/ui/Button.js');
        });
    });

    describe('2. Agent Schema Validation', () => {
        it('validates claimant schema correctly', () => {
            const validClaimant = {
                agent: "claimant",
                contract_items: [{
                    contract_item_id: "cp1",
                    requirement: "req",
                    satisfied: true,
                    evidence_refs: [],
                    explanation: "exp",
                    confidence: 0.9
                }],
                overall_assessment: { status: "all_satisfied", confidence: 0.9, summary: "sum" }
            };
            expect(validateClaimantOutput(validClaimant)).toBe(true);

            const invalidClaimant = { ...validClaimant, agent: "wrong" };
            expect(validateClaimantOutput(invalidClaimant)).toBe(false);
        });

        it('validates skeptic schema correctly', () => {
            const validSkeptic = {
                agent: "skeptic",
                contract_items: [{
                    contract_item_id: "cp1",
                    requirement: "req",
                    disputed: true,
                    evidence_refs: [],
                    explanation: "exp",
                    severity: "high",
                    confidence: 0.8
                }],
                overall_assessment: { status: "major_disputes", confidence: 0.8, summary: "sum" }
            };
            expect(validateSkepticOutput(validSkeptic)).toBe(true);
        });

        it('validates judge schema correctly', () => {
            const validJudge = {
                agent: "judge",
                verdict: "Needs Human Review",
                confidence: 0.5,
                confidence_reason: "reason",
                contract_items: [{
                    contract_item_id: "cp1",
                    requirement: "req",
                    claimant: { satisfied: true, summary: "sum", evidence_refs: [] },
                    skeptic: { disputed: true, summary: "sum", evidence_refs: [] },
                    judge_decision: "Uncertain",
                    reasoning: "reason",
                    resolved_by_evidence: false,
                    final_evidence_refs: []
                }],
                blocking_issues: [],
                human_review_required: true,
                summary: "summary"
            };
            expect(validateJudgeOutput(validJudge)).toBe(true);
        });
    });

    describe('3. Orchestration & Isolation', () => {
        jest.setTimeout(20000);
        const dummyEvidence = {
            issue: { title: 'Test Issue', type: 'bug' },
            contract: { checkpoints: [{ id: 'cp1', description: 'Fix bug' }] },
            commits: [{ sha: '123', files: [{ filename: 'test.js', status: 'modified' }] }],
            summaryStats: { totalFilesChanged: 1, changedFiles: ['test.js'] }
        };

        it('executes Claimant and Skeptic with strict isolation and awaits them before Judge', async () => {
            // Setup mock responses
            const claimantResp = { agent: "claimant", contract_items: [], overall_assessment: { status: "all_satisfied", confidence: 0.9, summary: "ok" } };
            const skepticResp = { agent: "skeptic", contract_items: [], overall_assessment: { status: "no_disputes", confidence: 0.9, summary: "ok" } };
            const judgeResp = { agent: "judge", verdict: "Verified", confidence: 0.9, confidence_reason: "ok", contract_items: [], summary: "ok", blocking_issues: [], human_review_required: false };

            // Mock implementation to record call order and resolve with delays to ensure Promise.allSettled concurrency works
            let calls = [];
            mockCreate.mockImplementation(async (args) => {
                const systemPrompt = args.messages[0].content;
                if (systemPrompt.includes('CLAIMANT')) {
                    calls.push('claimant');
                    return { choices: [{ message: { content: JSON.stringify(claimantResp) } }] };
                } else if (systemPrompt.includes('SKEPTIC')) {
                    calls.push('skeptic');
                    return { choices: [{ message: { content: JSON.stringify(skepticResp) } }] };
                } else if (systemPrompt.includes('JUDGE')) {
                    calls.push('judge');
                    return { choices: [{ message: { content: JSON.stringify(judgeResp) } }] };
                }
                return { choices: [{ message: { content: "{}" } }] };
            });

            await verifyEvidence(dummyEvidence);

            // Assert Judge was called last
            expect(calls).toContain('claimant');
            expect(calls).toContain('skeptic');
            expect(calls[2]).toBe('judge'); // Judge must be the 3rd call

            // Inspect payloads for isolation
            const claimantCallArgs = mockCreate.mock.calls.find(call => call[0].messages[0].content.includes('CLAIMANT'))[0];
            const skepticCallArgs = mockCreate.mock.calls.find(call => call[0].messages[0].content.includes('SKEPTIC'))[0];
            const judgeCallArgs = mockCreate.mock.calls.find(call => call[0].messages[0].content.includes('JUDGE'))[0];

            const claimantPrompt = claimantCallArgs.messages[1].content;
            const skepticPrompt = skepticCallArgs.messages[1].content;
            const judgePrompt = judgeCallArgs.messages[1].content;

            // Claimant prompt must not contain any skeptic trace
            expect(claimantPrompt).not.toMatch(/skeptic/i);
            
            // Skeptic prompt must not contain any claimant trace
            expect(skepticPrompt).not.toMatch(/claimant/i);

            // Judge prompt must contain both
            expect(judgePrompt).toMatch(/claimant/i);
            expect(judgePrompt).toMatch(/skeptic/i);
        });

        it('isolates expanded GitHub evidence (PR comments/reviews) strictly to the Skeptic agent', async () => {
            const dummyExpandedEvidence = {
                ...dummyEvidence,
                expanded_github_context: {
                    pr_reviews: [{ state: 'CHANGES_REQUESTED', body: 'Missing tests', user: 'reviewer1' }],
                    pr_comments: [{ body: 'Fragile implementation', user: 'reviewer1' }],
                    failed_ci_jobs: [{ name: 'test', conclusion: 'failure' }]
                }
            };

            const claimantResp = { agent: "claimant", contract_items: [], overall_assessment: { status: "all_satisfied", confidence: 0.9, summary: "ok" } };
            const skepticResp = { agent: "skeptic", contract_items: [], overall_assessment: { status: "no_disputes", confidence: 0.9, summary: "ok" } };
            const judgeResp = { agent: "judge", verdict: "Verified", confidence: 0.9, confidence_reason: "ok", contract_items: [], summary: "ok", blocking_issues: [], human_review_required: false };

            mockCreate.mockImplementation(async (args) => {
                const systemPrompt = args.messages[0].content;
                if (systemPrompt.includes('CLAIMANT')) return { choices: [{ message: { content: JSON.stringify(claimantResp) } }] };
                if (systemPrompt.includes('SKEPTIC')) return { choices: [{ message: { content: JSON.stringify(skepticResp) } }] };
                if (systemPrompt.includes('JUDGE')) return { choices: [{ message: { content: JSON.stringify(judgeResp) } }] };
                return { choices: [{ message: { content: "{}" } }] };
            });

            await verifyEvidence(dummyExpandedEvidence);

            const claimantCallArgs = mockCreate.mock.calls.find(call => call[0].messages[0].content.includes('CLAIMANT'))[0];
            const skepticCallArgs = mockCreate.mock.calls.find(call => call[0].messages[0].content.includes('SKEPTIC'))[0];

            const claimantPromptPayload = claimantCallArgs.messages[1].content;
            const skepticPromptPayload = skepticCallArgs.messages[1].content;

            expect(claimantPromptPayload).not.toMatch(/pr_reviews/);
            expect(claimantPromptPayload).not.toMatch(/pr_comments/);
            
            expect(skepticPromptPayload).toMatch(/pr_reviews/);
            expect(skepticPromptPayload).toMatch(/pr_comments/);
        });
    });

    describe('4. Failure Modes', () => {
        jest.setTimeout(20000);
        const dummyEvidence = {
            issue: { title: 'Test', type: 'bug' },
            contract: { checkpoints: [{ id: 'cp1', description: 'desc' }] },
            commits: [{ sha: '123', files: [{ filename: 'test.js', status: 'modified' }] }],
            summaryStats: { totalFilesChanged: 1, changedFiles: ['test.js'] }
        };

        it('produces NEEDS_HUMAN_REVIEW if both Claimant and Skeptic fail', async () => {
            // Mock both failing
            const error = new Error('Network error');
            error.status = 503;
            mockCreate.mockRejectedValue(error);

            const result = await verifyEvidence(dummyEvidence);

            expect(result.status).toBe('NEEDS_HUMAN_REVIEW');
            expect(result.verdict).toBe('Needs Human Review');
            expect(result.summary).toMatch(/both Claimant and Skeptic agents failed/i);
            
            // Judge should NOT be called
            expect(mockCreate).toHaveBeenCalledTimes(4); // 2 agents * 2 retries = 4 calls
        });

        it('produces NEEDS_HUMAN_REVIEW if Judge fails', async () => {
            const claimantResp = { agent: "claimant", contract_items: [], overall_assessment: { status: "all_satisfied", confidence: 0.9, summary: "ok" } };
            const skepticResp = { agent: "skeptic", contract_items: [], overall_assessment: { status: "no_disputes", confidence: 0.9, summary: "ok" } };

            mockCreate.mockImplementation(async (args) => {
                const systemPrompt = args.messages[0].content;
                if (systemPrompt.includes('CLAIMANT')) return { choices: [{ message: { content: JSON.stringify(claimantResp) } }] };
                if (systemPrompt.includes('SKEPTIC')) return { choices: [{ message: { content: JSON.stringify(skepticResp) } }] };
                if (systemPrompt.includes('JUDGE')) throw new Error('Judge failed');
                return { choices: [{ message: { content: "{}" } }] };
            });

            const result = await verifyEvidence(dummyEvidence);

            expect(result.status).toBe('NEEDS_HUMAN_REVIEW');
            expect(result.verdict).toBe('Needs Human Review');
            expect(result.summary).toMatch(/Judge agent failed or produced invalid output/i);
        });
        
        it('produces NEEDS_HUMAN_REVIEW if Judge returns invalid schema', async () => {
            const claimantResp = { agent: "claimant", contract_items: [], overall_assessment: { status: "all_satisfied", confidence: 0.9, summary: "ok" } };
            const skepticResp = { agent: "skeptic", contract_items: [], overall_assessment: { status: "no_disputes", confidence: 0.9, summary: "ok" } };

            mockCreate.mockImplementation(async (args) => {
                const systemPrompt = args.messages[0].content;
                if (systemPrompt.includes('CLAIMANT')) return { choices: [{ message: { content: JSON.stringify(claimantResp) } }] };
                if (systemPrompt.includes('SKEPTIC')) return { choices: [{ message: { content: JSON.stringify(skepticResp) } }] };
                if (systemPrompt.includes('JUDGE')) return { choices: [{ message: { content: '{"invalid": "json format", "agent": "judge"}' } }] };
                return { choices: [{ message: { content: "{}" } }] };
            });

            const result = await verifyEvidence(dummyEvidence);

            expect(result.status).toBe('NEEDS_HUMAN_REVIEW');
            expect(result.verdict).toBe('Needs Human Review');
            expect(result.summary).toMatch(/Judge agent failed or produced invalid output/i);
        });
    });
});
