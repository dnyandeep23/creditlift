import { describe, it, expect, vi } from "vitest";
vi.mock("./env", () => ({ env: {} }));
import { runTool, respond, type AssistantContext } from "./assistant";
import { demoProfiles } from "./domain";
const context = (index = 0): AssistantContext => ({
  profile: structuredClone(demoProfiles[index]),
  actions: [],
  history: [],
  page: "Overview",
});
describe("controlled assistant tools", () => {
  it("rejects unknown tools and invalid arguments", () => {
    const ctx = context();
    expect(() => runTool("deleteAll", {}, ctx)).toThrow();
    expect(() => runTool("simulateRepayment", { amount: -5 }, ctx)).toThrow();
    expect(() =>
      runTool("calculateLoanSavings", { principal: 1 }, ctx),
    ).toThrow();
  });
  it("calculates from current context and never mutates it", () => {
    const ctx = context();
    const before = structuredClone(ctx);
    expect(runTool("simulateRepayment", { amount: 5000 }, ctx)).toMatchObject({
      balance: 35000,
      utilization: 70,
    });
    expect(ctx).toEqual(before);
  });
  it("rejects unaffordable action proposals", () => {
    expect(() =>
      runTool("proposeAction", { title: "Repay", amount: 5001 }, context()),
    ).toThrow();
  });
  it("returns proposal only without adding an action", () => {
    const ctx = context();
    expect(
      runTool("proposeAction", { title: "Repay", amount: 5000 }, ctx),
    ).toMatchObject({ kind: "action", action: { amount: 5000 } });
    expect(ctx.actions).toHaveLength(0);
  });
  it("filters completed actions within supplied context", () => {
    expect(runTool("getPendingActions", {}, context())).toEqual([]);
  });
  it("uses clearly labelled contextual fallback without credentials", async () => {
    const rahul = await respond("Explain utilization", context(0), []);
    const priya = await respond("Explain utilization", context(1), []);
    expect(rahul.mode).toBe("Deterministic fallback");
    expect(rahul.text).toContain("80.0%");
    expect(priya.text).toContain("20.0%");
    expect(priya.text).not.toContain("80.0%");
  });
  it("fallback repayment proposals remain affordable and unsaved", async () => {
    const ctx = context();
    const result = await respond("add 9000 repayment", ctx, []);
    expect(result.proposal).toMatchObject({
      kind: "action",
      action: { amount: 5000 },
    });
    expect(ctx.actions).toHaveLength(0);
  });
});
describe("assistant missing data and scenarios", () => {
  it("labels unavailable utilization instead of a fabricated zero ratio", async () => {
    const ctx = context();
    ctx.profile.cards = [];
    const result = await respond("Explain utilization", ctx, []);
    expect(result.text).toContain("unavailable");
    expect(result.text).not.toContain("÷");
  });
  it("uses the selected simulation values", async () => {
    const ctx = context();
    ctx.scenario = { oneTime: 5000, monthly: 1000, spending: 0, months: 2 };
    const result = await respond("Explain this scenario", ctx, []);
    expect(result.text).toContain("33,000");
    expect(result.text).toContain("66.0%");
  });
});
