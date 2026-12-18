import { z } from "zod";
const optional = z
  .string()
  .optional()
  .transform((v) => v?.trim() || undefined);
export const env = z
  .object({
    MONGODB_URI: optional,
    MONGODB_DB_NAME: z.string().default("creditlift"),
    AUTH_SECRET: optional,
    AUTH_GOOGLE_ID: optional,
    AUTH_GOOGLE_SECRET: optional,
    GEMINI_API_KEY: optional,
    GEMINI_MODEL: optional,
    RESEND_API_KEY: optional,
    EMAIL_FROM: optional,
    UPSTASH_REDIS_REST_URL: optional,
    UPSTASH_REDIS_REST_TOKEN: optional,
    CRON_SECRET: optional,
    CREDIT_BUREAU_API_URL: optional,
    CREDIT_BUREAU_API_KEY: optional,
    DEMO_MODE: z.enum(["true", "false"]).default("true"),
  })
  .parse(process.env);
export const googleEnabled = Boolean(
  env.AUTH_SECRET &&
  env.AUTH_GOOGLE_ID &&
  env.AUTH_GOOGLE_SECRET &&
  env.MONGODB_URI,
);
