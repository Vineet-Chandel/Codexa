const { createClient } = require("redis");

const useTls = process.env.REDIS_TLS === "true";

const redis = createClient({
    socket: {
        host: process.env.REDIS_HOST || "127.0.0.1",
        port: Number(process.env.REDIS_PORT) || 6379,
        ...(useTls ? { tls: true } : {}),
        reconnectStrategy: (retries) => {
            if (retries > 20) return new Error("Redis max reconnect attempts exceeded");
            return Math.min(5_000, 100 * Math.pow(2, Math.min(retries, 6)));
        },
    },
    ...(process.env.REDIS_USERNAME ? { username: process.env.REDIS_USERNAME } : {}),
    ...(process.env.REDIS_PASSWORD ? { password: process.env.REDIS_PASSWORD } : {}),
});

redis.on("connect", () => {
    console.log("✅ Redis connected");
});

redis.on("error", (err) => {
    console.error("❌ Redis Error:", err?.message || err);
});

module.exports = redis;
