import { z } from "zod";
import { LOAN_TYPE_IDS } from "./loan-rates";
export const CREDIT_THRESHOLDS = {
  utilization: 30,
  enquiries: 3,
  historyYears: 2,
};
const nonnegative = z.number().finite().nonnegative().max(1e10);
export const purchaseCategories = [
  "Groceries",
  "Travel",
  "Electronics",
  "Education",
  "Vehicle",
  "Home",
  "Health",
  "Other",
] as const;
const purchases = z
  .array(
    z.object({
      id: z.string().min(1).max(80),
      category: z.enum(purchaseCategories),
      amount: nonnegative.positive(),
      date: z.string().date(),
    }),
  )
  .max(30)
  .optional();
export const profileSchema = z.object({
  dataSource: z.enum(["synthetic", "manual", "pdf-verified"]).optional(),
  name: z.string().min(1).max(80),
  score: z.number().int().min(300).max(900).nullable(),
  scoreDate: z.string().date(),
  cards: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        limit: nonnegative,
        balance: nonnegative,
        dueDate: z.string().date(),
        minimum: nonnegative,
        purchases,
      }),
    )
    .max(20),
  loans: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        type: z.enum(LOAN_TYPE_IDS).optional(),
        principal: nonnegative,
        rate: nonnegative.max(100),
        months: z.number().int().min(1).max(600),
        emi: nonnegative,
        purchases,
      }),
    )
    .max(20),
  missedPayments: nonnegative.int(),
  overdue: nonnegative,
  enquiries: nonnegative.int(),
  historyYears: nonnegative,
  budget: nonnegative,
  reportingErrors: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;
