import { it, expect } from "vitest";
import {
  actionTip,
  factorTip,
  progressTip,
  simulationTip,
  loanTip,
} from "./tips";
import { demoProfiles, demoHistory } from "./domain";
import tips from "./credit-tips.json";
it("matches recommendations by type without exposing card labels", () => {
  expect(actionTip("payment-sample")).toBe("payment");
  expect(actionTip("arbitrary")).toBeUndefined();
  expect(factorTip("utilization", demoProfiles[0])).toBe("balance");
  expect(factorTip("utilization", { ...demoProfiles[0], budget: 0 })).toBe(
    "zeroBudget",
  );
  expect(factorTip("utilization", demoProfiles[1])).toBeUndefined();
});
it("uses the remaining budget ahead of simulated changes", () => {
  expect(simulationTip(40000, 35000, 5000, 3000)).toBe("budget");
  expect(simulationTip(40000, 35000, 5000, 5000)).toBe("falling");
  expect(simulationTip(40000, 42000, 0, 0)).toBe("rising");
});
it("separates loan costs and reported history from hypothetical changes", () => {
  expect(loanTip(0, 0)).toBe("principal");
  expect(loanTip(10000, -12)).toBe("fees");
  expect(loanTip(10000, 120)).toBe("savings");
  expect(progressTip([])).toBe("baseline");
  const last = demoHistory(demoProfiles[0]).at(-1)!;
  expect(progressTip([last, { ...last, balance: last.balance + 1 }])).toBe(
    "progressUp",
  );
});
it("keeps the advice library free of numerical claims and guarantees", () => {
  for (const text of Object.values(tips))
    expect(text).not.toMatch(/[0-9₹$%]|guarantee|will improve your score/i);
});
