import { describe, it, expect, vi, beforeEach } from "vitest";
const state = vi.hoisted(() => ({
  env: { AUTH_SECRET: undefined as string | undefined, DEMO_MODE: "true" },
  auth: vi.fn(),
  allowed: vi.fn(),
}));
vi.mock("./env", () => ({ env: state.env }));
vi.mock("./auth", () => ({ auth: state.auth }));
vi.mock("./rate-limit", () => ({ allowed: state.allowed }));
import { identity, failure, ApiError } from "./api";
import { z } from "zod";
beforeEach(() => {
  state.env.AUTH_SECRET = undefined;
  state.env.DEMO_MODE = "true";
  state.auth.mockReset();
  state.allowed.mockReset().mockResolvedValue(true);
});
describe("API identity boundary", () => {
  it("checks the exact loopback host and port after Next URL normalization", async () => {
    const request = (origin: string) =>
      new Request("http://localhost:3497/api/profile", {
        method: "PUT",
        headers: { host: "127.0.0.1:3497", origin },
      });
    await expect(
      identity(request("http://127.0.0.1:3497")),
    ).rejects.toMatchObject({ status: 401 });
    for (const origin of [
      "http://127.0.0.1:3498",
      "http://localhost:3497",
      "https://other.test",
    ])
      await expect(identity(request(origin))).rejects.toMatchObject({
        status: 403,
      });
  });
  it("rejects cross-origin mutation", async () => {
    await expect(
      identity(
        new Request("http://localhost/api/profile", {
          method: "PUT",
          headers: { origin: "https://other.test" },
        }),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("requires authentication with demo disabled", async () => {
    state.env.DEMO_MODE = "false";
    await expect(
      identity(new Request("http://localhost/api/profile")),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("gets owner only from verified session", async () => {
    state.env.AUTH_SECRET = "configured";
    state.auth.mockResolvedValue({ authMode: "user", user: { id: "owner" } });
    const result = await identity(
      new Request("http://localhost/api/profile", {
        headers: { "x-user-id": "attacker" },
      }),
    );
    expect(result.userId).toBe("owner");
    expect(result.demo).toBe(false);
  });
  it("enforces rate limiting", async () => {
    state.env.AUTH_SECRET = "test";
    state.auth.mockResolvedValue({
      authMode: "demo",
      user: { id: "demo:Priya" },
    });
    state.allowed.mockResolvedValue(false);
    await expect(
      identity(new Request("http://localhost/api/profile")),
    ).rejects.toMatchObject({ status: 429 });
  });
  it("returns safe generic errors and validation failures", async () => {
    const safe = failure(new Error("private secret"));
    expect(safe.status).toBe(503);
    expect(await safe.text()).not.toContain("private secret");
    const parsed = z.number().safeParse("bad");
    if (!parsed.success) expect(failure(parsed.error).status).toBe(400);
    expect(failure(new ApiError(401, "Please sign in")).status).toBe(401);
  });
});

it("does not grant guests access just because demo mode is available", async () => {
  await expect(
    identity(new Request("http://localhost/api/config")),
  ).rejects.toMatchObject({ status: 401 });
});
it("isolates demo subjects from Google user storage and rejects stale clients after switching", async () => {
  state.env.AUTH_SECRET = "test";
  state.auth.mockResolvedValue({
    authMode: "demo",
    user: { id: "demo:Priya" },
  });
  const request = new Request("http://localhost/api/profile", {
    headers: { "x-creditlift-mode": "demo" },
  });
  expect(await identity(request)).toMatchObject({
    demo: true,
    userId: "demo:Priya",
  });
  state.auth.mockResolvedValue({
    authMode: "user",
    user: { id: "google:own" },
  });
  await expect(identity(request)).rejects.toMatchObject({ status: 409 });
  expect(await identity(new Request(request.url))).toMatchObject({
    demo: false,
    userId: "google:own",
  });
});
