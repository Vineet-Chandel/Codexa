const mongoose = require("mongoose");
const Project = require("../models/project");
const Repository = require("../models/repository");
const Commit = require("../models/commit");
const TeamMember = require("../models/teamMember");
const { parseGithubRepoUrl, validateOwnerRepo, validateCommitSha } = require("../utils/githubConnection");

async function isAuthorizedForProject(project, userId) {
    if (!project || !userId) return false;
    if (project.teamId) {
        const membership = await TeamMember.findOne({
            teamId: project.teamId,
            userId,
            status: "active"
        }).select("_id");
        return Boolean(membership);
    }
    return project.createdBy && project.createdBy.toString() === userId.toString();
}

exports.getProjectCommits = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { page = 1, limit = 30, branch, author, search } = req.query;

        if (!mongoose.Types.ObjectId.isValid(projectId)) {
            return res.status(400).json({ error: "Invalid projectId format" });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: "Project not found" });
        }

        const authorized = await isAuthorizedForProject(project, req.user?._id);
        if (!authorized) {
            return res.status(403).json({ error: "Not authorized to access this project" });
        }

        // Find connected repository
        let repository = await Repository.findOne({ projectId: project._id });
        let owner = repository?.owner;
        let name = repository?.name;

        if (project.githubRepo) {
            const parsed = parseGithubRepoUrl(project.githubRepo);
            if (parsed) {
                owner = parsed.owner;
                name = parsed.name;
                if (!repository) {
                    repository = await Repository.findOne({ owner, name, projectId: project._id });
                }
            }
        }

        if (!owner || !name || !validateOwnerRepo(owner, name)) {
            return res.status(404).json({ error: "No connected GitHub repository found for this project" });
        }

        const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const targetBranch = (branch && branch !== 'All') ? branch : undefined;
        const installationId =
            project.githubInstallationId ||
            repository?.installationId ||
            (req.user?.github?.connected && req.user?.github?.status === "connected" ? req.user.github.installationId : null);

        // Fetch live commits from GitHub REST API
        const { getInstallationCommits } = require("../services/githubService");
        const result = await getInstallationCommits(
            installationId,
            owner,
            name,
            targetBranch,
            pageNum,
            pageSize
        );

        const fetchedCommits = result.commits || [];
        const linkHeader = result.linkHeader || null;

        let finalCommits = [];

        if (fetchedCommits && fetchedCommits.length > 0) {
            finalCommits = fetchedCommits.map(c => ({
                sha: c.sha,
                repositoryId: repository?._id,
                author: {
                    name: c.commit?.author?.name || c.author?.login || "Developer",
                    email: c.commit?.author?.email || "",
                    username: c.author?.login || c.commit?.author?.name || ""
                },
                message: c.commit?.message || "Commit",
                timestamp: c.commit?.author?.date || c.commit?.committer?.date || new Date().toISOString()
            }));

            // Save to database in background using single batch operation
            if (repository && finalCommits.length > 0) {
                const bulkOps = finalCommits.map(c => ({
                    updateOne: {
                        filter: { repositoryId: repository._id, sha: c.sha },
                        update: {
                            $set: {
                                repositoryId: repository._id,
                                sha: c.sha,
                                author: c.author,
                                message: c.message,
                                timestamp: new Date(c.timestamp)
                            }
                        },
                        upsert: true
                    }
                }));

                Commit.bulkWrite(bulkOps, { ordered: false })
                    .catch(err => console.error("Error caching commits:", err.message || err));
            }
        } else if (repository) {
            // Fallback to database query if GitHub API returned no new commits
            const query = { repositoryId: repository._id };
            if (search) {
                query['$or'] = [
                    { 'message': new RegExp(search, 'i') },
                    { 'sha': new RegExp(search, 'i') }
                ];
            }
            const skip = (pageNum - 1) * pageSize;
            finalCommits = await Commit.find(query)
                .sort({ timestamp: -1 })
                .skip(skip)
                .limit(pageSize)
                .lean();
        }

        // Apply in-memory search or author filter if present
        if (search) {
            const s = search.toLowerCase();
            finalCommits = finalCommits.filter(c =>
                c.message?.toLowerCase().includes(s) ||
                c.sha?.toLowerCase().includes(s)
            );
        }

        if (author && author !== 'All') {
            const a = author.toLowerCase();
            finalCommits = finalCommits.filter(c =>
                c.author?.name?.toLowerCase().includes(a) ||
                c.author?.username?.toLowerCase().includes(a)
            );
        }

        // Parse the GitHub Link header to determine real total commit count
        // Link header format: <url?page=N>; rel="last", <url?page=N>; rel="next", ...
        let totalCommits = null;
        let lastPage = null;
        if (linkHeader) {
            const lastMatch = linkHeader.match(/<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="last"/);
            if (lastMatch) {
                lastPage = parseInt(lastMatch[1], 10);
                // If we're on the last page, exact total = (lastPage - 1) * pageSize + current count
                // Otherwise, approximate: lastPage * pageSize (will be exact when the last page is full)
                if (pageNum === lastPage) {
                    totalCommits = ((lastPage - 1) * pageSize) + finalCommits.length;
                } else {
                    totalCommits = lastPage * pageSize;
                }
            }
        }

        // Fallback: if no Link header (single page of results), total is the current count
        if (totalCommits === null) {
            totalCommits = ((pageNum - 1) * pageSize) + finalCommits.length;
        }

        const hasNextPage = finalCommits.length >= pageSize && (linkHeader ? linkHeader.includes('rel="next"') : true);

        // Derive latestCommitDate from current page (page 1 always has the newest)
        const latestCommitDate = finalCommits.length > 0
            ? (finalCommits[0].timestamp || null)
            : null;

        // Derive firstCommitDate:
        // - If all commits fit on one page, the oldest is the last item in finalCommits.
        // - If multiple pages exist, fetch the very last commit from the last page (per_page=1).
        let firstCommitDate = null;
        if (!lastPage || lastPage <= 1) {
            // Single page — the last item in the array (sorted newest-first) is the oldest commit
            if (finalCommits.length > 0) {
                firstCommitDate = finalCommits[finalCommits.length - 1].timestamp || null;
            }
        } else {
            // Multiple pages — fetch page=lastPage with per_page=1 to get the actual first commit
            try {
                const firstCommitResult = await getInstallationCommits(
                    installationId,
                    owner,
                    name,
                    targetBranch,
                    lastPage,
                    pageSize
                );
                const firstPageCommits = firstCommitResult.commits || [];
                if (firstPageCommits.length > 0) {
                    const oldestRaw = firstPageCommits[firstPageCommits.length - 1];
                    firstCommitDate = oldestRaw?.commit?.author?.date || oldestRaw?.commit?.committer?.date || null;
                    // Refine totalCommits with exact count from last page
                    totalCommits = ((lastPage - 1) * pageSize) + firstPageCommits.length;
                }
            } catch (err) {
                console.warn("Failed to fetch first commit date:", err.message);
                // Fall back to oldest in current batch
                if (finalCommits.length > 0) {
                    firstCommitDate = finalCommits[finalCommits.length - 1].timestamp || null;
                }
            }
        }

        res.json({
            success: true,
            data: {
                commits: finalCommits,
                pagination: {
                    page: pageNum,
                    limit: pageSize,
                    total: totalCommits,
                    hasNextPage,
                    hasPreviousPage: pageNum > 1
                },
                repoMeta: {
                    firstCommitDate,
                    latestCommitDate
                }
            }
        });
    } catch (error) {
        console.error("Failed to fetch project commits:", error);
        res.status(500).json({ error: "Internal server error" });
    }
};

