import { NextResponse } from "next/server";
import { auth } from "./auth";
import { env } from "./env";
import { allowed } from "./rate-limit";
import {
  ACCESS_COOKIE,
  parseCookieHeader,
  validateActiveAccessToken,
} from "./jwt";
import { ZodError } from "zod";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function identity(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  // Next normalizes a loopback URL to localhost. Retain the actual browser
  // host for the origin check, without trusting arbitrary forwarded hosts.
  const loopback = "127.0.0.1" + (url.port ? ":" + url.port : "");
  if (url.hostname === "localhost" && request.headers.get("host") === loopback)
    url.hostname = "127.0.0.1";
  if (
    !["GET", "HEAD"].includes(request.method) &&
    origin &&
    origin !== url.origin
  )
    throw new ApiError(403, "Cross-origin changes are not allowed");

  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : undefined;
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const rawAccessToken = bearerToken || cookies[ACCESS_COOKIE];

  let authMode: "user" | "demo" | null = null;
  let userId: string | null = null;
  let email: string | null = null;
  let name: string | null = null;
  let sessionId: string | null = null;
  let viaJwt = false;

  if (rawAccessToken && env.AUTH_SECRET) {
    const payload = await validateActiveAccessToken(rawAccessToken);
    if (payload) {
      authMode = payload.authMode;
      userId = payload.sub;
      email = payload.email ?? null;
      name = payload.name ?? null;
      sessionId = payload.sid;
      viaJwt = true;
    }
  }

  if (!userId) {
    const session = env.AUTH_SECRET ? await auth() : null;
    if (session?.user?.id) {
      authMode = session.authMode === "demo" ? "demo" : "user";
      userId = session.user.id;
      email = session.user.email || null;
      name = session.user.name || null;
    }
  }

  const demo = authMode === "demo";
  if (!userId || !authMode || (demo && env.DEMO_MODE !== "true"))
    throw new ApiError(401, "Please sign in");
  const expected = request.headers.get("x-creditlift-mode");
  if (expected && expected !== authMode)
    throw new ApiError(409, "Session changed. Reload this page.");
  const key =
    userId ||
    request.headers.get("x-forwarded-for")?.split(",")[0] ||
    "local-demo";
  if (!(await allowed(key)))
    throw new ApiError(429, "Too many requests. Please wait a minute.");
  return {
    userId,
    email,
    name,
    demo,
    authMode,
    sessionId,
    viaJwt,
  };
}
export function failure(error: unknown) {
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        error: "Please check the supplied values",
        issues: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 },
    );
  if (error instanceof ApiError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  return NextResponse.json(
    { error: "The service could not complete this request. Please try again." },
    { status: 503 },
  );
}
