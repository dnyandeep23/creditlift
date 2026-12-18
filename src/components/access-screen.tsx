"use client";
import { useState, useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import { I } from "./ui";
import { demoProfiles } from "@/lib/domain";
import { clearDemo } from "@/lib/demo-storage";

export default function AccessScreen({
  showPicker,
  google,
  demo,
}: {
  showPicker: boolean;
  google: boolean;
  demo: boolean;
}) {
  const [picker, setPicker] = useState(showPicker);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    clearDemo();
  }, []);
  function change(next: boolean) {
    if (!next && showPicker)
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    setPicker(next);
    setError("");
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function enter(profile?: string) {
    setBusy(profile || "google");
    setError("");
    try {
      clearDemo();
      const res = await signIn(profile ? "demo" : "google", {
        ...(profile ? { profile } : {}),
        redirect: false,
        redirectTo: "/overview",
      });
      if (!res?.url || res.error) throw new Error();
      window.location.replace(profile ? "/overview" : res.url);
    } catch {
      setBusy("");
      setError("Couldn’t start this session. Please try again.");
    }
  }
  return (
    <main className="entry">
      <section aria-labelledby="entry-title">
        <div className="brand">
          <span className="brand-mark">
            <I name="steps-bold" />
          </span>
          CreditLift.
        </div>
        <h1 ref={heading} tabIndex={-1} id="entry-title">
          {picker ? "Choose a demo profile" : "Sign in or sign up"}
        </h1>
        {picker ? (
          <>
            <p>Explore CreditLift with fictional data.</p>
            <div className="entry-list">
              {demoProfiles.map((p, i) => (
                <article key={p.name}>
                  <div>
                    <h2>{p.name}</h2>
                    <p>
                      {
                        [
                          "High utilization",
                          "Payment consistency",
                          "Loan review",
                        ][i]
                      }
                      , {p.score}
                    </p>
                  </div>
                  <button
                    className="button"
                    disabled={!!busy}
                    onClick={() => enter(p.name)}
                  >
                    {busy === p.name ? "Opening…" : "Use this profile"}
                  </button>
                </article>
              ))}
            </div>
            <button
              className="text-button"
              disabled={!!busy}
              onClick={() => change(false)}
            >
              <I name="arrow-left" />
              Back
            </button>
          </>
        ) : (
          <>
            <p>Use your Google account to save your credit plan.</p>
            <button
              className="button"
              disabled={!google || !!busy}
              onClick={() => enter()}
            >
              <I name="google-logo-bold" />
              {busy ? "Connecting…" : "Continue with Google"}
            </button>
            {!google && (
              <p role="status">Account sign-in is currently unavailable.</p>
            )}
            {demo && (
              <button
                className="button quiet"
                disabled={!!busy}
                onClick={() => change(true)}
              >
                <I name="users-duotone" />
                Continue with demo user
              </button>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
