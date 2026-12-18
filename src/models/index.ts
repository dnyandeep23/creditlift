import mongoose, { Schema } from "mongoose";
import { env } from "@/lib/env";
const globalDb = globalThis as typeof globalThis & {
  creditDb?: Promise<typeof mongoose>;
};
export async function connect() {
  if (!env.MONGODB_URI) throw new Error("MongoDB is not configured");
  globalDb.creditDb ??= mongoose
    .connect(env.MONGODB_URI, { dbName: env.MONGODB_DB_NAME })
    .catch((e) => {
      globalDb.creditDb = undefined;
      throw e;
    });
  return globalDb.creditDb;
}
const owned = { userId: { type: String, required: true, index: true } };
function model(
  name: string,
  fields: Record<string, unknown>,
  indexes?: Record<string, 1 | -1>,
) {
  const s = new Schema(
    { ...owned, ...fields },
    { timestamps: true, strict: true },
  );
  if (indexes) s.index(indexes, { unique: true });
  return mongoose.models[name] || mongoose.model(name, s);
}
export const User = model(
  "User",
  {
    name: String,
    email: String,
    authMode: { type: String, enum: ["user", "demo"], default: "user" },
    lastLoginAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, index: { expires: 0 } },
    preferences: Schema.Types.Mixed,
  },
  { userId: 1 },
);
export const AuthSession = model(
  "AuthSession",
  {
    sessionId: { type: String, required: true },
    authMode: { type: String, enum: ["user", "demo"], required: true },
    accessJti: { type: String, required: true },
    refreshHash: { type: String, required: true },
    lastRefreshedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { sessionId: 1 },
);
export const CreditProfile = model(
  "CreditProfile",
  {
    data: { type: Schema.Types.Mixed, required: true },
    commitments: { type: Map, of: Number, default: {} },
  },
  { userId: 1 },
);
export const CreditSnapshot = model(
  "CreditSnapshot",
  {
    data: Schema.Types.Mixed,
    date: String,
  },
  { userId: 1, date: 1 },
);
export const ActionPlan = model(
  "ActionPlan",
  { actionId: String, data: Schema.Types.Mixed },
  { userId: 1, actionId: 1 },
);
export const ChatSession = model(
  "ChatSession",
  {
    messages: [Schema.Types.Mixed],
    expiresAt: { type: Date, index: { expires: 0 } },
  },
  { userId: 1 },
);
export const Reminder = model(
  "Reminder",
  {
    reminderId: String,
    title: String,
    date: String,
    channel: { type: String, enum: ["in-app", "email"] },
    status: {
      type: String,
      enum: ["pending", "sending", "delivered", "failed", "skipped"],
      default: "pending",
    },
  },
  { userId: 1, reminderId: 1 },
);
export const SavedScenario = model(
  "SavedScenario",
  { scenarioId: String, data: Schema.Types.Mixed },
  { userId: 1, scenarioId: 1 },
);
