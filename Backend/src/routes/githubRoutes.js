const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const { userAuth } = require("../middlewares/userAuth");
const {
  startGithubAccountConnect,
  getGithubConnection,
  getAccountGithubRepositories,
  disconnectGithubAccount,
  startGithubInstall,
  gitHubAccSetup,
  getGithubRepositories,
  connectProjectRepository,
  syncProjectRepository
} = require("../controllers/projectController");

const {
  getProjectCommits,
  getProjectCommitDetails
} = require("../controllers/githubController");

const githubOAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many GitHub connection attempts. Please try again later." }
});

// Account-level GitHub App authorization & management
router.get("/github/connect", githubOAuthLimiter, userAuth, startGithubAccountConnect);
router.get("/github/connection", userAuth, getGithubConnection);
router.get("/github/account/repositories", userAuth, getAccountGithubRepositories);
router.delete("/github/disconnect", githubOAuthLimiter, userAuth, disconnectGithubAccount);

// Shared GitHub App installation & project repository endpoints
router.get("/github/install", githubOAuthLimiter, userAuth, startGithubInstall);
router.get("/github/setup", githubOAuthLimiter, gitHubAccSetup);
router.get("/github/repositories", userAuth, getGithubRepositories);
router.post("/projects/:projectId/github/repository", userAuth, connectProjectRepository);
router.post("/projects/:projectId/github/sync", userAuth, syncProjectRepository);
router.get("/projects/:projectId/github/commits", userAuth, getProjectCommits);
router.get("/projects/:projectId/github/commits/:sha", userAuth, getProjectCommitDetails);

module.exports = router;
