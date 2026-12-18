export const knowledge = [
  {
    keywords: /utili|balance|repay/i,
    title: "Keep balances manageable",
    text: "High revolving balances can affect credit health. Paying down debt can reduce utilization. CreditLift’s 30% reference is an application heuristic, not a bureau scoring formula.",
    url: "https://www.cibil.com/blog/all-you-need-to-know-about-cibil-score",
  },
  {
    keywords: /miss|payment|due|priorit/i,
    title: "Pay obligations on time",
    text: "Late payments can affect credit health. Historical late payments are not erased by completing an action in this application.",
    url: "https://www.cibil.com/blog/all-you-need-to-know-about-cibil-score",
  },
  {
    keywords: /error|incorrect|disput/i,
    title: "Review reporting errors",
    text: "Verify the account and raise a dispute through the bureau and lender. Do not dispute accurate information simply to improve a score.",
    url: "https://www.cibil.com/consumer-dispute-resolution",
  },
  {
    keywords: /loan|rate|saving/i,
    title: "Compare equivalent loans",
    text: "Rates depend on lender assessment. Compare the same outstanding principal and remaining tenure, including switching costs. Estimates are not offers.",
    url: "https://www.sure.financial/",
  },
];
export function retrieve(question: string) {
  return knowledge
    .filter((k) => k.keywords.test(question))
    .slice(0, 2)
    .map(({ title, text, url }) => ({ title, text, url }));
}
