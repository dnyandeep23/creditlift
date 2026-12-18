import { describe, it, expect, vi, beforeEach } from "vitest";

const state = vi.hoisted(() => ({
  env: {
    AUTH_SECRET: "test-jwt-secret-32-chars-minimum-ok",
    MONGODB_URI: undefined as string | undefined,
    DEMO_MODE: "true",
  },
}));

vi.mock("./env", () => ({ env: state.env }));
vi.mock("@/models", () => ({
  connect: vi.fn(),
  User: { findOneAndUpdate: vi.fn() },
  AuthSession: {
    findOneAndUpdate: vi.fn(),
    findOne: vi.fn(),
    updateOne: vi.fn(),
  },
}));

import {
  signJwt,
  verifyJwt,
  issueTokenPair,
  refreshTokenPair,
  validateActiveAccessToken,
  hashToken,
} from "./jwt";

beforeEach(() => {
  state.env.AUTH_SECRET = "test-jwt-secret-32-chars-minimum-ok";
  state.env.MONGODB_URI = undefined;
});

describe("JWT active and refresh token lifecycle", () => {
  it("signs and verifies access and refresh tokens with strict type checking", () => {
    const access = signJwt(
      {
        sub: "demo:Priya",
        authMode: "demo",
        type: "access",
        jti: "jti-1",
        sid: "sid-1",
        name: "Priya",
      },
      900,
    );
    const verified = verifyJwt(access, "access");
    expect(verified).toMatchObject({
      sub: "demo:Priya",
      authMode: "demo",
      type: "access",
      jti: "jti-1",
      sid: "sid-1",
    });
    expect(verifyJwt(access, "refresh")).toBeNull();
  });

  it("rejects tampered or expired tokens", () => {
    const expired = signJwt(
      {
        sub: "google:123",
        authMode: "user",
        type: "access",
        jti: "jti-exp",
        sid: "sid-exp",
      },
      -10,
    );
    expect(verifyJwt(expired, "access")).toBeNull();

    const valid = signJwt(
      {
        sub: "google:123",
        authMode: "user",
        type: "access",
        jti: "jti-ok",
        sid: "sid-ok",
      },
      600,
    );
    const tampered = valid.slice(0, -4) + "xxxx";
    expect(verifyJwt(tampered, "access")).toBeNull();
  });

  it("issues and rotates active + refresh token pairs for demo and regular users", async () => {
    const issued = await issueTokenPair({
      userId: "demo:Priya",
      authMode: "demo",
      name: "Priya",
    });
    expect(issued.accessToken).toBeTruthy();
    expect(issued.refreshToken).toBeTruthy();
    expect(issued.expiresIn).toBe(900);

    const activePayload = await validateActiveAccessToken(issued.accessToken);
    expect(activePayload?.sub).toBe("demo:Priya");
    expect(activePayload?.authMode).toBe("demo");

    const rotated = await refreshTokenPair(issued.refreshToken);
    expect(rotated).not.toBeNull();
    expect(rotated?.sessionId).toBe(issued.sessionId);
    expect(rotated?.accessJti).not.toBe(issued.accessJti);
    expect(hashToken(issued.refreshToken)).not.toBe(issued.refreshToken);
  });
});
