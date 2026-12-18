import { LandingSurface, SimulatorPreview } from "./landing-motion";
import Link from "next/link";

import s from "./landing.module.css";

const glyphs: Record<string, string> = {
  "steps-bold": "M3 19h6v-7h6V5h6",
  "arrow-up": "M12 21V3m-7 7 7-7 7 7",
  "arrow-right-bold": "M3 12h18m-7-7 7 7-7 7",
  "play-circle-duotone":
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10 8.5l5.5 3.5-5.5 3.5Z",
  "chart-donut-duotone":
    "M10 3a9 9 0 1 0 11 11h-5a4 4 0 1 1-6-6ZM14 3v5l2 2h5a9 9 0 0 0-7-7Z",
  "calendar-check-duotone":
    "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4",
  "magnifying-glass-duotone":
    "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5",
  "heartbeat-duotone":
    "M4 13C-2 6 6 0 12 6c6-6 14 0 8 7l-8 8-5-5M2 12h6l2-3 3 6 2-3h4",
  "list-checks-duotone": "M3 6l2 2 4-5m3 4h9M3 16l2 2 4-5m3 4h9",
  "sliders-horizontal-duotone":
    "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  "chart-line-up-duotone": "M3 3v18h18M6 15l5-6 4 3 6-7m-5 0h5v5",
  "bank-duotone": "M2 9l10-6 10 6H2Zm4 3v6m6-6v6m6-6v6M2 21h20",
  "sparkle-duotone":
    "M10 4Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 4ZM19 2v6m-3-3h6",
  "shield-check-duotone": "M12 2l9 4q0 12-9 16Q3 18 3 6ZM8 12l3 3 5-6",
};
function I({ name }: { name: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "steps-bold" ? 2.8 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={glyphs[name]} />
    </svg>
  );
}
const problems = [
  [
    "High utilization",
    "See how a repayment changes the share of your limit in use.",
    "chart-donut-duotone",
  ],
  [
    "Missed payments",
    "Set reminders for upcoming bills and EMIs.",
    "calendar-check-duotone",
  ],
  [
    "Too many enquiries",
    "Review recent credit applications before applying again.",
    "magnifying-glass-duotone",
  ],
];
const features = [
  [
    "Credit health",
    "Check balances, payment history and enquiries in one place.",
    "heartbeat-duotone",
  ],
  [
    "Improvement plan",
    "Prioritize payments around due dates and your monthly budget.",
    "list-checks-duotone",
  ],
  [
    "Repayment simulator",
    "Try a ₹5,000 payment and see the estimated balance and utilization.",
    "sliders-horizontal-duotone",
  ],
  [
    "Progress check-ins",
    "Compare your reported score and balances month by month.",
    "chart-line-up-duotone",
  ],
  [
    "Loan rate comparison",
    "Compare EMIs and estimated savings after switching costs.",
    "bank-duotone",
  ],
  [
    "Lift AI assistant",
    "Ask why a step matters or test a repayment in chat.",
    "sparkle-duotone",
  ],
];
const steps = [
  "Add your profile or import a PDF",
  "See what affects your score",
  "Plan your repayment",
  "Track changes monthly",
];

const screens = [
  "Overview",
  "Improvement plan",
  "Simulator",
  "Progress",
  "Loan review",
  "Lift AI",
];

