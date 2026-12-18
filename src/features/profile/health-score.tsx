import { creditHealth, type Profile } from "@/lib/domain";

export default function HealthScore({ profile }: { profile: Profile }) {
  const { value, parts, reason } = creditHealth(profile);
  return (
    <section className="health-calculation">
      <header className="section-top">
        <h3>CreditLift health score</h3>
        <output aria-label="CreditLift health score">
          {value === null ? "Pending" : value + " / 100"}
        </output>
      </header>
      {value === null ? (
        <p>{reason}</p>
      ) : (
        <>
          <p>
            Illustrative only. Your bureau score comes from your credit report.
          </p>
          <details>
            <summary>How we calculate it</summary>
            <p>
              We round each component and scale the total to 100. Zero entries
              count as zero.{" "}
              {profile.cards.length === 0
                ? "Loan-only profiles use 70 available points and exclude card utilization."
                : ""}
            </p>
            {parts.map((x) => (
              <article key={x.label}>
                <b>
                  {x.label} · {x.points}/{x.max}
                </b>
                <p>{x.rule}</p>
              </article>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
