import { describe, it, expect } from "vitest";
import {
  creditHealth,
  demoProfiles,
  analyze,
  simulate,
  recommendations,
  emi,
  loanSavings,
  profileSchema,
} from "./domain";
describe("financial rules", () => {
  const p = demoProfiles[0];
  it("calculates health without changing a bureau score", () => {
    expect(creditHealth({ ...p, score: null }).value).toBe(64);
    const scenario = simulate(p, {
      oneTime: 5000,
      monthly: 0,
      spending: 0,
      months: 1,
    });
    expect(creditHealth({ ...p, cards: scenario.cards }).value).toBe(67);
    expect(p.score).toBe(680);
  });
  it("handles absent accounts, missing limits and loan-only profiles", () => {
    expect(creditHealth({ ...p, cards: [], loans: [] }).value).toBeNull();
    expect(
      creditHealth({ ...p, cards: [{ ...p.cards[0], limit: 0 }] }).value,
    ).toBeNull();
    expect(creditHealth({ ...p, cards: [] }).value).toBe(83);
  });
  it("bounds the health calculation when balances exceed limits", () => {
    expect(
      creditHealth({
        ...p,
        cards: [{ ...p.cards[0], balance: 90000 }],
        overdue: 1,
        historyYears: 0,
        missedPayments: 20,
        enquiries: 20,
      }).value,
    ).toBe(0);
  });
  it("keeps card and loan purchases separate from reported balances", () => {
    const item = {
      id: "test",
      category: "Home",
      date: "2026-01-01",
      amount: 2500,
    };
    const data = profileSchema.parse({
      ...p,
      cards: [{ ...p.cards[0], purchases: [item] }],
      loans: [{ ...p.loans[0], purchases: [item] }],
    });
    expect(data.cards[0].purchases).toEqual([item]);
    expect(data.loans[0].purchases).toEqual([item]);
    expect(analyze(data).utilization).toBe(analyze(p).utilization);
    expect(
      profileSchema.safeParse({
        ...p,
        cards: [{ ...p.cards[0], purchases: [{ ...item, amount: -1 }] }],
      }).success,
    ).toBe(false);
  });
  it("calculates aggregate utilization", () =>
    expect(
      analyze({
        ...p,
        cards: [
          ...p.cards,
          { ...p.cards[0], id: "second", limit: 50000, balance: 10000 },
        ],
      }).utilization,
    ).toBe(50));
  it("handles zero limits and over limit", () => {
    expect(analyze({ ...p, cards: [] }).utilization).toBe(0);
    expect(
      analyze({ ...p, cards: [{ ...p.cards[0], balance: 60000 }] }).utilization,
    ).toBe(120);
  });
  it("rejects negative and nonfinite inputs", () => {
    expect(() => profileSchema.parse({ ...p, budget: -1 })).toThrow();
    expect(() => emi(Infinity, 1, 12)).toThrow();
  });
  it("bounds repayments and keeps profiles unchanged", () => {
    expect(
      simulate(p, { oneTime: 5000, monthly: 0, spending: 0, months: 1 })
        .utilization,
    ).toBe(70);
    expect(
      simulate(p, { oneTime: 100000, monthly: 100, spending: 0, months: 1 })
        .balance,
    ).toBe(0);
    expect(p.cards[0].balance).toBe(40000);
  });
  it("respects zero budget and overdue priority", () => {
    expect(
      recommendations({ ...p, budget: 0 }).find((x) => x.id === "balance"),
    ).toBeUndefined();
    const actions = recommendations({ ...p, overdue: 10000 });
    expect(actions[0].priority).toBe(1);
    expect(
      actions.filter((x) => x.amount).reduce((s, x) => s + (x.amount ?? 0), 0),
    ).toBeLessThanOrEqual(p.budget);
  });
  it("handles interest and switching costs", () => {
    expect(emi(12000, 0, 12)).toBe(1000);
    expect(emi(100000, 12, 12)).toBeCloseTo(8884.88, 2);
    const s = loanSavings({
      principal: 100000,
      currentRate: 12,
      alternativeRate: 10,
      months: 12,
      costs: 500,
    });
    expect(s.netSavings).toBeCloseTo(s.monthlyDifference * 12 - 500);
  });
});
describe("profile integrity and allocation", () => {
  const p = demoProfiles[0];
  it("derives consistent synthetic history and loan EMI", () => {
    expect(p.loans[0].emi).toBe(emi(2500000, 9.2, 180));
  });
  it("detects an individual stressed card with healthy aggregate usage", () => {
    const profile = {
      ...p,
      cards: [
        { ...p.cards[0], limit: 10000, balance: 8000 },
        { ...p.cards[0], id: "two", limit: 100000, balance: 0 },
      ],
    };
    expect(analyze(profile).utilization).toBeLessThan(30);
    expect(
      recommendations(profile).find((a) => a.id === "balance")?.amount,
    ).toBe(5000);
  });
  it("does not suggest a zero-value additional repayment", () => {
    expect(
      recommendations({ ...p, overdue: 10000, budget: 1000 }).find(
        (a) => a.id === "balance",
      ),
    ).toBeUndefined();
  });
  it("reports missing limits explicitly", () => {
    expect(analyze({ ...p, cards: [] }).utilizationKnown).toBe(false);
  });
  it("rejects malformed dates and negative simulation values", () => {
    expect(() =>
      profileSchema.parse({ ...p, scoreDate: "tomorrow" }),
    ).toThrow();
    expect(() =>
      simulate(p, { oneTime: -1, monthly: 0, spending: 0, months: 1 }),
    ).toThrow();
    expect(() =>
      loanSavings({
        principal: 1,
        currentRate: 1,
        alternativeRate: 0,
        months: 12,
        costs: -1,
      }),
    ).toThrow();
  });
  it("orders obligations before discrepancies and extra repayments", () => {
    const list = recommendations({ ...p, reportingErrors: true, overdue: 1 });
    expect(list.map((a) => a.priority)).toEqual(
      [...list.map((a) => a.priority)].sort((a, b) => a - b),
    );
  });
});

describe("stable small-interest calculations", () => {
  it("stays finite as the annual rate approaches zero", () => {
    expect(emi(12000, 1e-15, 12)).toBeCloseTo(1000, 7);
  });
});
