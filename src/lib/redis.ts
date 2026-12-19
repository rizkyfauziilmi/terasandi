import { createClient, type RedisClientType } from "redis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";
const CONNECT_TIMEOUT_MS = 1000;
const RETRY_DELAY_MS = 5000;

// Next keeps this module alive between requests, and globalThis keeps the
// client across dev hot reloads instead of leaking a socket per reload.
const globalForRedis = globalThis as unknown as {
  redisClient?: RedisClientType;
  redisConnect?: Promise<RedisClientType>;
  redisRetryAt?: number;
};

function redisClient() {
  if (!globalForRedis.redisClient) {
    // Redis is optional (limits and cache fail open), so an outage should reject
    // commands fast instead of queueing them or waiting on a long handshake.
    const client = createClient({
      url: REDIS_URL,
      disableOfflineQueue: true,
      socket: { connectTimeout: CONNECT_TIMEOUT_MS },
    });

    client.on("error", (error) => {
      console.error("Redis client error", error);
    });

    globalForRedis.redisClient = client;
  }

  return globalForRedis.redisClient;
}

export function getRedis(): Promise<RedisClientType> {
  const client = redisClient();

  if (client.isOpen) {
    return Promise.resolve(client);
  }

  if (globalForRedis.redisRetryAt && Date.now() < globalForRedis.redisRetryAt) {
    return Promise.reject(new Error("Redis is unavailable"));
  }

  // Concurrent callers share one connect attempt; after a failure, callers fail
  // immediately for a short cooldown instead of retrying on every request.
  globalForRedis.redisConnect ??= client
    .connect()
    .then(() => {
      globalForRedis.redisRetryAt = undefined;
      return client;
    })
    .catch((error) => {
      globalForRedis.redisRetryAt = Date.now() + RETRY_DELAY_MS;
      throw error;
    })
    .finally(() => {
      globalForRedis.redisConnect = undefined;
    });

  return globalForRedis.redisConnect;
}