export type Snapshot = {
  date: string;
  score: number | null;
  utilization: number;
  balance: number;
  missedPayments: number;
};
export type Action = {
  id: string;
  title: string;
  description: string;
  reason: string;
  trigger: string;
  priority: number;
  amount?: number;
  dueDate?: string;
  outcome: string;
  status: "suggested" | "planned" | "completed";
  limitations: string;
};
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(n);
export const demoProfiles: Profile[] = [
  ["Rahul", 680, 50000, 40000, 2, 4, 3, 5000],
  ["Priya", 710, 100000, 20000, 3, 1, 5, 8000],
  ["Arjun", 765, 150000, 25000, 0, 1, 7, 10000],
].map((v) => ({
  name: String(v[0]),
  dataSource: "synthetic" as const,
  score: Number(v[1]),
  scoreDate: "2026-12-01",
  cards: [
    {
      id: "primary",
      name: "Everyday credit card",
      limit: Number(v[2]),
      balance: Number(v[3]),
      minimum: Math.round(Number(v[3]) * 0.05),
      dueDate: "2026-12-25",
    },
  ],
  loans: [
    {
      id: "home",
      name: "Home loan",
      principal: 2500000,
      rate: 9.2,
      months: 180,
      emi: emi(2500000, 9.2, 180),
    },
  ],
  missedPayments: Number(v[4]),
  enquiries: Number(v[5]),
  historyYears: Number(v[6]),
  budget: Number(v[7]),
  overdue: 0,
  reportingErrors: false,
}));
export function analyze(input: Profile) {
  const p = profileSchema.parse(input),
    balance = p.cards.reduce((s, c) => s + c.balance, 0),
    limit = p.cards.reduce((s, c) => s + c.limit, 0),
    utilization = limit ? (balance / limit) * 100 : 0;
  const factor = (
    id: string,
    title: string,
    value: string,
    assessment: string,
    explanation: string,
    trigger: string,
    action: string,
  ) => ({
    id,
    title,
    value,
    assessment,
    explanation,
    trigger,
    action,
    limitations:
      "Application heuristics; bureau scoring weights and future scores are not estimated.",
  });
  return {
    balance,
    limit,
    utilization,
    utilizationKnown: limit > 0,
    cards: p.cards.map((c) => ({
      ...c,
      utilization: c.limit ? (c.balance / c.limit) * 100 : null,
    })),
    factors: [
      factor(
        "utilization",
        "Credit utilization",
        limit ? `${utilization.toFixed(1)}%` : "Unavailable",
        !limit
          ? "Unknown"
          : utilization > CREDIT_THRESHOLDS.utilization
            ? "Needs attention"
            : "Healthy",
        `${money(balance)} outstanding / ${money(limit)} available limit.`,
        "Application target: at or below 30%.",
        "Reduce balances within your budget.",
      ),
      factor(
        "overdue",
        "Active overdue",
        money(p.overdue),
        p.overdue ? "Urgent" : "Healthy",
        "Reported overdue obligations require lender follow-up.",
        "Any active overdue balance.",
        "Address overdue amounts or contact your lender.",
      ),
      factor(
        "upcoming",
        "Upcoming payments",
        String(p.cards.filter((c) => c.minimum > 0).length),
        "Plan ahead",
        "Review the due date of each required payment.",
        "Any card with a required payment.",
        "Reserve funds for required payments separately from extra repayments.",
      ),
      factor(
        "payments",
        "Payment consistency",
        `${p.missedPayments} missed`,
        p.missedPayments || p.overdue ? "Needs attention" : "Healthy",
        "Historical missed payments remain on the reported record.",
        "Any reported missed payment or active overdue.",
        "Keep required payments on time.",
      ),
      factor(
        "enquiries",
        "Recent enquiries",
        String(p.enquiries),
        p.enquiries > CREDIT_THRESHOLDS.enquiries
          ? "Needs attention"
          : "Healthy",
        "Several applications in a short period may affect lender assessment.",
        "Application threshold: more than 3 enquiries.",
        "Avoid unnecessary applications.",
      ),
      factor(
        "history",
        "Credit history",
        `${p.historyYears} years`,
        p.historyYears < CREDIT_THRESHOLDS.historyYears
          ? "Building"
          : "Established",
        "Longer established history helps lenders assess repayment patterns.",
        "Application threshold: less than 2 years.",
        "Monitor accounts and maintain consistent payments.",
      ),
      factor(
        "errors",
        "Reporting accuracy",
        p.reportingErrors ? "Flagged" : "No flags",
        p.reportingErrors ? "Needs review" : "Monitor",
        "Only the reporting institution or bureau can correct a record.",
        "User flags a possible reporting error.",
        "Review and dispute incorrect records with the bureau.",
      ),
    ],
  };
}
export function recommendations(p: Profile): Action[] {
  const a = analyze(p);
  const result: Action[] = [];
  function add(
    id: string,
    title: string,
    reason: string,
    priority: number,
    amount?: number,
    dueDate?: string,
  ) {
    result.push({
      id,
      title,
      description: title,
      reason,
      trigger: reason,
      priority,
      amount,
      dueDate,
      outcome:
        id === "balance"
          ? "Lower outstanding balance and utilization"
          : "Improve account monitoring and payment planning",
      status: "suggested",
      limitations:
        "No guaranteed score increase. Completion records a task, not a payment or bureau correction.",
    });
  }
  if (p.overdue)
    add(
      "overdue",
      "Address overdue obligations",
      `${money(p.overdue)} reported overdue. Contact your lender if unaffordable.`,
      1,
      Math.min(p.overdue, p.budget),
    );
  p.cards
    .filter((c) => c.minimum > 0)
    .forEach((c) =>
      add(
        `payment-${c.id}`,
        `Prepare ${money(c.minimum)} required payment`,
        `${c.name} payment due ${c.dueDate}; required payments are separate from additional budget.`,
        2,
        undefined,
        c.dueDate,
      ),
    );
  if (p.reportingErrors)
    add(
      "error",
      "Review reporting discrepancy",
      "You flagged an inaccurate record.",
      3,
    );
  const available = Math.max(0, p.budget - Math.min(p.overdue, p.budget));
  const highCards = p.cards.filter(
    (c) =>
      c.limit > 0 &&
      (c.balance / c.limit) * 100 > CREDIT_THRESHOLDS.utilization,
  );
  const target = highCards.reduce(
    (sum, c) =>
      sum +
      Math.max(0, c.balance - (c.limit * CREDIT_THRESHOLDS.utilization) / 100),
    0,
  );
  if (available > 0 && target > 0)
    add(
      "balance",
      "Reduce your card balance",
      `${highCards.map((c) => c.name).join(", ")} exceed the application's ${CREDIT_THRESHOLDS.utilization}% per-card target. Aggregate utilization: ${a.utilization.toFixed(1)}%.`,
      4,
      Math.min(available, target),
    );
  if (p.missedPayments)
    add(
      "consistency",
      "Set up payment reminders",
      `${p.missedPayments} historical missed payments.`,
      4,
    );
  if (p.enquiries > CREDIT_THRESHOLDS.enquiries)
    add(
      "enquiries",
      "Pause unnecessary applications",
      `${p.enquiries} recent enquiries.`,
      5,
    );
  add(
    "monitor",
    "Complete a monthly credit check-in",
    "Track actual reported changes over time.",
    6,
  );
  return result;
}
export function simulate(
  p: Profile,
  input: { oneTime: number; monthly: number; spending: number; months: number },
) {
  profileSchema.parse(p);
  const s = z
    .object({
      oneTime: nonnegative,
      monthly: nonnegative,
      spending: nonnegative,
      months: z.number().int().min(1).max(60),
    })
    .parse(input);
  const a = analyze(p);
  const balances = p.cards.map((c) => c.balance);
  function repay(amount: number) {
    for (let i = 0; i < balances.length; i++) {
      const payment = Math.min(amount, balances[i]);
      balances[i] -= payment;
      amount -= payment;
    }
  }
  repay(s.oneTime);
  const timeline = [{ month: 0, balance: balances.reduce((x, y) => x + y, 0) }];
  for (let m = 1; m <= s.months; m++) {
    if (balances.length) balances[0] += s.spending;
    repay(s.monthly);
    timeline.push({ month: m, balance: balances.reduce((x, y) => x + y, 0) });
  }
  const balance = timeline.at(-1)!.balance;
  return {
    before: a.balance,
    balance,
    remaining: balance,
    utilization: a.limit ? (balance / a.limit) * 100 : 0,
    beforeUtilization: a.utilization,
    timeline,
    cards: p.cards.map((c, i) => ({ ...c, balance: balances[i] })),
    assumptions:
      "Hypothetical only. Excludes interest, fees and required payments. New spending occurs before each monthly additional repayment.",
  };
}
export function emi(principal: number, annualRate: number, months: number) {
  nonnegative.parse(principal);
  nonnegative.parse(annualRate);
  z.number().int().min(1).max(600).parse(months);
  const r = annualRate / 1200;
  return r
    ? (principal * r) / -Math.expm1(-months * Math.log1p(r))
    : principal / months;
}
export function loanSavings(input: {
  principal: number;
  currentRate: number;
  alternativeRate: number;
  months: number;
  costs: number;
}) {
  const { principal, currentRate, alternativeRate, months, costs } = input;
  nonnegative.parse(costs);
  const currentEmi = emi(principal, currentRate, months),
    revisedEmi = emi(principal, alternativeRate, months),
    monthlyDifference = currentEmi - revisedEmi,
    interestDifference = monthlyDifference * months;
  return {
    currentEmi,
    revisedEmi,
    monthlyDifference,
    interestDifference,
    netSavings: interestDifference - costs,
    currentInterest: currentEmi * months - principal,
    revisedInterest: revisedEmi * months - principal,
  };
}
export function demoHistory(p: Profile): Snapshot[] {
  return Array.from({ length: 6 }, (_, i) => ({
    date: `2026-${String(i + 7).padStart(2, "0")}-01`,
    score: p.score === null ? null : p.score - (5 - i) * 3,
    utilization: analyze(p).limit
      ? ((analyze(p).balance + (5 - i) * 1000) / analyze(p).limit) * 100
      : 0,
    balance: analyze(p).balance + (5 - i) * 1000,
    missedPayments: p.missedPayments,
  }));
}

