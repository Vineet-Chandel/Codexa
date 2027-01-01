const crypto = require("crypto");
const mongoose = require("mongoose");

const {
  validateInternalReturnTo,
  parseGithubRepoUrl,
  validateOwnerRepo,
  validateCommitSha,
  encryptGithubToken,
  decryptGithubToken,
  sanitizeGithubForSelf,
  sanitizeGithubForPublic,
} = require("../utils/githubConnection");

describe("GitHub Connection Utilities & Security", () => {
  const originalKey = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;

  beforeAll(() => {
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY = crypto.randomBytes(32).toString("hex");
  });

  afterAll(() => {
    if (originalKey === undefined) {
      delete process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
    } else {
      process.env.GITHUB_TOKEN_ENCRYPTION_KEY = originalKey;
    }
  });

  test("validateInternalReturnTo allows safe internal paths and rejects open redirects", () => {
    expect(validateInternalReturnTo("/app/dashboard")).toBe("/app/dashboard");
    expect(validateInternalReturnTo("/app/editProfile?tab=1")).toBe("/app/editProfile?tab=1");
    expect(validateInternalReturnTo("/app/projects/u1/p1")).toBe("/app/projects/u1/p1");
    expect(validateInternalReturnTo("https://evil.com/phish")).toBe("/app/dashboard");
    expect(validateInternalReturnTo("//evil.com/phish")).toBe("/app/dashboard");
    expect(validateInternalReturnTo("/\\evil.com")).toBe("/app/dashboard");
    expect(validateInternalReturnTo("/app/dashboard\r\nSet-Cookie: a=b")).toBe("/app/dashboard");
    expect(validateInternalReturnTo("/unknown/route")).toBe("/app/dashboard");
  });

  test("parseGithubRepoUrl, validateOwnerRepo, and validateCommitSha enforce strict formats", () => {
    expect(parseGithubRepoUrl("https://github.com/octocat/hello-world.git")).toEqual({
      owner: "octocat",
      name: "hello-world",
      htmlUrl: "https://github.com/octocat/hello-world",
    });
    expect(parseGithubRepoUrl("http://github.com/octocat/hello-world")).toBeNull();
    expect(parseGithubRepoUrl("https://evil.com/octocat/hello-world")).toBeNull();
    expect(parseGithubRepoUrl("https://github.com/octocat/..")).toBeNull();

    expect(validateOwnerRepo("octocat", "hello-world")).toBe(true);
    expect(validateOwnerRepo("octocat", "../secret")).toBe(false);
    expect(validateOwnerRepo("octocat/sub", "repo")).toBe(false);

    expect(validateCommitSha("abcdef1")).toBe(true);
    expect(validateCommitSha("0123456789abcdef0123456789abcdef01234567")).toBe(true);
    expect(validateCommitSha("../branches")).toBe(false);
    expect(validateCommitSha("zzzzzzz")).toBe(false);
  });

  test("encryptGithubToken and decryptGithubToken use AES-256-GCM with AAD binding", () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const otherUserId = new mongoose.Types.ObjectId().toString();
    const secretToken = "ghu_exampleTokenValue1234567890";

    const enc1 = encryptGithubToken(secretToken, userId);
    const enc2 = encryptGithubToken(secretToken, userId);

    expect(enc1.ciphertext).not.toBe(secretToken);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(decryptGithubToken(enc1, userId)).toBe(secretToken);

    // AAD mismatch (different userId) must fail authentication
    expect(() => decryptGithubToken(enc1, otherUserId)).toThrow();

    // Tampered ciphertext must fail authentication
    const tampered = { ...enc1, ciphertext: Buffer.from("tampered").toString("base64") };
    expect(() => decryptGithubToken(tampered, userId)).toThrow();
  });

  test("sanitizers strip encrypted tokens and restrict public fields", () => {
    const userDoc = {
      github: {
        connected: true,
        status: "connected",
        githubId: "123456",
        username: "octocat",
        displayName: "The Octocat",
        avatarUrl: "https://avatars.githubusercontent.com/u/123456",
        profileUrl: "https://github.com/octocat",
        installationId: 987654,
        accountType: "User",
        repoSelection: "selected",
        connectedAt: new Date("2026-01-01T00:00:00.000Z"),
        accessTokenEncrypted: { ciphertext: "secret", iv: "iv", authTag: "tag" },
        refreshTokenEncrypted: { ciphertext: "refresh", iv: "iv2", authTag: "tag2" },
      },
    };

    const selfView = sanitizeGithubForSelf(userDoc);
    expect(selfView.connected).toBe(true);
    expect(selfView.username).toBe("octocat");
    expect(selfView.installationId).toBe(987654);
    expect(selfView).not.toHaveProperty("accessTokenEncrypted");
    expect(selfView).not.toHaveProperty("refreshTokenEncrypted");

    const publicView = sanitizeGithubForPublic(userDoc);
    expect(publicView).toEqual({
      connected: true,
      username: "octocat",
      profileUrl: "https://github.com/octocat",
    });
    expect(publicView).not.toHaveProperty("installationId");
    expect(publicView).not.toHaveProperty("githubId");
    expect(publicView).not.toHaveProperty("accessTokenEncrypted");
  });
});

