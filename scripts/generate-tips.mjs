// Run with node --env-file=.env.local scripts/generate-tips.mjs.
// Only static fictional situations go to Gemini. Review the output before shipping.
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { writeFile } from "node:fs/promises";
const situations = {
  overdue:
    "An overdue bill. Confirm the amount and discuss options with the lender if unaffordable.",
  payment:
    "Upcoming required payment. Reserve funds separately from extra repayment money.",
  error:
    "Possible report discrepancy. Verify and dispute with the lender or bureau.",
  balance:
    "High revolving utilization. Explain a practical way to reduce balances within the extra budget.",
  consistency:
    "Previous missed payments. Suggest a practical reminder routine.",
  enquiries: "Several recent enquiries. Avoid unnecessary applications.",
  monitor: "Monthly credit check-in. What to compare.",
  history:
    "Short credit history. Build consistency without taking unnecessary debt.",
  unknown: "Missing card limit. Find the correct value on a statement.",
  budget:
    "Simulated extra payments exceed available budget. Adjust the scenario.",
  rising:
    "Simulated balance increases with new spending. Suggest changing spending.",
  falling: "Simulated balance falls. Mention fees and interest excluded.",
  flat: "Simulated balance stays the same. Review new spending and payment timing.",
  baseline: "Not enough monthly check-ins to compare.",
  progressDown:
    "Reported outstanding balance fell. Verify what changed without inferring cause.",
  progressUp:
    "Reported balance increased. Compare statements and check for fees.",
  progressFlat: "Reported balance unchanged. Compare purchases and repayments.",
  fees: "Loan switching costs eliminate hypothetical interest savings.",
  savings:
    "Loan comparison shows estimated net savings. Check written fees before deciding.",
  principal:
    "Enter remaining principal and term to compare loans, not original principal.",
  zeroBudget:
    "High utilization and no extra repayment budget. Prioritize required payments without extra debt.",
};
const schema = z
  .object(
    Object.fromEntries(
      Object.keys(situations).map((key) => [
        key,
        z
          .string()
          .trim()
          .min(15)
          .max(185)
          .refine(
            (t) =>
              !/[0-9₹$%]|https?:|guarantee|score increase|\\b(?:PAN|Aadhaar|OTP|CVV|password)\\b/i.test(
                t,
              ),
          ),
      ]),
    ),
  )
  .strict();
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { timeout: 30000 },
});
try {
  const result = await ai.models.generateContent({
    model: process.env.TIPS_MODEL || "gemini-3.1-flash-lite",
    contents: JSON.stringify(situations),
    config: {
      systemInstruction:
        "Write one specific actionable tip per fictional situation for an Indian credit education app. Plain English, under 22 words each. Address the reader directly. No digits, forecasts, guarantees, identifiers, invented personal facts, promotions or links. Use credit enquiries, not inquiries. Never promise a score change. Do not recommend keeping accounts open or paying one debt before mandatory payments. Return the supplied keys.",
      temperature: 0.3,
      maxOutputTokens: 4800,
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        properties: Object.fromEntries(
          Object.keys(situations).map((k) => [k, { type: "string" }]),
        ),
        required: Object.keys(situations),
        additionalProperties: false,
      },
    },
  });
  const tips = schema.parse(JSON.parse(result.text));
  await writeFile(
    new URL("../src/lib/credit-tips.json", import.meta.url),
    JSON.stringify(tips, null, 2) + "\n",
  );
  console.log("Generated", Object.keys(tips).length, "tips.");
} catch (error) {
  console.error(
    error.status ?? error.name,
    error.issues?.map((i) => i.path),
  );
  process.exitCode = 1;
}
