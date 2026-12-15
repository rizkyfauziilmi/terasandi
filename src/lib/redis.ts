import { createClient, type RedisClientType } from "redis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

// Next keeps this module alive between requests, and globalThis keeps the
// client across dev hot reloads instead of leaking a socket per reload.
const globalForRedis = globalThis as unknown as {
  redisClient?: RedisClientType;
  redisConnect?: Promise<RedisClientType>;
};

function redisClient() {
  if (!globalForRedis.redisClient) {
    const client = createClient({ url: REDIS_URL });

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

  // Concurrent callers share one connect attempt; a rejection clears it so the
  // next request can retry.
  globalForRedis.redisConnect ??= client
    .connect()
    .then(() => client)
    .finally(() => {
      globalForRedis.redisConnect = undefined;
    });

  return globalForRedis.redisConnect;
}
