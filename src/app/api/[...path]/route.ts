import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { z } from "zod";
import { identity, failure, ApiError } from "@/lib/api";
import { env, googleEnabled } from "@/lib/env";
import {
  profileSchema,
  analyze,
  recommendations,
  loanSavings,
  simulate,
  type Profile,
} from "@/lib/domain";
import {
  respond,
  scenarioSchema,
  loanSchema,
  type ChatMessage,
} from "@/lib/assistant";
import {
  connect,
  User,
  AuthSession,
  CreditProfile,
  CreditSnapshot,
  ActionPlan,
  ChatSession,
  Reminder,
  SavedScenario,
} from "@/models";
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  parseCookieHeader,
  issueTokenPair,
  refreshTokenPair,
  revokeSession,
  verifyJwt,
  setJwtCookies,
  clearJwtCookies,
} from "@/lib/jwt";
export const runtime = "nodejs";
export const maxDuration = 60;
function personalProfile(value: unknown, allowDemo = false) {
  const p = profileSchema.parse(value);
  if (!allowDemo && p.dataSource === "synthetic")
    throw new ApiError(400, "Enter your own profile information.");
  return p;
}
const actionSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(120),
  description: z.string().max(1000),
  reason: z.string().max(2000),
  trigger: z.string().max(2000),
  priority: z.number().int().min(1).max(10),
  amount: z.number().finite().nonnegative().optional(),
  dueDate: z.string().date().optional(),
  outcome: z.string().max(1000),
  status: z.enum(["suggested", "planned", "completed"]),
  limitations: z.string().max(1000),
});
const snapshotSchema = z.object({
  date: z.string().date(),
  score: z.number().min(300).max(900).nullable(),
  utilization: z.number().finite().nonnegative(),
  balance: z.number().finite().nonnegative(),
  missedPayments: z.number().int().nonnegative(),
});
const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().max(6000),
});
const reminderSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(120),
  date: z.string().date(),
  channel: z.enum(["in-app", "email"]),
});
async function body(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 150000)
    throw new ApiError(413, "Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Missing request body");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 150000) {
      await reader.cancel();
      throw new ApiError(413, "Request too large");
    }
    chunks.push(chunk.value);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.length > 150000) throw new ApiError(413, "Request too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "Invalid JSON");
  }
}
async function route(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await context.params;
    const endpoint = path.join("/");
    if (endpoint === "cron/reminders") {
      if (request.method !== "GET")
        throw new ApiError(405, "Method not allowed");
      if (
        !env.CRON_SECRET ||
        request.headers.get("authorization") !== `Bearer ${env.CRON_SECRET}`
      )
        throw new ApiError(401, "Unauthorized");
      if (!env.MONGODB_URI || !env.RESEND_API_KEY || !env.EMAIL_FROM)
        return NextResponse.json({
          sent: 0,
          reason: "Email delivery is not configured",
        });
      await connect();
      const { Resend } = await import("resend");
      const resend = new Resend(env.RESEND_API_KEY);
      let sent = 0;
      for (let i = 0; i < 50; i++) {
        const reminder = await Reminder.findOneAndUpdate(
          {
            channel: "email",
            status: "pending",
            date: {
              $lte: new Date().toLocaleDateString("en-CA", {
                timeZone: "Asia/Kolkata",
              }),
            },
          },
          { status: "sending" },
          { new: true },
        );
        if (!reminder) break;
        const user = await User.findOne({ userId: reminder.userId });
        if (!user?.email || !user.preferences?.email) {
          await Reminder.updateOne(
            { _id: reminder._id },
            { status: "skipped" },
          );
          continue;
        }
        try {
          const result = await resend.emails.send(
            {
              from: env.EMAIL_FROM,
              to: user.email,
              subject: "Your CreditLift reminder",
              text: "You have a reminder in CreditLift. Sign in to review your plan. No payment is recorded by this reminder.",
            },
            { idempotencyKey: `reminder-${reminder._id}` },
          );
          if (result.error) throw new Error("Delivery rejected");
          await Reminder.updateOne(
            { _id: reminder._id },
            { status: "delivered" },
          );
          sent++;
        } catch {
          await Reminder.updateOne({ _id: reminder._id }, { status: "failed" });
        }
      }
      return NextResponse.json({ sent });
    }
    if (endpoint === "session/refresh" && request.method === "POST") {
      if (!env.AUTH_SECRET)
        throw new ApiError(503, "Authentication secret is not configured");
      const cookies = parseCookieHeader(request.headers.get("cookie"));
      const rawRefresh = cookies[REFRESH_COOKIE];
      if (!rawRefresh) throw new ApiError(401, "Missing refresh token");
      const rotated = await refreshTokenPair(rawRefresh);
      if (!rotated) throw new ApiError(401, "Session expired. Please sign in again.");
      const res = NextResponse.json({
        accessToken: rotated.accessToken,
        expiresIn: rotated.expiresIn,
        sessionId: rotated.sessionId,
      });
      setJwtCookies(res, rotated.accessToken, rotated.refreshToken);
      return res;
    }
    if (endpoint === "session/logout" && request.method === "POST") {
      const cookies = parseCookieHeader(request.headers.get("cookie"));
      const token = cookies[REFRESH_COOKIE] || cookies[ACCESS_COOKIE];
      if (token && env.AUTH_SECRET) {
        const payload =
          verifyJwt(token, "refresh") || verifyJwt(token, "access");
        if (payload?.sid) await revokeSession(payload.sid);
      }
      const res = NextResponse.json({ loggedOut: true });
      clearJwtCookies(res);
      return res;
    }
    const owner = await identity(request);
    if (endpoint === "session/issue" && request.method === "POST") {
      if (!env.AUTH_SECRET)
        throw new ApiError(503, "Authentication secret is not configured");
      const issued = await issueTokenPair({
        userId: owner.userId,
        authMode: owner.authMode,
        name: owner.name,
        email: owner.email,
      });
      const res = NextResponse.json({
        accessToken: issued.accessToken,
        expiresIn: issued.expiresIn,
        sessionId: issued.sessionId,
        authMode: owner.authMode,
        userId: owner.userId,
        persisted: !!env.MONGODB_URI,
      });
      setJwtCookies(res, issued.accessToken, issued.refreshToken);
      return res;
    }
    if (endpoint === "session/status" && request.method === "GET") {
      return NextResponse.json({
        authenticated: true,
        viaJwt: owner.viaJwt,
        authMode: owner.authMode,
        userId: owner.userId,
        sessionId: owner.sessionId,
        persisted: !!env.MONGODB_URI,
      });
    }
    if (endpoint === "config" && request.method === "GET")
      return NextResponse.json({
        demo: owner.demo,
        authMode: owner.authMode,
        name: owner.name,
        googleEnabled,
        persistence: !!owner.userId && !!env.MONGODB_URI,
        ai: !!env.GEMINI_API_KEY && !!env.GEMINI_MODEL,
        email: !!env.RESEND_API_KEY && !!env.EMAIL_FROM,
      });
    if (endpoint === "credit/upload" && request.method === "POST") {
      if (
        Number(request.headers.get("content-length") || 0) >
        5.2 * 1024 * 1024
      )
        throw new ApiError(413, "PDF must be smaller than 5 MB");
      const reader = request.body?.getReader();
      if (!reader) throw new ApiError(400, "Missing body");
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        size += chunk.value.byteLength;
        if (size > 5.2 * 1024 * 1024) {
          await reader.cancel();
          throw new ApiError(413, "PDF must be smaller than 5 MB");
        }
        chunks.push(chunk.value);
      }
      const form = await new Request(request.url, {
        method: "POST",
        headers: request.headers,
        body: Buffer.concat(chunks),
      }).formData();
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        file.size > 5 * 1024 * 1024 ||
        file.type !== "application/pdf"
      )
        throw new ApiError(400, "Choose a PDF smaller than 5 MB");
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.subarray(0, 5).toString() !== "%PDF-")
        throw new ApiError(400, "Invalid PDF signature");
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      let text = "";
      try {
        text = (await parser.getText()).text;
      } catch {
        throw new ApiError(
          422,
          "Cannot read this PDF. It may be scanned, encrypted or unsupported. Please use manual entry.",
        );
      } finally {
        await parser.destroy();
      }
      if (text.trim().length < 30)
        throw new ApiError(
          422,
          "No readable text found. Scanned PDFs need manual entry.",
        );
      const patterns: Record<string, RegExp> = {
        score: /(?:credit score|cibil score|score)\s*[:\-]?\s*(\d{3})/i,
        limit: /credit limit\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i,
        balance:
          /(?:outstanding balance|card balance)\s*[:\-]?\s*(?:INR|Rs\.?|₹)?\s*([\d,]+(?:\.\d+)?)/i,
        missedPayments: /missed payments\s*[:\-]?\s*(\d+)/i,
        enquiries: /recent enquiries\s*[:\-]?\s*(\d+)/i,
        historyYears: /credit history years\s*[:\-]?\s*(\d+(?:\.\d+)?)/i,
      };
      const extracted: Record<string, number> = {};
      for (const [key, pattern] of Object.entries(patterns)) {
        const match = text.match(pattern);
        if (match) extracted[key] = Number(match[1].replaceAll(",", ""));
      }
      if (!Object.keys(extracted).length)
        throw new ApiError(
          422,
          "This report format is not supported. Use manual entry.",
        );
      return NextResponse.json({
        extracted,
        missing: Object.keys(patterns).filter((k) => !(k in extracted)),
        warning:
          "Tentative text extraction only. Verify every value before saving. Budget, dates and loan information require manual confirmation. Original PDF is not stored or sent to AI.",
      });
    }
    if (
      [
        "credit/analyze",
        "recommendations",
        "simulations",
        "loans/calculate",
        "assistant",
      ].includes(endpoint) &&
      request.method === "POST"
    ) {
      const data = await body(request);
      if (endpoint === "loans/calculate")
        return NextResponse.json(loanSavings(loanSchema.parse(data)));
      let profile: Profile;
      const useDb = !!owner.userId && !!env.MONGODB_URI;
      if (useDb) {
        await connect();
        const stored = await CreditProfile.findOne({ userId: owner.userId });
        if (stored) {
          profile = personalProfile(stored.data, owner.demo);
        } else if (owner.demo && data.profile) {
          profile = profileSchema.parse(data.profile);
        } else {
          throw new ApiError(409, "Save your profile first");
        }
      } else profile = profileSchema.parse(data.profile);
      if (endpoint === "credit/analyze")
        return NextResponse.json(analyze(profile));
      if (endpoint === "recommendations")
        return NextResponse.json(recommendations(profile));
      if (endpoint === "simulations")
        return NextResponse.json(
          simulate(profile, scenarioSchema.parse(data.scenario)),
        );
      const input = z
        .object({
          question: z.string().min(1).max(1500),
          page: z.string().max(40),
          scenario: scenarioSchema.optional(),
          selected: actionSchema.optional(),
          history: z.array(messageSchema).max(12).default([]),
          actions: z.array(actionSchema).max(100).default([]),
          snapshots: z.array(snapshotSchema).max(60).default([]),
        })
        .parse(data);
      let actions = input.actions,
        snapshots = input.snapshots;
      let selected = input.selected;
      let conversation = input.history as ChatMessage[];
      if (useDb) {
        actions = (
          await ActionPlan.find({ userId: owner.userId }).limit(100)
        ).map((d) => d.data);
        snapshots = (
          await CreditSnapshot.find({ userId: owner.userId })
            .sort({ date: -1 })
            .limit(60)
        )
          .reverse()
          .map((d) => d.data);
        selected = [...actions, ...recommendations(profile)].find(
          (a) => a.id === input.selected?.id,
        );
        conversation = (
          (await ChatSession.findOne({ userId: owner.userId }))?.messages || []
        ).slice(-12);
      }
      const produce = async (onText?: (text: string) => void) => {
        const reply = await respond(
          input.question,
          {
            profile,
            actions,
            history: snapshots,
            page: input.page,
            scenario: input.scenario,
            selected,
          },
          conversation,
          onText,
        );
        if (useDb)
          await ChatSession.findOneAndUpdate(
            { userId: owner.userId },
            {
              $push: {
                messages: {
                  $each: [{ role: "user", text: input.question }, reply],
                  $slice: -40,
                },
              },
              $set: { expiresAt: new Date(Date.now() + 30 * 86400000) },
            },
            { upsert: true },
          );
        return reply;
      };
      if (request.headers.get("accept")?.includes("text/event-stream")) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let connected = true;
            const send = (event: unknown) => {
              if (connected)
                try {
                  controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
                  );
                } catch {
                  connected = false;
                }
            };
            try {
              const message = await produce((text) =>
                send({ type: "text", text }),
              );
              send({ type: "done", message });
            } catch {
              send({
                type: "error",
                error:
                  "The assistant could not complete this request. Please try again.",
              });
            } finally {
              try {
                controller.close();
              } catch {
                connected = false;
              }
            }
          },
        });
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
          },
        });
      }
      return NextResponse.json(await produce());
    }
    if (owner.demo && !env.MONGODB_URI) {
      if (endpoint === "profile" && request.method === "PUT") {
        const parsed = profileSchema.parse(await body(request));
        return NextResponse.json({ profile: parsed, storage: "browser" });
      }
      throw new ApiError(
        401,
        "MongoDB is not configured for server storage. Demo records stay in this browser.",
      );
    }
    await connect();
    const filter = { userId: owner.userId };
    if (endpoint === "profile") {
      if (request.method === "GET") {
        const profile = await CreditProfile.findOne(filter);
        const user = await User.findOne(filter);
        return NextResponse.json({
          profile:
            profile?.data && (owner.demo || profile.data.dataSource !== "synthetic")
              ? personalProfile(profile.data, owner.demo)
              : null,
          preferences: user?.preferences || {
            email: false,
            timezone: "Asia/Kolkata",
          },
        });
      }
      if (request.method === "PUT") {
        const profile = personalProfile(await body(request), owner.demo);
        await CreditProfile.findOneAndUpdate(
          filter,
          { data: profile },
          { upsert: true, runValidators: true },
        );
        await User.findOneAndUpdate(
          filter,
          {
            $set: {
              name: owner.name,
              email: owner.email,
              authMode: owner.authMode,
              lastLoginAt: new Date(),
            },
          },
          { upsert: true },
        );
        return NextResponse.json({ profile });
      }
      if (request.method === "DELETE") {
        await Promise.all(
          [
            User,
            CreditProfile,
            CreditSnapshot,
            ActionPlan,
            ChatSession,
            Reminder,
            SavedScenario,
            AuthSession,
          ].map((model) => model.deleteMany(filter)),
        );
        return NextResponse.json({ deleted: true });
      }
    }
    if (endpoint === "settings" && request.method === "PUT") {
      const preferences = z
        .object({ email: z.boolean(), timezone: z.literal("Asia/Kolkata") })
        .parse(await body(request));
      await User.findOneAndUpdate(
        filter,
        { preferences, email: owner.email, name: owner.name },
        { upsert: true },
      );
      return NextResponse.json({ preferences });
    }
    if (endpoint === "actions") {
      if (request.method === "GET")
        return NextResponse.json(
          (await ActionPlan.find(filter).limit(100)).map((d) => d.data),
        );
      if (request.method === "PUT") {
        const action = actionSchema.parse(await body(request));
        const session = await mongoose.startSession();
        try {
          await session.withTransaction(async () => {
            const profile =
              await CreditProfile.findOne(filter).session(session);
            if (!profile) throw new ApiError(409, "Save your profile first");
            const existing = await ActionPlan.find(filter).session(session);
            const commitment =
              action.status === "planned" ? action.amount || 0 : 0;
            const others = existing.reduce(
              (sum, item) =>
                sum +
                (item.actionId !== action.id && item.data?.status === "planned"
                  ? item.data.amount || 0
                  : 0),
              0,
            );
            const previous = existing.find(
              (item) => item.actionId === action.id,
            )?.data;
            const priorAmount =
              previous?.status === "planned" ? previous.amount || 0 : 0;
            if (
              commitment > 0 &&
              commitment > priorAmount &&
              others + commitment > (profile.data?.budget || 0)
            )
              throw new ApiError(
                400,
                "Planned repayments exceed available additional budget",
              );
            const key = Buffer.from(action.id).toString("hex");
            await CreditProfile.updateOne(
              filter,
              { $set: { [`commitments.${key}`]: commitment } },
              { session },
            );
            await ActionPlan.findOneAndUpdate(
              { ...filter, actionId: action.id },
              { data: action },
              { upsert: true, runValidators: true, session },
            );
          });
        } finally {
          await session.endSession();
        }
        return NextResponse.json(action);
      }
    }
    if (endpoint === "credit/snapshots" || endpoint === "progress") {
      if (request.method === "GET")
        return NextResponse.json(
          (await CreditSnapshot.find(filter).sort({ date: -1 }).limit(60))
            .reverse()
            .map((d) => d.data),
        );
      if (request.method === "POST") {
        const stored = await CreditProfile.findOne(filter);
        if (!stored) throw new ApiError(409, "Save your profile first");
        const p = personalProfile(stored.data),
          a = analyze(p);
        const snapshot = {
          date: new Date().toISOString().slice(0, 10),
          score: p.score,
          utilization: a.utilization,
          balance: a.balance,
          missedPayments: p.missedPayments,
        };
        await CreditSnapshot.findOneAndUpdate(
          { ...filter, date: snapshot.date },
          { data: snapshot },
          { upsert: true },
        );
        return NextResponse.json(snapshot);
      }
    }
    if (endpoint === "simulations/saved") {
      if (request.method === "GET")
        return NextResponse.json(
          (await SavedScenario.find(filter).limit(20)).map((d) => d.data),
        );
      if (request.method === "POST") {
        const data = z
          .object({ id: z.string().max(100), scenario: scenarioSchema })
          .parse(await body(request));
        await SavedScenario.findOneAndUpdate(
          { ...filter, scenarioId: data.id },
          { data },
          { upsert: true },
        );
        return NextResponse.json(data);
      }
    }
    if (endpoint === "assistant/history") {
      if (request.method === "GET")
        return NextResponse.json(
          (await ChatSession.findOne(filter))?.messages || [],
        );
      if (request.method === "DELETE") {
        await ChatSession.deleteMany(filter);
        return NextResponse.json({ deleted: true });
      }
    }
    if (endpoint === "reminders") {
      if (request.method === "GET")
        return NextResponse.json(
          (await Reminder.find(filter).sort({ date: 1 }).limit(100)).map(
            (d) => ({
              id: d.reminderId,
              title: d.title,
              date: d.date,
              channel: d.channel,
              status: d.status,
            }),
          ),
        );
      const data = await body(request);
      if (request.method === "DELETE") {
        const { id } = z.object({ id: z.string().max(100) }).parse(data);
        await Reminder.deleteOne({ ...filter, reminderId: id });
        return NextResponse.json({ deleted: true });
      }
      if (request.method === "PUT") {
        const r = reminderSchema.parse(data);
        if (r.channel === "email" && (!env.RESEND_API_KEY || !env.EMAIL_FROM))
          throw new ApiError(409, "Email is not configured; choose in-app");
        if (r.date < new Date().toISOString().slice(0, 10))
          throw new ApiError(400, "Choose today or a future date");
        await Reminder.findOneAndUpdate(
          { ...filter, reminderId: r.id },
          {
            title: r.title,
            date: r.date,
            channel: r.channel,
            status: "pending",
          },
          { upsert: true, runValidators: true },
        );
        return NextResponse.json({ ...r, status: "pending" });
      }
    }
    throw new ApiError(404, "Endpoint not found");
  } catch (error) {
    return failure(error);
  }
}
export { route as GET, route as POST, route as PUT, route as DELETE };
