"use client";
import type { ReactNode } from "react";
import type { Profile } from "@/lib/domain";
import { loanType } from "@/lib/loan-rates";
function detectCardTheme(name: string, index: number) {
  const lower = name.toLowerCase();
  let finish: "emerald" | "slate" | "obsidian" | "amber" = (
    ["emerald", "slate", "obsidian"] as const
  )[index % 3];

  if (lower.includes("amex") || lower.includes("american")) {
    finish = "obsidian";
  } else if (
    lower.includes("hdfc") ||
    lower.includes("regalia") ||
    lower.includes("diners") ||
    lower.includes("sapphire")
  ) {
    finish = "slate";
  } else if (
    lower.includes("icici") ||
    lower.includes("amazon") ||
    lower.includes("gold")
  ) {
    finish = "amber";
  } else if (
    lower.includes("sbi") ||
    lower.includes("axis") ||
    lower.includes("kotak")
  ) {
    finish = "emerald";
  }

  let network = "CREDIT";
  if (lower.includes("visa")) network = "VISA";
  else if (lower.includes("master")) network = "MASTERCARD";
  else if (lower.includes("rupay")) network = "RuPay";
  else if (lower.includes("amex") || lower.includes("american"))
    network = "AMEX";

  return { finish, network };
}

export default function CreditCardPreview({
  card,
  index,
  children,
}: {
  card: Profile["cards"][number];
  index: number;
  children: ReactNode;
}) {
  const { finish, network } = detectCardTheme(card.name, index);
  const used = card.limit > 0 ? (card.balance / card.limit) * 100 : null;
  return (
    <section className={`account-face cc-finish-${finish}`}>
      <header className="cc-top">
        <section className="cc-chip-group" aria-label="Credit card">
          <svg
            className="cc-chip"
            viewBox="0 0 38 28"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="0.75"
              y="0.75"
              width="36.5"
              height="26.5"
              rx="5"
              fill={`url(#chipGrad-${index})`}
              stroke="rgba(255,255,255,0.35)"
              strokeWidth="1.2"
            />
            <path
              d="M12 1v26M26 1v26M1 10h11M1 18h11M26 10h11M26 18h11M12 14h14"
              stroke="rgba(24,24,27,0.32)"
              strokeWidth="1.1"
            />
            <defs>
              <linearGradient
                id={`chipGrad-${index}`}
                x1="0"
                y1="0"
                x2="38"
                y2="28"
              >
                <stop offset="0%" stopColor="#f4e2b8" />
                <stop offset="50%" stopColor="#d8b979" />
                <stop offset="100%" stopColor="#b8934e" />
              </linearGradient>
            </defs>
          </svg>
          <svg
            className="cc-nfc"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6.5 13.5a5 5 0 0 0 0-7M9.5 15.5a8 8 0 0 0 0-11M12.5 17.5a11 11 0 0 0 0-15"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </section>
        <b className="cc-network">{network}</b>
      </header>
      {children}
      <footer className="cc-top">
        <output>
          {used === null ? "Enter a limit" : used.toFixed(1) + "% used"}
        </output>
        {used !== null && (
          <progress
            aria-label="Credit utilization"
            max="100"
            value={Math.min(100, used)}
          />
        )}
      </footer>
    </section>
  );
}

const inr = (n: number) =>
  n > 0
    ? "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n)
    : "—";

/** A read-only card that mirrors whatever is typed in the form beside it. */
export function CardFace({
  card,
  index,
}: {
  card: Profile["cards"][number];
  index: number;
}) {
  const { finish, network } = detectCardTheme(card.name, index);
  const used = card.limit > 0 ? (card.balance / card.limit) * 100 : null;
  const due = card.dueDate
    ? new Date(card.dueDate + "T00:00:00").toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      })
    : "—";
  return (
    <section
      className={`account-face pf-face cc-finish-${finish}`}
      aria-label={`${card.name || "Credit card"} preview`}
    >
      <header className="cc-top">
        <span className="pf-chip-sim" aria-hidden="true" />
        <b className="cc-network">{network}</b>
      </header>
      <p className="pf-face-number" aria-hidden="true">
        •••• •••• •••• ••••
      </p>
      <div>
        <h4 className="pf-face-name">{card.name || "Card nickname"}</h4>
        <dl className="pf-face-stats">
          <div>
            <dt>Limit</dt>
            <dd>{inr(card.limit)}</dd>
          </div>
          <div>
            <dt>Outstanding</dt>
            <dd>{inr(card.balance)}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{due}</dd>
          </div>
        </dl>
      </div>
      <footer className="cc-top">
        <output>
          {used === null ? "Enter a limit" : used.toFixed(1) + "% used"}
        </output>
        {used !== null && (
          <progress
            aria-label="Credit utilization"
            max="100"
            value={Math.min(100, used)}
          />
        )}
      </footer>
    </section>
  );
}

/** The loan equivalent of CardFace. */
export function LoanFace({ loan }: { loan: Profile["loans"][number] }) {
  const type = loanType(loan.type);
  return (
    <section
      className="account-face pf-face cc-finish-slate"
      aria-label={`${loan.name || type.label} preview`}
    >
      <header className="cc-top">
        <span>{type.label}</span>
        <b className="cc-network">LOAN</b>
      </header>
      <p className="pf-face-number" aria-hidden="true">
        {inr(loan.principal)}
      </p>
      <div>
        <h4 className="pf-face-name">{loan.name || "Loan nickname"}</h4>
        <dl className="pf-face-stats">
          <div>
            <dt>Rate</dt>
            <dd>{loan.rate ? loan.rate + "%" : "—"}</dd>
          </div>
          <div>
            <dt>Months left</dt>
            <dd>{loan.months}</dd>
          </div>
          <div>
            <dt>EMI</dt>
            <dd>{inr(loan.emi)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
