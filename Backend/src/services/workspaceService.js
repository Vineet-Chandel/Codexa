const fs = require('fs/promises');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const githubService = require('./githubService');
const os = require('os');

const WORKSPACE_ROOT = path.join(os.tmpdir(), 'codesarthi-workspaces');

async function ensureWorkspaceRoot() {
    try {
        await fs.mkdir(WORKSPACE_ROOT, { recursive: true });
    } catch (err) {
        if (err.code !== 'EEXIST') throw err;
    }
}

/**
 * Clones a repository into a temporary workspace.
 * @param {string} installationId 
 * @param {string} owner 
 * @param {string} repo 
 * @returns {Promise<{ workspacePath: string, cleanup: Function, git: Function, runCommand: Function }>}
 */
async function createWorkspace(installationId, owner, repo) {
    await ensureWorkspaceRoot();
    const runId = Math.random().toString(36).substring(2, 15);
    const workspacePath = path.join(WORKSPACE_ROOT, `${owner}-${repo}-${runId}`);

    // Get the installation token for cloning
    const token = await githubService.getInstallationAccessToken(installationId);
    if (!token) throw new Error("Could not retrieve GitHub token for cloning");

    const cloneUrl = `https://x-access-token:${token}@github.com/${owner}/${repo}.git`;

    try {
        await execPromise(`git clone ${cloneUrl} ${workspacePath}`);
        
        // Configure git identity for commits
        await execPromise(`git config user.name "CodeSarthi Diagnostician"`, { cwd: workspacePath });
        await execPromise(`git config user.email "bot@codexa.in"`, { cwd: workspacePath });
        
    } catch (err) {
        console.error(`[WorkspaceService] Failed to clone ${owner}/${repo}:`, err.message);
        throw new Error(`Failed to clone repository: ${err.message}`);
    }

    const cleanup = async () => {
        try {
            await fs.rm(workspacePath, { recursive: true, force: true });
        } catch (err) {
            console.error(`[WorkspaceService] Failed to cleanup workspace ${workspacePath}:`, err.message);
        }
    };

    const git = async (command) => {
        const { stdout, stderr } = await execPromise(`git ${command}`, { cwd: workspacePath });
        return { stdout, stderr };
    };

    const runCommand = async (command, timeout = 60000) => {
        const { stdout, stderr } = await execPromise(command, { cwd: workspacePath, timeout });
        return { stdout, stderr };
    };

    return { workspacePath, cleanup, git, runCommand };
}

module.exports = {
    createWorkspace
};