// Transparent product rubric, independent of any bureau model or reported score.
export function creditHealth(p: Profile) {
  const cards = p.cards;
  const limit = cards.reduce((sum, c) => sum + c.limit, 0);
  const balance = cards.reduce((sum, c) => sum + c.balance, 0);
  if (cards.some((c) => c.limit <= 0))
    return {
      value: null,
      reason: "Enter a positive limit for each card.",
      parts: [],
    };
  if (!limit && !p.loans.some((l) => l.principal > 0))
    return {
      value: null,
      reason: "Add a card limit or an outstanding loan to calculate.",
      parts: [],
    };
  const parts = [
    {
      label: "No overdue balance",
      points: p.overdue > 0 ? 0 : 25,
      max: 25,
      rule: "25 points when nothing is overdue.",
    },
    {
      label: "Payment history",
      points: Math.max(0, 25 - 5 * p.missedPayments),
      max: 25,
      rule: "Start at 25. Subtract 5 per missed payment, down to zero.",
    },
    {
      label: "Recent enquiries",
      points: Math.max(
        0,
        10 - 2 * Math.max(0, p.enquiries - CREDIT_THRESHOLDS.enquiries),
      ),
      max: 10,
      rule: "Start at 10. Subtract 2 per enquiry beyond three, down to zero.",
    },
    {
      label: "Credit history",
      points: Math.round(
        10 * Math.min(1, p.historyYears / CREDIT_THRESHOLDS.historyYears),
      ),
      max: 10,
      rule: "5 points per year, capped at 10.",
    },
  ];
  if (limit > 0)
    parts.push({
      label: "Card utilization",
      points: Math.round(30 * Math.max(0, 1 - balance / limit)),
      max: 30,
      rule: "30 × the unused share of your total limit, down to zero.",
    });
  const total = parts.reduce((n, x) => n + x.points, 0);
  const possible = parts.reduce((n, x) => n + x.max, 0);
  return { value: Math.round((100 * total) / possible), reason: "", parts };
}