function Preview({ index }: { index: number }) {
  return (
    <div data-preview="" className={s.preview}>
      <div className={s.panel}>
        <div className={s.row}>
          <b>{screens[index]}</b>
          <small>Illustrative</small>
        </div>
        {index === 0 && (
          <>
            <div className={s.metric}>
              680 <small>/ 900</small>
            </div>
            <div className={s.row}>
              Balance <b>₹40,000</b>
            </div>
            <div className={s.row}>
              Utilization <b>80%</b>
            </div>
            <div className={s.track}>
              <i />
            </div>
            <small>₹50,000 credit limit</small>
          </>
        )}
        {index === 1 && (
          <>
            <div className={s.metric}>
              ₹5,000 <small>planned</small>
            </div>
            <div className={s.row}>
              Bill due <b>12 Jun</b>
            </div>
            <div className={s.row}>
              Reminder <b>9 Jun</b>
            </div>
            <div className={s.note}>
              After repayment, utilization falls from 80% to 70%.
            </div>
          </>
        )}
        {index === 2 && <SimulatorPreview />}
        {index === 3 && (
          <>
            <div className={s.metric}>
              680 <small>June score</small>
            </div>
            <div className={s.chart} data-chart="">
              <svg
                viewBox="0 0 320 100"
                role="img"
                aria-label="Illustrative monthly scores from January to June: 650, 662, 658, 672, 670, 680"
              >
                <path d="M6 80H314M6 50H314M6 20H314" stroke="var(--line)" />
                <polyline
                  points="6,80 68,56 130,64 192,36 254,40 314,20"
                  fill="none"
                  stroke="var(--green)"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                {[
                  [6, 80],
                  [68, 56],
                  [130, 64],
                  [192, 36],
                  [254, 40],
                  [314, 20],
                ].map(([x, y]) => (
                  <circle key={x} cx={x} cy={y} r="4" fill="var(--green)" />
                ))}
              </svg>
            </div>
            <div className={s.row}>
              <small>Jan · 650</small>
              <small>Jun · 680</small>
            </div>
          </>
        )}
        {index === 4 && (
          <>
            <div className={s.metric}>
              ₹2,00,000 <small>24 months</small>
            </div>
            <div className={s.row}>
              Current · 14% <b>₹9,603/mo</b>
            </div>
            <div className={s.row}>
              Alternative · 12% <b>₹9,415/mo</b>
            </div>
            <small>Estimated EMIs before fees. Not an offer.</small>
          </>
        )}
        {index === 5 && (
          <>
            <div className={s.question}>What if I pay ₹5,000?</div>
            <div className={s.note}>
              Your balance would drop to ₹35,000. That’s 70% of your ₹50,000
              limit.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
function ScoreCard() {
  const score = 680;
  return (
    <figure
      className={s.score}
      aria-label="Illustrative credit score, 680 out of 900"
    >
      <div className={s.dial}>
        <svg viewBox="0 0 320 320" aria-hidden="true">
          {Array.from({ length: 61 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 4.5 - 135} 160 160)`}
              d={`M160 23v${i % 5 === 0 ? 18 : 10}`}
              stroke={i <= 38 ? "#cbff9d" : "#ffffff52"}
              strokeWidth={i === 38 ? 5 : 2.4}
              strokeLinecap="round"
            />
          ))}
          <circle
            transform="rotate(36 160 160)"
            cx="160"
            cy="54"
            r="5"
            fill="#cbff9d"
          />
        </svg>
        <span>Credit score</span>
        <strong>{score}</strong>
        <small>out of 900</small>
        <em>Illustrative</em>
      </div>
      <div className={s.usage} data-depth="0.065">
        <div className={s.row}>
          Utilization{" "}
          <span>
            80% → <b>70%</b>
          </span>
        </div>
        <div className={s.track}>
          <i />
        </div>
      </div>
    </figure>
  );
}
export default function Landing({ demo }: { demo: boolean }) {
  return (
    <LandingSurface>
      <Link prefetch={false} href="#content" className="skip-link">
        Skip to content
      </Link>
      <header className={s.header}>
        <nav aria-label="Main" className={s.wrap}>
          <Link prefetch={false} href="/" className={s.logo}>
            <span>
              <I name="steps-bold" />
            </span>
            CreditLift.
          </Link>
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <Link prefetch={false} className={s.primary} href="/overview">
            Open app
          </Link>
        </nav>
      </header>
      <main id="content" className={s.main}>
        <section className={s.hero}>
          <div className={s.wrap}>
            <div>
              <h1>
                Improve your credit score, <span>step by step.</span>
              </h1>
              <p>See what affects your score and plan what to pay next.</p>
              <div className={s.actions}>
                <Link prefetch={false} className={s.primary} href="/overview">
                  Get started <I name="arrow-right-bold" />
                </Link>
                {demo && (
                  <Link
                    prefetch={false}
                    className={s.secondary}
                    href="/overview?demo=1"
                  >
                    <I name="play-circle-duotone" />
                    Try demo
                  </Link>
                )}
              </div>
            </div>
            <ScoreCard />
          </div>
        </section>
        <section className={s.strip} aria-label="Common credit concerns">
          <div className={s.wrap}>
            {problems.map(([name, copy, icon], i) => (
              <article key={name} data-reveal={i}>
                <I name={icon} />
                <div>
                  <h2>{name}</h2>
                  <p>{copy}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="features" className={s.wrap}>
          <h2 data-reveal="">Features</h2>
          <div className={s.features}>
            {features.map(([name, copy, icon], i) => (
              <article key={name}>
                <div className={s.description} data-reveal="">
                  <I name={icon} />
                  <h3>{name}</h3>
                  <p>{copy}</p>
                </div>
                <Preview index={i} />
              </article>
            ))}
          </div>
        </section>
        <section id="how" className={s.how}>
          <div className={s.wrap}>
            <h2 data-reveal="">How it works</h2>
            <ol>
              {steps.map((step, i) => (
                <li key={step} data-reveal={i}>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section data-reveal="" className={s.privacy}>
          <I name="shield-check-duotone" />
          <div>
            <h2>Trust and privacy</h2>
            <p>
              Keep PAN, Aadhaar, card numbers and bank credentials out of forms,
              chat and uploads. Redact reports before importing.
            </p>
            <p>
              Simulations are illustrative estimates only. No loan offer or
              guaranteed score increase.
            </p>
          </div>
        </section>
        <section className={s.end}>
          <div className={s.wrap}>
            <h2 data-reveal="">Plan your next payment.</h2>
            <Link prefetch={false} className={s.primary} href="/overview">
              Get started <I name="arrow-right-bold" />
            </Link>
          </div>
        </section>
      </main>
      <footer className={s.wrap}>
        <b>CreditLift.</b>
        <a href="#content">
          Back to top <I name="arrow-up" />
        </a>
      </footer>
    </LandingSurface>
  );
}