exports.getProjectCommitDetails = async (req, res) => {
    const { projectId, sha } = req.params;
    try {
        if (!mongoose.Types.ObjectId.isValid(projectId)) {
            return res.status(400).json({ success: false, error: "Invalid projectId format" });
        }
        if (!validateCommitSha(sha)) {
            return res.status(400).json({ success: false, error: "Invalid commit SHA format" });
        }

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({ error: "Project not found" });
        }

        const authorized = await isAuthorizedForProject(project, req.user?._id);
        if (!authorized) {
            return res.status(403).json({ success: false, error: "Not authorized to access this project" });
        }

        let repo = await Repository.findOne({ projectId: project._id });
        let owner = repo?.owner;
        let name = repo?.name;

        if (project.githubRepo) {
            const parsed = parseGithubRepoUrl(project.githubRepo);
            if (parsed) {
                owner = parsed.owner;
                name = parsed.name;
                if (!repo) {
                    repo = await Repository.findOne({ owner, name, projectId: project._id });
                }
            }
        }

        const installationId =
            project.githubInstallationId ||
            repo?.installationId ||
            (req.user?.github?.connected && req.user?.github?.status === "connected" ? req.user.github.installationId : null);
        const { getCommitDetails } = require("../services/githubService");

        let commitData = null;
        if (owner && name && validateOwnerRepo(owner, name)) {
            commitData = await getCommitDetails(installationId, owner, name, sha);
        }

        if (commitData) {
            return res.json({
                success: true,
                data: {
                    ...commitData,
                    repository: {
                        name: name,
                        owner: owner,
                        fullName: `${owner}/${name}`,
                        defaultBranch: repo?.defaultBranch || 'main'
                    },
                    hasFullDiff: true
                }
            });
        }

        // Fallback to locally cached commit metadata scoped to this repository
        const cachedCommit = repo ? await Commit.findOne({ repositoryId: repo._id, sha }) : null;
        if (cachedCommit) {
            return res.json({
                success: true,
                data: {
                    sha: cachedCommit.sha,
                    commit: {
                        message: cachedCommit.message,
                        author: {
                            name: cachedCommit.author?.name || cachedCommit.author?.username || "Developer",
                            email: cachedCommit.author?.email || "",
                            date: cachedCommit.timestamp
                        },
                        verification: { verified: false, reason: "unsigned" }
                    },
                    author: {
                        login: cachedCommit.author?.username || cachedCommit.author?.name || "Developer",
                        avatar_url: null
                    },
                    repository: {
                        name: name || project.name,
                        owner: owner || "Repository",
                        fullName: owner && name ? `${owner}/${name}` : project.name,
                        defaultBranch: repo?.defaultBranch || 'main'
                    },
                    stats: {
                        total: 0,
                        additions: 0,
                        deletions: 0
                    },
                    files: [],
                    hasFullDiff: false,
                    diffError: "Unable to retrieve the complete diff from the Git provider. The commit metadata was found, but line-by-line file changes could not be fetched from GitHub."
                }
            });
        }

        return res.status(404).json({
            success: false,
            error: `Commit ${sha} could not be found.`
        });
    } catch (error) {
        console.error("Failed to fetch commit details:", error);
        return res.status(500).json({
            success: false,
            error: "Internal server error fetching commit details."
        });
    }
};
