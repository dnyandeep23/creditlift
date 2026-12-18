"use client";
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { emi, type Profile } from "@/lib/domain";
import { I, NumberField } from "@/components/ui";
import { CardFace, LoanFace } from "@/components/credit-card-preview";
import {
  LOAN_TYPES,
  RBI_REPO,
  defaultRate,
  loanType,
  rateOptions,
  type LoanTypeId,
} from "@/lib/loan-rates";
import { formatNumber } from "@/lib/format";
import HealthScore from "./health-score";
import PurchasesEditor from "./purchases-editor";
import "./profile.css";

type Card = Profile["cards"][number];
type Loan = Profile["loans"][number];
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const inr = (n: number) => "₹" + formatNumber(n, 0);

const steps = [
  {
    label: "About you",
    icon: "user-circle",
    title: "Let’s start with you",
    lede: "Your name and, if you have one, the score from your latest credit report.",
  },
  {
    label: "Credit history",
    icon: "clock-counter-clockwise",
    title: "How has your credit behaved?",
    lede: "These details come from your credit report. Approximate numbers are fine; you can edit them later.",
  },
  {
    label: "Budget",
    icon: "wallet",
    title: "What can you put toward repayments?",
    lede: "Required payments always come first. This is the extra amount you could add each month.",
  },
  {
    label: "Cards",
    icon: "credit-card",
    title: "Add your credit cards",
    lede: "Type the details on the right and watch your card update. Never enter the card number.",
  },
  {
    label: "Loans",
    icon: "bank",
    title: "Add your loans",
    lede: "Pick a loan type and we’ll suggest a starting interest rate. Change it to match your statement.",
  },
  {
    label: "Review",
    icon: "check-circle",
    title: "Review and save",
    lede: "Check the summary. You can come back and edit any step at any time.",
  },
] as const;

