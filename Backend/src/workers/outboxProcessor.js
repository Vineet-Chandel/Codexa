const mongoose = require('mongoose');
const EventOutbox = require('../models/eventOutbox');
const User = require('../models/user');
const { Resend } = require('resend');

const resend = new Resend(String(process.env.RESEND_API_KEY));

/**
 * Processes pending events in the EventOutbox collection.
 * This ensures atomic database updates aren't blocked by slow email dispatch,
 * while guaranteeing at-least-once delivery for notifications.
 */
async function processOutbox() {
    try {
        const pendingEvents = await EventOutbox.find({ status: 'pending' }).limit(50);

        for (const event of pendingEvents) {
            try {
                let toEmail, subject, html;

                if (event.type === 'SUCCESSION_NOTIFICATION') {
                    const { userId, teamName, role, trigger } = event.payload;
                    const user = await User.findById(userId);
                    if (!user) {
                        event.status = 'failed';
                        event.error = 'User not found';
                        await event.save();
                        continue;
                    }
                    toEmail = user.gmail;
                    subject = `You are now the ${role} of ${teamName}`;
                    html = `
                        <p>Hi ${user.firstName},</p>
                        <p>Due to the departure of the previous owner, you have been automatically promoted to <strong>${role}</strong> of the team <strong>${teamName}</strong>.</p>
                        <p>Thank you for your continued contributions!</p>
                    `;
                } else if (event.type === 'ADMIN_FALLBACK_NOTIFICATION') {
                    const { ownerId, teamName } = event.payload;
                    const owner = await User.findById(ownerId);
                    if (!owner) {
                        event.status = 'failed';
                        event.error = 'Owner not found';
                        await event.save();
                        continue;
                    }
                    toEmail = owner.gmail;
                    subject = `Admin departure in ${teamName}`;
                    html = `
                        <p>Hi ${owner.firstName},</p>
                        <p>An admin has left the team <strong>${teamName}</strong>. Any incomplete tasks assigned to them have been temporarily reassigned to you to prevent orphaned issues.</p>
                        <p>Please review your team's active issues and reassign them as needed.</p>
                    `;
                } else if (event.type === 'GITHUB_REPO_SYNC') {
                    const { projectId, repositoryId } = event.payload;
                    const { syncRepositoryData } = require('./githubSyncWorker');
                    await syncRepositoryData(projectId, repositoryId);
                    event.status = 'processed';
                    event.processedAt = new Date();
                    await event.save();
                    continue;
                } else if (event.type === 'POST_REPO_SYNC_PIPELINE') {
                    const { projectId, repositoryId } = event.payload;
                    const { projectTasksQueue } = require('./projectTasksWorker');
                    await projectTasksQueue.add('post-sync-pipeline', { projectId, repositoryId });
                    event.status = 'processed';
                    event.processedAt = new Date();
                    await event.save();
                    continue;
                } else if (event.type === 'VERIFICATION_CONTRACT_GENERATE') {
                    const { issueId } = event.payload;
                    const { generateContractForIssue } = require('../services/contractGenerationService');

                    try {
                        await generateContractForIssue(issueId);
                        event.status = 'processed';
                        event.processedAt = new Date();
                    } catch (err) {
                        event.status = 'failed';
                        event.error = err.message;
                    }
                    await event.save();
                    continue;
                } else if (event.type === 'GITHUB_WEBHOOK_EVENT') {
                    const { eventId, eventType } = event.payload || {};
                    const GithubEvent = require('../models/githubEvent');
                    const Project = require('../models/project');
                    const { invalidateInstallationTokenCache } = require('../services/githubService');

                    const githubEvent = eventId ? await GithubEvent.findById(eventId) : null;
                    const payload = githubEvent?.payload || {};

                    if (eventType === 'installation' && payload?.installation?.id) {
                        const installationId = Number(payload.installation.id);
                        const action = payload.action;

                        if (action === 'deleted') {
                            await User.updateMany(
                                { 'github.installationId': installationId },
                                {
                                    $set: {
                                        'github.connected': false,
                                        'github.status': 'revoked',
                                        'github.installationId': null,
                                        'github.repoSelection': null,
                                        'github.lastSyncedAt': new Date()
                                    },
                                    $unset: {
                                        'github.accessTokenEncrypted': 1,
                                        'github.refreshTokenEncrypted': 1,
                                        'github.tokenExpiresAt': 1
                                    }
                                }
                            );
                            await Project.updateMany(
                                { githubInstallationId: installationId },
                                { $set: { githubInstallationId: null } }
                            );
                            await invalidateInstallationTokenCache(installationId);
                        } else if (action === 'suspend') {
                            await User.updateMany(
                                { 'github.installationId': installationId },
                                {
                                    $set: {
                                        'github.connected': false,
                                        'github.status': 'suspended',
                                        'github.lastSyncedAt': new Date()
                                    }
                                }
                            );
                            await invalidateInstallationTokenCache(installationId);
                        } else if (action === 'unsuspend') {
                            await User.updateMany(
                                { 'github.installationId': installationId },
                                {
                                    $set: {
                                        'github.connected': true,
                                        'github.status': 'connected',
                                        'github.lastSyncedAt': new Date()
                                    }
                                }
                            );
                        }
                    }

                    if (githubEvent) {
                        githubEvent.processed = true;
                        githubEvent.processedAt = new Date();
                        await githubEvent.save();
                    }
                    event.status = 'processed';
                    event.processedAt = new Date();
                    await event.save();
                    continue;
                } else {
                    event.status = 'processed'; // Unknown type, just skip
                    await event.save();
                    continue;
                }

                if (toEmail) {
                    const { error } = await resend.emails.send({
                        from: 'CodeSarthi <nova@codexa.in>',
                        to: [toEmail],
                        subject: subject,
                        html: html
                    });

                    if (error) {
                        event.status = 'failed';
                        event.error = error.message;
                    } else {
                        event.status = 'processed';
                        event.processedAt = new Date();
                    }
                    await event.save();
                }

            } catch (err) {
                console.error(`Error processing outbox event ${event._id}:`, err);
                event.status = 'failed';
                event.error = err.message;
                await event.save();
            }
        }
    } catch (err) {
        console.error("Outbox processor failed to fetch events:", err);
    }
}

/**
 * Starts the outbox processor interval
 */
function startOutboxProcessor(intervalMs = 5000) {
    console.log(`Starting Outbox Processor with interval ${intervalMs}ms`);
    setInterval(processOutbox, intervalMs);
    // run immediately on start
    processOutbox();
}

module.exports = {
    processOutbox,
    startOutboxProcessor
};