describe("GitHub Callback CSRF & Project Commit Authorization", () => {
  test("gitHubAccSetup rejects missing or invalid state without fallback lookup", async () => {
    const GithubInstallState = require("../models/githubInstallState");
    const { gitHubAccSetup } = require("../controllers/projectController");

    const findOneSpy = jest.spyOn(GithubInstallState, "findOne");
    const findOneAndUpdateSpy = jest.spyOn(GithubInstallState, "findOneAndUpdate");

    const resMissing = { redirect: jest.fn() };
    await gitHubAccSetup({ query: { installation_id: "12345" } }, resMissing);

    expect(findOneSpy).not.toHaveBeenCalled();
    expect(findOneAndUpdateSpy).not.toHaveBeenCalled();
    expect(resMissing.redirect).toHaveBeenCalledWith(
      expect.stringContaining("reason=invalid_state")
    );

    const resBadState = { redirect: jest.fn() };
    await gitHubAccSetup({ query: { installation_id: "12345", state: "short" } }, resBadState);
    expect(resBadState.redirect).toHaveBeenCalledWith(
      expect.stringContaining("reason=invalid_state")
    );

    findOneSpy.mockRestore();
    findOneAndUpdateSpy.mockRestore();
  });

  test("gitHubAccSetup rejects expired or replayed state", async () => {
    const GithubInstallState = require("../models/githubInstallState");
    const { gitHubAccSetup } = require("../controllers/projectController");

    const validState = crypto.randomBytes(32).toString("hex");
    jest.spyOn(GithubInstallState, "findOneAndUpdate").mockResolvedValue(null);

    const res = { redirect: jest.fn() };
    await gitHubAccSetup({ query: { installation_id: "12345", state: validState } }, res);

    expect(res.redirect).toHaveBeenCalledWith(
      expect.stringContaining("reason=expired_state")
    );
    GithubInstallState.findOneAndUpdate.mockRestore();
  });

  test("getProjectCommits blocks unauthorized users with 403", async () => {
    const Project = require("../models/project");
    const TeamMember = require("../models/teamMember");
    const { getProjectCommits } = require("../controllers/githubController");

    const projectId = new mongoose.Types.ObjectId();
    const teamId = new mongoose.Types.ObjectId();

    jest.spyOn(Project, "findById").mockResolvedValue({
      _id: projectId,
      teamId,
      createdBy: new mongoose.Types.ObjectId(),
      githubRepo: "https://github.com/octocat/hello-world",
    });
    jest.spyOn(TeamMember, "findOne").mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });

    const req = {
      params: { projectId: projectId.toString() },
      query: {},
      user: { _id: new mongoose.Types.ObjectId() },
    };
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    await getProjectCommits(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.stringContaining("Not authorized") })
    );

    Project.findById.mockRestore();
    TeamMember.findOne.mockRestore();
  });
});

describe("GitHub Webhook HMAC Signature Verification", () => {
  const originalSecret = process.env.GITHUB_WEBHOOK_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) {
      delete process.env.GITHUB_WEBHOOK_SECRET;
    } else {
      process.env.GITHUB_WEBHOOK_SECRET = originalSecret;
    }
  });

  function invokeWebhookHandler(req) {
    const webhookRouter = require("../routes/webhookRoutes");
    const layer = webhookRouter.stack.find((l) => l.route && l.route.path === "/");
    const handler = layer.route.stack[0].handle;
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    return handler(req, res).then(() => res);
  }

  test("rejects request with 500 when GITHUB_WEBHOOK_SECRET is missing", async () => {
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const res = await invokeWebhookHandler({
      headers: {
        "x-hub-signature-256": "sha256=deadbeef",
        "x-github-event": "installation",
        "x-github-delivery": "d-1",
      },
      body: {},
      rawBody: Buffer.from("{}"),
    });
    expect(res.status).toHaveBeenCalledWith(500);
  });

  test("rejects invalid HMAC signature with 401", async () => {
    process.env.GITHUB_WEBHOOK_SECRET = "super-secret-value";
    const res = await invokeWebhookHandler({
      headers: {
        "x-hub-signature-256": "sha256=0000000000000000000000000000000000000000000000000000000000000000",
        "x-github-event": "installation",
        "x-github-delivery": "d-2",
      },
      body: { action: "deleted" },
      rawBody: Buffer.from('{"action":"deleted"}'),
    });
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
