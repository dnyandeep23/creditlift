import tips from "./credit-tips.json";
import { CREDIT_THRESHOLDS, type Profile, type Snapshot } from "./domain";

export type Tip = keyof typeof tips;
export function actionTip(id: string): Tip | undefined {
  if (id.startsWith("payment-")) return "payment";
  switch (id) {
    case "overdue":
    case "error":
    case "balance":
    case "consistency":
    case "enquiries":
    case "monitor":
      return id;
  }
}
export function factorTip(id: string, p: Profile): Tip | undefined {
  switch (id) {
    case "utilization":
      if (!p.cards.length) return;
      if (p.cards.some((c) => !c.limit)) return "unknown";
      if (
        p.cards.some(
          (c) => (100 * c.balance) / c.limit > CREDIT_THRESHOLDS.utilization,
        )
      )
        return p.budget > p.overdue ? "balance" : "zeroBudget";
      return;
    case "payments":
      return p.missedPayments ? "consistency" : undefined;
    case "overdue":
      return p.overdue ? "overdue" : undefined;
    case "upcoming":
      return p.cards.some((c) => c.minimum > 0) ? "payment" : undefined;
    case "history":
      return p.historyYears < CREDIT_THRESHOLDS.historyYears
        ? "history"
        : undefined;
    case "enquiries":
      return p.enquiries > CREDIT_THRESHOLDS.enquiries
        ? "enquiries"
        : undefined;
    case "errors":
      return p.reportingErrors ? "error" : undefined;
  }
}
export function progressTip(history: Snapshot[]): Tip {
  const [before, after] = history.slice(-2);
  if (!after) return "baseline";
  return after.balance > before.balance
    ? "progressUp"
    : after.balance < before.balance
      ? "progressDown"
      : "progressFlat";
}
export function simulationTip(
  before: number,
  after: number,
  payment: number,
  available: number,
): Tip {
  if (payment > available) return "budget";
  return before > after ? "falling" : before < after ? "rising" : "flat";
}
export function loanTip(principal: number, netSavings: number): Tip {
  return !principal ? "principal" : netSavings > 0 ? "savings" : "fees";
}
