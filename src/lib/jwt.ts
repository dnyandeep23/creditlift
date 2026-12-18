import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import { env } from "./env";
import { connect, User, AuthSession } from "@/models";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const DEMO_USER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days in MongoDB
export const ACCESS_COOKIE = "creditlift_access_token";
export const REFRESH_COOKIE = "creditlift_refresh_token";

export type JwtPayload = {
  sub: string;
  authMode: "user" | "demo";
  type: "access" | "refresh";
  jti: string;
  sid: string;
  name?: string | null;
  email?: string | null;
  iat: number;
  exp: number;
};

function getSecret(): string {
  const secret = env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for JWT signing");
  return secret;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function unb64url(input: string): Buffer {
  const pad = (4 - (input.length % 4)) % 4;
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(pad);
  return Buffer.from(base64, "base64");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signJwt(
  claims: Omit<JwtPayload, "iat" | "exp">,
  ttlSeconds: number,
  secret = getSecret(),
): string {
  const now = Math.floor(Date.now() / 1000);
  const full: JwtPayload = {
    ...claims,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(full));
  const data = `${header}.${body}`;
  const sig = b64url(
    crypto.createHmac("sha256", secret).update(data).digest(),
  );
  return `${data}.${sig}`;
}

export function verifyJwt(
  token: string,
  expectedType: "access" | "refresh",
  secret = getSecret(),
): JwtPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = b64url(
      crypto.createHmac("sha256", secret).update(`${header}.${body}`).digest(),
    );
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(unb64url(body).toString("utf8")) as JwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      payload.type !== expectedType ||
      !payload.sub ||
      !payload.sid ||
      !payload.jti ||
      typeof payload.exp !== "number" ||
      payload.exp <= now
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function parseCookieHeader(
  cookieHeader: string | null,
): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export async function issueTokenPair({
  userId,
  authMode,
  name,
  email,
  existingSessionId,
}: {
  userId: string;
  authMode: "user" | "demo";
  name?: string | null;
  email?: string | null;
  existingSessionId?: string;
}) {
  const sessionId = existingSessionId || crypto.randomUUID();
  const accessJti = crypto.randomUUID();
  const refreshJti = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  const accessToken = signJwt(
    {
      sub: userId,
      authMode,
      type: "access",
      jti: accessJti,
      sid: sessionId,
      name: name ?? null,
      email: email ?? null,
    },
    ACCESS_TOKEN_TTL_SECONDS,
  );

  const refreshToken = signJwt(
    {
      sub: userId,
      authMode,
      type: "refresh",
      jti: refreshJti,
      sid: sessionId,
      name: name ?? null,
      email: email ?? null,
    },
    REFRESH_TOKEN_TTL_SECONDS,
  );

  if (env.MONGODB_URI) {
    await connect();
    await User.findOneAndUpdate(
      { userId },
      {
        $set: {
          name: name ?? (authMode === "demo" ? userId.replace(/^demo:/, "") : null),
          email: email ?? null,
          authMode,
          lastLoginAt: now,
          ...(authMode === "demo"
            ? { expiresAt: new Date(now.getTime() + DEMO_USER_TTL_MS) }
            : {}),
        },
        ...(authMode !== "demo" ? { $unset: { expiresAt: "" } } : {}),
      },
      { upsert: true },
    );

    await AuthSession.findOneAndUpdate(
      { sessionId },
      {
        $set: {
          userId,
          authMode,
          accessJti,
          refreshHash: hashToken(refreshToken),
          lastRefreshedAt: now,
          revokedAt: null,
          expiresAt,
        },
      },
      { upsert: true },
    );
  }

  return {
    accessToken,
    refreshToken,
    sessionId,
    accessJti,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  };
}

export async function refreshTokenPair(refreshToken: string) {
  const payload = verifyJwt(refreshToken, "refresh");
  if (!payload) return null;

  if (env.MONGODB_URI) {
    await connect();
    const session = await AuthSession.findOne({ sessionId: payload.sid });
    if (
      !session ||
      session.revokedAt ||
      session.refreshHash !== hashToken(refreshToken) ||
      session.expiresAt <= new Date()
    ) {
      return null;
    }
  }

  return issueTokenPair({
    userId: payload.sub,
    authMode: payload.authMode,
    name: payload.name ?? null,
    email: payload.email ?? null,
    existingSessionId: payload.sid,
  });
}

export async function validateActiveAccessToken(
  token: string,
): Promise<JwtPayload | null> {
  const payload = verifyJwt(token, "access");
  if (!payload) return null;
  if (env.MONGODB_URI) {
    await connect();
    const session = await AuthSession.findOne({ sessionId: payload.sid });
    if (
      !session ||
      session.revokedAt ||
      session.accessJti !== payload.jti ||
      session.expiresAt <= new Date()
    ) {
      return null;
    }
  }
  return payload;
}

export async function revokeSession(sessionId: string) {
  if (!env.MONGODB_URI || !sessionId) return;
  await connect();
  await AuthSession.updateOne(
    { sessionId },
    { $set: { revokedAt: new Date() } },
  );
}

export function setJwtCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken: string,
) {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  });
  response.cookies.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: REFRESH_TOKEN_TTL_SECONDS,
  });
}

export function clearJwtCookies(response: NextResponse) {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ACCESS_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
  response.cookies.set(REFRESH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure,
    maxAge: 0,
  });
}