export default function ProfileWizard({
  demo,
  editing,
  setEditing,
  saveProfile,
  busy,
  importNotice,
  uploadRef,
  importPdf,
  error,
  onCancel,
}: {
  demo: boolean;
  editing: Profile;
  setEditing: Dispatch<SetStateAction<Profile>>;
  saveProfile: () => Promise<void>;
  busy: boolean;
  importNotice: string;
  uploadRef: RefObject<HTMLInputElement | null>;
  importPdf: (f?: File) => Promise<void>;
  error: string;
  onCancel: () => void;
}) {
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [problem, setProblem] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const last = steps.length - 1;
  const copy = steps[step];

  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);

  const updateCard = (i: number, change: Partial<Card>) =>
    setEditing((s) => ({
      ...s,
      cards: s.cards.map((c, j) => (j === i ? { ...c, ...change } : c)),
    }));
  const updateLoan = (i: number, change: Partial<Loan>) =>
    setEditing((s) => ({
      ...s,
      loans: s.loans.map((l, j) => (j === i ? { ...l, ...change } : l)),
    }));

  function pickType(i: number, id: LoanTypeId) {
    setEditing((s) => ({
      ...s,
      loans: s.loans.map((l, j) => {
        if (j !== i) return l;
        const previous = loanType(l.type);
        const next = loanType(id);
        const rateUntouched =
          l.rate === 0 || (l.type !== undefined && l.rate === defaultRate(l.type));
        const nameUntouched =
          !l.name.trim() || l.name === "Loan" || l.name === previous.label;
        const tenureUntouched = l.principal === 0 && l.emi === 0;
        return {
          ...l,
          type: id,
          rate: rateUntouched ? defaultRate(id) : l.rate,
          name: nameUntouched ? next.label : l.name,
          months: tenureUntouched ? next.months : l.months,
        };
      }),
    }));
  }

  function check(index: number): string {
    const e = editing;
    if (index === 0) {
      if (!e.name.trim()) return "Add the name you’d like to see on your dashboard.";
      if (!e.scoreDate || e.scoreDate > today())
        return "The score reporting date can’t be in the future.";
      if (e.score !== null && (e.score < 300 || e.score > 900))
        return "A credit score is between 300 and 900. Leave it blank if you don’t have one.";
    }
    if (index === 3) {
      for (const [i, c] of e.cards.entries()) {
        if (!c.name.trim()) return `Give card ${i + 1} a nickname.`;
        if (!c.dueDate) return `Choose a payment due date for card ${i + 1}.`;
        if ((c.purchases ?? []).some((p) => p.amount <= 0))
          return `Enter an amount for every purchase on card ${i + 1}.`;
      }
    }
    if (index === 4) {
      for (const [i, l] of e.loans.entries()) {
        if (!l.name.trim()) return `Give loan ${i + 1} a nickname.`;
        if (l.months < 1) return `Remaining months for loan ${i + 1} must be at least 1.`;
        if ((l.purchases ?? []).some((p) => p.amount <= 0))
          return `Enter an amount for every purchase on loan ${i + 1}.`;
      }
    }
    return "";
  }

  function go(to: number) {
    moved.current = true;
    setProblem("");
    setStep(to);
    setReached((r) => Math.max(r, to));
  }
  function next() {
    const message = check(step);
    if (message) return setProblem(message);
    go(Math.min(last, step + 1));
  }
  async function submit() {
    for (const i of [0, 3, 4]) {
      const message = check(i);
      if (message) {
        go(i);
        setProblem(message);
        return;
      }
    }
    await saveProfile();
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const target = e.target as HTMLInputElement;
    if (
      e.key === "Enter" &&
      step <= 2 &&
      target.tagName === "INPUT" &&
      target.type !== "checkbox" &&
      target.type !== "file"
    ) {
      e.preventDefault();
      next();
    }
  }

  const limit = editing.cards.reduce((n, c) => n + c.limit, 0);
  const balance = editing.cards.reduce((n, c) => n + c.balance, 0);
  const loanTotal = editing.loans.reduce((n, l) => n + l.principal, 0);

  return (
    <div className="pf-page">
      <ol className="pf-stepper" aria-label="Profile steps">
        {steps.map((s, i) => (
          <li key={s.label}>
            <button
              type="button"
              className={`pf-step${i < step ? " is-done" : ""}`}
              aria-current={i === step ? "step" : undefined}
              disabled={i > reached}
              onClick={() => go(i)}
            >
              <I name={i < step ? "check-circle" : s.icon} />
              {s.label}
            </button>
          </li>
        ))}
      </ol>
      <div
        className="pf-bar"
        role="progressbar"
        aria-label="Profile progress"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={step + 1}
      >
        <i style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
      </div>

      <div className="pf-panel" onKeyDown={onKeyDown}>
        <header>
          <p className="pf-eyebrow">
            Step {step + 1} of {steps.length}
          </p>
          <h2 className="pf-title" ref={heading} tabIndex={-1}>
            {copy.title}
          </h2>
          <p className="pf-lede">{copy.lede}</p>
        </header>

        {step === 0 && (
          <>
            <div className="privacy-note">
              <I name="shield-check" />
              <p>
                Only financial information is needed. Never enter PAN, Aadhaar,
                card numbers or bank credentials.
              </p>
            </div>
            <div className="pf-import">
              <div>
                <b>Have a credit report PDF?</b>
                <p>Text-based reports, up to 5 MB. Verify extracted values.</p>
                {demo && (
                  <a
                    className="text-button"
                    href="/sample-credit-report.pdf"
                    download
                  >
                    Download synthetic sample
                  </a>
                )}
              </div>
              <input
                className="sr-only"
                ref={uploadRef}
                type="file"
                accept="application/pdf"
                aria-label="Upload credit report"
                onChange={(e) => void importPdf(e.target.files?.[0])}
              />
              <button
                type="button"
                className="button quiet"
                disabled={busy}
                onClick={() => uploadRef.current?.click()}
              >
                <I name="upload-simple" />
                Import PDF
              </button>
            </div>
            {importNotice && (
              <p className="import-notice" role="status">
                {importNotice}
              </p>
            )}
            <div className="pf-fields">
              <label className="field field-large pf-wide">
                <span>What should we call you?</span>
                <input
                  value={editing.name}
                  maxLength={80}
                  placeholder="Your name"
                  autoComplete="off"
                  onChange={(e) =>
                    setEditing((s) => ({ ...s, name: e.target.value }))
                  }
                />
              </label>
              <NumberField
                large
                blankZero
                placeholder="e.g. 720"
                label="Credit score (optional)"
                hint="Between 300 and 900. Leave blank if you don’t have one."
                step={1}
                max={900}
                value={editing.score ?? 0}
                onChange={(n) =>
                  setEditing((s) => ({ ...s, score: n === 0 ? null : n }))
                }
              />
              <label className="field field-large">
                <span>Score reporting date</span>
                <input
                  type="date"
                  max={today()}
                  value={editing.scoreDate}
                  onChange={(e) =>
                    setEditing((s) => ({ ...s, scoreDate: e.target.value }))
                  }
                />
              </label>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <div className="pf-fields">
              <NumberField
                large
                label="Missed payments so far"
                hint="Payments you’ve missed in your credit history."
                step={1}
                value={editing.missedPayments}
                onChange={(missedPayments) =>
                  setEditing((s) => ({ ...s, missedPayments }))
                }
              />
              <NumberField
                large
                prefix="₹"
                label="Amount overdue right now"
                hint="Enter 0 if every payment is up to date."
                value={editing.overdue}
                onChange={(overdue) => setEditing((s) => ({ ...s, overdue }))}
              />
              <NumberField
                large
                label="Recent lender enquiries"
                hint="Times a lender checked your credit when you applied."
                step={1}
                value={editing.enquiries}
                onChange={(enquiries) =>
                  setEditing((s) => ({ ...s, enquiries }))
                }
              />
              <NumberField
                large
                label="Credit history (years)"
                hint="How long ago your oldest account was opened."
                max={80}
                value={editing.historyYears}
                onChange={(historyYears) =>
                  setEditing((s) => ({ ...s, historyYears }))
                }
              />
            </div>
            <label className="pf-check">
              <input
                type="checkbox"
                checked={editing.reportingErrors}
                onChange={(e) =>
                  setEditing((s) => ({
                    ...s,
                    reportingErrors: e.target.checked,
                  }))
                }
              />
              I’ve spotted a possible reporting inaccuracy
            </label>
          </>
        )}

        {step === 2 && (
          <div className="pf-fields">
            <NumberField
              large
              prefix="₹"
              className="pf-wide"
              label="Additional monthly repayment budget"
              hint="Used to size the repayment steps in your plan. It never moves money."
              value={editing.budget}
              onChange={(budget) => setEditing((s) => ({ ...s, budget }))}
            />
          </div>
        )}

        {step === 3 && (
          <>
            {!editing.cards.length && (
              <p className="pf-empty">
                No cards yet. CreditLift also works with a thin credit file, so
                you can skip this step if you don’t have a credit card.
              </p>
            )}
            {editing.cards.map((c, i) => (
              <section
                className="pf-account"
                key={c.id}
                aria-label={`Card ${i + 1}`}
              >
                <CardFace card={c} index={i} />
                <div className="pf-account-main">
                  <div className="pf-account-head">
                    <h3>Card {i + 1}</h3>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setEditing((s) => ({
                          ...s,
                          cards: s.cards.filter((_, j) => j !== i),
                        }))
                      }
                    >
                      Remove card
                    </button>
                  </div>
                  <div className="pf-fields">
                    <label className="field field-large pf-wide">
                      <span>Card nickname</span>
                      <input
                        value={c.name}
                        maxLength={48}
                        placeholder="e.g. HDFC Regalia Visa"
                        autoComplete="off"
                        onChange={(e) => updateCard(i, { name: e.target.value })}
                      />
                      <small className="field-hint">
                        A name to recognise it by, never the card number.
                      </small>
                    </label>
                    <NumberField
                      large
                      prefix="₹"
                      label="Credit limit"
                      value={c.limit}
                      onChange={(limit) => updateCard(i, { limit })}
                    />
                    <NumberField
                      large
                      prefix="₹"
                      label="Outstanding balance"
                      value={c.balance}
                      onChange={(bal) => updateCard(i, { balance: bal })}
                    />
                    <NumberField
                      large
                      prefix="₹"
                      label="Required payment"
                      value={c.minimum}
                      onChange={(minimum) => updateCard(i, { minimum })}
                    />
                    <label className="field field-large">
                      <span>Payment due date</span>
                      <input
                        type="date"
                        value={c.dueDate}
                        onChange={(e) =>
                          updateCard(i, { dueDate: e.target.value })
                        }
                      />
                    </label>
                  </div>
                  <PurchasesEditor
                    items={c.purchases}
                    today={today()}
                    onChange={(purchases) => updateCard(i, { purchases })}
                  />
                </div>
              </section>
            ))}
            <button
              type="button"
              className="pf-add"
              disabled={editing.cards.length >= 20}
              onClick={() =>
                setEditing((s) => ({
                  ...s,
                  cards: [
                    ...s.cards,
                    {
                      id: crypto.randomUUID(),
                      name: "",
                      limit: 0,
                      balance: 0,
                      minimum: 0,
                      dueDate: today(),
                    },
                  ],
                }))
              }
            >
              <I name="plus" />
              {editing.cards.length ? "Add another card" : "Add a credit card"}
            </button>
          </>
        )}

        {step === 4 && (
          <>
            {!editing.loans.length && (
              <p className="pf-empty">
                No loans yet. Skip this step if you don’t have any.
              </p>
            )}
            {editing.loans.map((l, i) => {
              const type = loanType(l.type);
              const standard = defaultRate(l.type);
              const calculated =
                l.principal > 0 && l.months > 0
                  ? Math.round(emi(l.principal, l.rate, l.months))
                  : 0;
              return (
                <section
                  className="pf-account"
                  key={l.id}
                  aria-label={`Loan ${i + 1}`}
                >
                  <LoanFace loan={l} />
                  <div className="pf-account-main">
                    <div className="pf-account-head">
                      <h3>Loan {i + 1}</h3>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          setEditing((s) => ({
                            ...s,
                            loans: s.loans.filter((_, j) => j !== i),
                          }))
                        }
                      >
                        Remove loan
                      </button>
                    </div>
                    <div
                      className="pf-types"
                      role="radiogroup"
                      aria-label="Loan type"
                    >
                      {LOAN_TYPES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="radio"
                          className="pf-type"
                          aria-checked={l.type === t.id}
                          onClick={() => pickType(i, t.id)}
                        >
                          <I name={t.icon} />
                          {t.label}
                        </button>
                      ))}
                    </div>
                    <div className="pf-fields">
                      <label className="field field-large pf-wide">
                        <span>Loan nickname</span>
                        <input
                          value={l.name}
                          maxLength={48}
                          autoComplete="off"
                          onChange={(e) =>
                            updateLoan(i, { name: e.target.value })
                          }
                        />
                      </label>
                      <NumberField
                        large
                        prefix="₹"
                        label="Outstanding principal"
                        value={l.principal}
                        onChange={(principal) => updateLoan(i, { principal })}
                      />
                      <NumberField
                        large
                        label="Remaining months"
                        step={1}
                        min={1}
                        max={600}
                        value={l.months}
                        onChange={(months) => updateLoan(i, { months })}
                      />
                      <div className="pf-wide">
                        <NumberField
                          large
                          prefix="₹"
                          label="Monthly EMI"
                          value={l.emi}
                          onChange={(value) => updateLoan(i, { emi: value })}
                        />
                        {calculated > 0 && calculated !== l.emi && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => updateLoan(i, { emi: calculated })}
                          >
                            Use calculated EMI {inr(calculated)}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="pf-rate">
                      <NumberField
                        large
                        suffix="%"
                        label="Annual interest rate"
                        step={0.05}
                        max={100}
                        value={l.rate}
                        onChange={(rate) => updateLoan(i, { rate })}
                      />
                      <p className="pf-rate-note">
                        Starting rate for a {type.label.toLowerCase()}:{" "}
                        <b>{standard.toFixed(2)}%</b> (RBI repo{" "}
                        {RBI_REPO.rate.toFixed(2)}% + a typical{" "}
                        {type.spread.toFixed(2)}% lender spread, as of{" "}
                        {RBI_REPO.asOf}). RBI sets the repo rate, not your
                        lender’s rate, so use the rate on your loan statement.
                      </p>
                      <div
                        className="pf-chips"
                        role="group"
                        aria-label="Pick a rate"
                      >
                        {rateOptions(l.type).map((o) => (
                          <button
                            key={o.cut}
                            type="button"
                            className="pf-chip"
                            aria-pressed={l.rate === o.rate}
                            onClick={() => updateLoan(i, { rate: o.rate })}
                          >
                            {o.rate.toFixed(2)}%
                            {o.cut === 0 ? " · default" : ` · −${o.cut.toFixed(2)}`}
                          </button>
                        ))}
                        {l.rate !== standard && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => updateLoan(i, { rate: standard })}
                          >
                            Reset to default
                          </button>
                        )}
                      </div>
                    </div>
                    <PurchasesEditor
                      items={l.purchases}
                      today={today()}
                      onChange={(purchases) => updateLoan(i, { purchases })}
                    />
                  </div>
                </section>
              );
            })}
            <button
              type="button"
              className="pf-add"
              disabled={editing.loans.length >= 20}
              onClick={() => {
                const t = loanType("home");
                setEditing((s) => ({
                  ...s,
                  loans: [
                    ...s.loans,
                    {
                      id: crypto.randomUUID(),
                      type: "home",
                      name: t.label,
                      principal: 0,
                      rate: defaultRate("home"),
                      months: t.months,
                      emi: 0,
                    },
                  ],
                }));
              }}
            >
              <I name="plus" />
              {editing.loans.length ? "Add another loan" : "Add a loan"}
            </button>
          </>
        )}

        {step === 5 && (
          <>
            <dl className="pf-summary">
              <div>
                <dt>Name</dt>
                <dd>{editing.name || "—"}</dd>
              </div>
              <div>
                <dt>Credit score</dt>
                <dd>{editing.score ?? "Not supplied"}</dd>
              </div>
              <div>
                <dt>Extra monthly budget</dt>
                <dd>{inr(editing.budget)}</dd>
              </div>
              <div>
                <dt>Cards</dt>
                <dd>
                  {editing.cards.length}
                  {limit > 0 &&
                    ` · ${((balance / limit) * 100).toFixed(0)}% used`}
                </dd>
              </div>
              <div>
                <dt>Loans</dt>
                <dd>
                  {editing.loans.length}
                  {loanTotal > 0 && ` · ${inr(loanTotal)}`}
                </dd>
              </div>
              <div>
                <dt>Missed payments · overdue</dt>
                <dd>
                  {editing.missedPayments} · {inr(editing.overdue)}
                </dd>
              </div>
            </dl>
            <HealthScore profile={editing} />
          </>
        )}

        {(problem || error) && (
          <p className="pf-error" role="alert">
            {problem || error}
          </p>
        )}

        <div className="pf-actions">
          <button
            type="button"
            className="button quiet"
            onClick={step === 0 ? onCancel : () => go(step - 1)}
          >
            {step === 0 ? "Cancel" : "Back"}
          </button>
          {step < last ? (
            <button type="button" className="button" onClick={next}>
              Next
              <I name="arrow-right" />
            </button>
          ) : (
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void submit()}
            >
              {busy
                ? "Saving…"
                : importNotice
                  ? "Confirm verified profile"
                  : "Save profile"}
              <I name="check" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
