/**
 * Indicative loan rates.
 *
 * RBI sets the policy repo rate, not what your lender charges. Most new
 * retail loans are priced as repo rate + the lender's spread, so the default
 * shown for each loan type is the repo rate plus a typical spread. It is a
 * starting point to edit, never an offer. Update RBI_REPO when the MPC meets.
 */
export const RBI_REPO = {
  rate: 6.0,
  asOf: "4 Dec 2026",
  source: "RBI Monetary Policy Committee, 4 Dec 2026",
} as const;

export const LOAN_TYPE_IDS = [
  "home",
  "car",
  "two-wheeler",
  "education",
  "personal",
  "gold",
  "business",
  "property",
  "other",
] as const;
export type LoanTypeId = (typeof LOAN_TYPE_IDS)[number];

export const LOAN_TYPES: ReadonlyArray<{
  id: LoanTypeId;
  label: string;
  spread: number;
  months: number;
  icon: string;
}> = [
  { id: "home", label: "Home loan", spread: 2.5, months: 240, icon: "house" },
  { id: "car", label: "Car loan", spread: 3, months: 60, icon: "car" },
  {
    id: "two-wheeler",
    label: "Two-wheeler",
    spread: 6,
    months: 36,
    icon: "motorcycle",
  },
  {
    id: "education",
    label: "Education loan",
    spread: 3,
    months: 84,
    icon: "graduation-cap",
  },
  { id: "personal", label: "Personal loan", spread: 6, months: 36, icon: "user" },
  { id: "gold", label: "Gold loan", spread: 3, months: 12, icon: "coins" },
  {
    id: "business",
    label: "Business loan",
    spread: 4.5,
    months: 60,
    icon: "storefront",
  },
  {
    id: "property",
    label: "Loan against property",
    spread: 3.5,
    months: 120,
    icon: "buildings",
  },
  {
    id: "other",
    label: "Other loan",
    spread: 5,
    months: 24,
    icon: "dots-three-circle",
  },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export function loanType(id: LoanTypeId | undefined) {
  return LOAN_TYPES.find((t) => t.id === id) ?? LOAN_TYPES[LOAN_TYPES.length - 1];
}

export function defaultRate(id: LoanTypeId | undefined): number {
  return round2(RBI_REPO.rate + loanType(id).spread);
}

/** The default rate followed by a few lower rates a borrower could ask for. */
export function rateOptions(id: LoanTypeId | undefined) {
  const base = defaultRate(id);
  return [0, 0.25, 0.5, 0.75, 1]
    .map((cut) => ({ cut, rate: round2(base - cut) }))
    .filter((o) => o.rate >= 1);
}
