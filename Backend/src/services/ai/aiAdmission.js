const { getConfig, getTaskPriority } = require("./aiConfig");

function createOverloadError(reason, retryAfterMs = 2_000) {
  const err = new Error(`AI router overloaded (${reason}). Please retry shortly.`);
  err.status = 429;
  err.code = "AI_OVERLOADED";
  err.retryAfterMs = retryAfterMs;
  return err;
}

function createCancelError() {
  const err = new Error("AI request cancelled.");
  err.name = "AICancelledError";
  err.code = "AI_CANCELLED";
  err.status = 499;
  return err;
}

/**
 * Bounded concurrency admission controller with:
 * - global, per-task, and optional per-tenant caps
 * - reserved headroom for interactive tasks (so background workers never starve chat)
 * - bounded FIFO wait queue with priority ordering + abort cleanup
 * - idempotent release() handles
 */
class AIAdmissionController {
  constructor() {
    this.globalActive = 0;
    this.byTask = new Map();
    this.byTenant = new Map();
    this.queue = []; // bounded array of waiters
    this.rejectedCount = 0;
    this.queuedCount = 0;
    this.peakGlobal = 0;
  }

  canAdmit(task, tenantId, priority) {
    const { concurrency } = getConfig();

    const maxGlobal =
      priority === "background"
        ? Math.max(1, concurrency.globalMax - concurrency.backgroundGlobalReserve)
        : concurrency.globalMax;
    if (this.globalActive >= maxGlobal) {
      return { ok: false, reason: priority === "background" ? "background_global_limit" : "global_limit" };
    }

    const taskCount = this.byTask.get(task) || 0;
    if (taskCount >= concurrency.perTaskMax) {
      return { ok: false, reason: "task_limit" };
    }

    if (tenantId) {
      const tenantCount = this.byTenant.get(tenantId) || 0;
      if (tenantCount >= concurrency.perTenantMax) {
        return { ok: false, reason: "tenant_limit" };
      }
    }

    return { ok: true };
  }

  grant(task, tenantId) {
    this.globalActive += 1;
    if (this.globalActive > this.peakGlobal) this.peakGlobal = this.globalActive;
    this.byTask.set(task, (this.byTask.get(task) || 0) + 1);
    if (tenantId) {
      this.byTenant.set(tenantId, (this.byTenant.get(tenantId) || 0) + 1);
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.globalActive = Math.max(0, this.globalActive - 1);

      const t = (this.byTask.get(task) || 1) - 1;
      if (t <= 0) this.byTask.delete(task);
      else this.byTask.set(task, t);

      if (tenantId) {
        const u = (this.byTenant.get(tenantId) || 1) - 1;
        if (u <= 0) this.byTenant.delete(tenantId);
        else this.byTenant.set(tenantId, u);
      }

      this.drainQueue();
    };
  }

  drainQueue() {
    if (this.queue.length === 0) return;

    // Give interactive waiters priority over background waiters without unbounded O(n^2) cost
    for (let i = 0; i < this.queue.length; ) {
      const waiter = this.queue[i];
      if (waiter.done) {
        this.queue.splice(i, 1);
        continue;
      }
      const check = this.canAdmit(waiter.task, waiter.tenantId, waiter.priority);
      if (check.ok) {
        this.queue.splice(i, 1);
        waiter.resolve(this.grant(waiter.task, waiter.tenantId));
        return;
      }
      i += 1;
    }
  }

  async acquire({ task = "default", tenantId = null, signal = null, queueTimeoutMs } = {}) {
    if (signal?.aborted) throw createCancelError();

    const priority = getTaskPriority(task);
    const check = this.canAdmit(task, tenantId, priority);
    if (check.ok) {
      return this.grant(task, tenantId);
    }

    const { concurrency } = getConfig();
    if (concurrency.maxQueueSize <= 0 || this.queue.length >= concurrency.maxQueueSize) {
      this.rejectedCount += 1;
      throw createOverloadError(check.reason, 2_000);
    }

    const waitMs = queueTimeoutMs ?? concurrency.queueTimeoutMs;
    this.queuedCount += 1;

    return new Promise((resolve, reject) => {
      const waiter = {
        task,
        tenantId,
        priority,
        done: false,
        resolve: (release) => {
          if (waiter.done) {
            release();
            return;
          }
          waiter.done = true;
          clearTimeout(timer);
          if (signal && onAbort) signal.removeEventListener("abort", onAbort);
          resolve(release);
        },
        reject: (err) => {
          if (waiter.done) return;
          waiter.done = true;
          clearTimeout(timer);
          if (signal && onAbort) signal.removeEventListener("abort", onAbort);
          const idx = this.queue.indexOf(waiter);
          if (idx !== -1) this.queue.splice(idx, 1);
          reject(err);
        },
      };

      const onAbort = signal ? () => waiter.reject(createCancelError()) : null;
      if (signal && onAbort) signal.addEventListener("abort", onAbort, { once: true });

      const timer = setTimeout(() => {
        this.rejectedCount += 1;
        waiter.reject(createOverloadError("queue_timeout", 2_000));
      }, waitMs);
      if (typeof timer.unref === "function") timer.unref();

      // Insert interactive requests ahead of queued background requests
      if (priority === "interactive") {
        const firstBgIdx = this.queue.findIndex((w) => w.priority === "background");
        if (firstBgIdx === -1) this.queue.push(waiter);
        else this.queue.splice(firstBgIdx, 0, waiter);
      } else {
        this.queue.push(waiter);
      }
    });
  }

  snapshot() {
    const { concurrency } = getConfig();
    return {
      globalActive: this.globalActive,
      globalMax: concurrency.globalMax,
      saturation: +(this.globalActive / concurrency.globalMax).toFixed(3),
      peakGlobal: this.peakGlobal,
      queueDepth: this.queue.length,
      maxQueueSize: concurrency.maxQueueSize,
      queuedTotal: this.queuedCount,
      rejectedTotal: this.rejectedCount,
      byTask: Object.fromEntries(this.byTask),
      activeTenants: this.byTenant.size,
    };
  }

  reset() {
    for (const waiter of this.queue.slice()) {
      waiter.reject(createCancelError());
    }
    this.queue.length = 0;
    this.globalActive = 0;
    this.byTask.clear();
    this.byTenant.clear();
    this.rejectedCount = 0;
    this.queuedCount = 0;
    this.peakGlobal = 0;
  }
}

const admission = new AIAdmissionController();

module.exports = {
  admission,
  AIAdmissionController,
  createOverloadError,
  createCancelError,
};
