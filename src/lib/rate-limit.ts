import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "./env";
const limiter =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Ratelimit({
        redis: new Redis({
          url: env.UPSTASH_REDIS_REST_URL,
          token: env.UPSTASH_REDIS_REST_TOKEN,
        }),
        limiter: Ratelimit.slidingWindow(30, "1 m"),
      })
    : null;
const memory = new Map<string, { count: number; reset: number }>();
export async function allowed(key: string) {
  if (limiter) return (await limiter.limit(key)).success;
  const now = Date.now();
  if (memory.size > 10000)
    for (const [k, v] of memory) if (v.reset < now) memory.delete(k);
  if (memory.size >= 10000 && !memory.has(key)) return false;
  const item = memory.get(key);
  if (!item || item.reset < now) {
    memory.set(key, { count: 1, reset: now + 60000 });
    return true;
  }
  return ++item.count <= 30;
}
