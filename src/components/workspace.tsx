"use client";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import { Theme } from "@astryxdesign/core/theme";
import { themes, defaultThemeSlug } from "@/astryx-themes";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearDemo } from "@/lib/demo-storage";
import { signIn, signOut } from "next-auth/react";
import { I, NumberField } from "./ui";
import LoadingScreen from "./loading-screen";
import Dialog from "./dialog";
import LiftTip from "./lift-tip";
import {
  actionTip,
  factorTip,
  progressTip,
  simulationTip,
  loanTip,
} from "@/lib/tips";
import HealthScore from "@/features/profile/health-score";
import ProfileWizard from "@/features/profile/profile-wizard";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  creditHealth,
  demoProfiles,
  demoHistory,
  analyze,
  recommendations,
  simulate,
  loanSavings,
  money,
  profileSchema,
  type Profile,
  type Action,
  type Snapshot,
} from "@/lib/domain";
import type { ChatMessage, Proposal } from "@/lib/assistant";

type Reminder = {
  id: string;
  title: string;
  date: string;
  channel: "in-app" | "email";
  status: string;
};
type Scenario = {
  oneTime: number;
  monthly: number;
  spending: number;
  months: number;
};
type Saved = { id: string; scenario: Scenario };
type Store = {
  profile: Profile;
  actions: Action[];
  snapshots: Snapshot[];
  reminders: Reminder[];
  messages: ChatMessage[];
  scenarios: Saved[];
  email: boolean;
};
type Config = {
  demo: boolean;
  name: string | null;
  googleEnabled: boolean;
  persistence: boolean;
  ai: boolean;
  email: boolean;
};
const nav = [
  ["overview", "Overview", "squares-four"],
  ["credit-health", "Credit health", "heartbeat"],
  ["improvement-plan", "Improvement plan", "list-checks"],
  ["simulator", "Simulator", "sliders-horizontal"],
  ["progress", "Progress", "chart-line-up"],
  ["loan-review", "Loan review", "bank"],
] as const;
const seed = (index = 0): Store => ({
  profile: structuredClone(demoProfiles[index]),
  actions: [],
  snapshots: demoHistory(demoProfiles[index]),
  reminders: [],
  messages: [],
  scenarios: [],
  email: false,
});
const blank: Profile = {
  dataSource: "manual",
  name: "Your profile",
  score: null,
  scoreDate: new Date().toISOString().slice(0, 10),
  cards: [],
  loans: [],
  missedPayments: 0,
  overdue: 0,
  enquiries: 0,
  historyYears: 0,
  budget: 0,
  reportingErrors: false,
};
const today = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
async function requestApi<T>(
  mode: string,
  path: string,
  method = "GET",
  data?: unknown,
  retried = false,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    headers: {
      "x-creditlift-mode": mode,
      ...(data ? { "Content-Type": "application/json" } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (
    response.status === 401 &&
    !retried &&
    path !== "session/refresh" &&
    path !== "session/logout"
  ) {
    const refreshed = await fetch("/api/session/refresh", { method: "POST" });
    if (refreshed.ok) {
      return requestApi<T>(mode, path, method, data, true);
    }
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Something went wrong");
  return result;
}
function Trend({
  data,
  metric = "utilization",
}: {
  data: Snapshot[];
  metric?: "utilization" | "score" | "balance";
}) {
  return (
    <div
      className="chart"
      role="img"
      aria-label={`${metric} trend: ${data.map((d) => `${d.date}: ${d[metric] ?? "unreported"}`).join(", ")}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 12, right: 12, left: -22, bottom: 0 }}
        >
          <defs>
            <linearGradient id={`fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--green)" stopOpacity={0.18} />
              <stop offset="100%" stopColor="var(--green)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            vertical={false}
            stroke="var(--line)"
            strokeDasharray="3 5"
          />
          <XAxis
            dataKey="date"
            tickFormatter={(v) =>
              new Date(v + "T00:00:00").toLocaleDateString("en-IN", {
                month: "short",
              })
            }
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            dy={8}
          />
          <YAxis
            domain={
              metric === "score"
                ? ["dataMin - 10", "dataMax + 10"]
                : [0, "auto"]
            }
            axisLine={false}
            tickLine={false}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
          />
          <Tooltip
            contentStyle={{
              borderColor: "var(--line)",
              borderRadius: 12,
              background: "var(--white)",
              color: "var(--ink)",
            }}
            formatter={(v) =>
              metric === "balance"
                ? money(Number(v))
                : metric === "utilization"
                  ? `${Number(v).toFixed(1)}%`
                  : v
            }
          />
          <Area
            dataKey={metric}
            stroke="var(--green)"
            strokeWidth={2.5}
            fill={`url(#fill-${metric})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export default function Workspace(
  props: React.ComponentProps<typeof WorkspaceContent>,
) {
  return (
    <Theme theme={themes[defaultThemeSlug]} mode="light">
      <WorkspaceContent {...props} />
    </Theme>
  );
}
function WorkspaceContent({
  authMode,
  initialDemo,
}: {
  authMode: "demo" | "user";
  initialDemo: string;
}) {
  const api = useCallback(
    <T,>(path: string, method = "GET", data?: unknown) =>
      requestApi<T>(authMode, path, method, data),
    [authMode],
  );
  async function exit(login = false) {
    await fetch("/api/session/logout", { method: "POST" }).catch(() => null);
    await signOut({ redirect: false, redirectTo: "/" });
    clearDemo();
    if (login) {
      await signIn("google", { redirectTo: "/overview" });
    } else window.location.replace("/overview");
  }

  const pathname = usePathname();
  const router = useRouter();
  const page = pathname.split("/")[1] || "overview";
  const reduce = useReducedMotion();
  const [store, setStore] = useState<Store>(() => ({
    profile: blank,
    actions: [],
    snapshots: [],
    messages: [],
    reminders: [],
    scenarios: [],
    email: false,
  }));
  const [ready, setReady] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [config, setConfig] = useState<Config>({
    demo: authMode === "demo",
    name: null,
    googleEnabled: false,
    persistence: false,
    ai: false,
    email: false,
  });
  const [activeDemo, setActiveDemo] = useState(initialDemo);
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<
    "profile" | "settings" | "reminders" | "welcome" | null
  >(null);
  const [editing, setEditing] = useState<Profile>(blank);
  const [importNotice, setImportNotice] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [thinking, setThinking] = useState(false);
  const [selected, setSelected] = useState<Action>();
  const [reason, setReason] = useState<string | null>(null);
  const [scenario, setScenario] = useState<Scenario>({
    oneTime: 0,
    monthly: 0,
    spending: 0,
    months: 6,
  });
  const [reminderDraft, setReminderDraft] = useState<Reminder>({
    id: "",
    title: "Monthly credit check-in",
    date: today(),
    channel: "in-app",
    status: "pending",
  });
  const [loan, setLoan] = useState({
    principal: 0,
    currentRate: 0,
    alternativeRate: 0,
    months: 12,
    costs: 0,
  });
  const chatEnd = useRef<HTMLDivElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const draftReady = useRef(false);
  const p = store.profile,
    a = analyze(p),
    suggestions = recommendations(p),
    simulation = simulate(p, scenario),
    savings = loanSavings(loan),
    health = creditHealth(p),
    modeledHealth = creditHealth({ ...p, cards: simulation.cards }),
    showHealth = p.score == null;
  const pending = store.actions.filter((x) => x.status !== "completed"),
    completed = store.actions.filter((x) => x.status === "completed");
  const title =
    page === "profile"
      ? "Your profile"
      : nav.find((n) => n[0] === page)?.[1] || "Overview";
  const flash = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 4500);
  };
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        await api("session/issue", "POST").catch(() => null);
        const c = await api<Config>("config");
        if (cancelled) return;
        if (c.demo !== (authMode === "demo")) {
          window.location.reload();
          return;
        }
        setConfig(c);
        if (c.demo && !c.persistence) {
          let chosen = initialDemo;
          try {
            const active = localStorage.getItem("creditlift-active");
            if (demoProfiles.some((d) => d.name === active)) chosen = active!;
          } catch {}
          const index = demoProfiles.findIndex((d) => d.name === chosen);
          if (index < 0) throw new Error("Choose a profile again.");
          let next = seed(index);
          try {
            const raw = localStorage.getItem("creditlift-demo-" + chosen);
            if (raw) {
              const saved = JSON.parse(raw);
              profileSchema.parse(saved.profile);
              next = { ...next, ...saved };
            }
          } catch {}
          setActiveDemo(chosen);
          setStore(next);
          syncLoan(next.profile);
          setScenario({
            oneTime: next.profile.budget,
            monthly: 0,
            spending: 0,
            months: 6,
          });
        } else {
          if (!c.demo) clearDemo();
          const [profile, actions, snapshots, reminders, messages, scenarios] =
            await Promise.all([
              api<{ profile: Profile | null; preferences: { email: boolean } }>(
                "profile",
              ),
              api<Action[]>("actions"),
              api<Snapshot[]>("progress"),
              api<Reminder[]>("reminders"),
              api<ChatMessage[]>("assistant/history"),
              api<Saved[]>("simulations/saved"),
            ]);
          if (cancelled) return;
          if (c.demo && !profile.profile) {
            const index = Math.max(
              0,
              demoProfiles.findIndex((d) => d.name === initialDemo),
            );
            const seeded = seed(index);
            await api("profile", "PUT", seeded.profile).catch(() => null);
            setActiveDemo(demoProfiles[index]?.name || initialDemo);
            setStore(seeded);
            syncLoan(seeded.profile);
            setScenario({
              oneTime: seeded.profile.budget,
              monthly: 0,
              spending: 0,
              months: 6,
            });
          } else {
            syncLoan(profile.profile || blank);
            setStore({
              profile: profile.profile || {
                ...blank,
                name: c.name || "",
              },
              actions,
              snapshots,
              reminders,
              messages,
              scenarios,
              email: profile.preferences.email,
            });
            if (!profile.profile) {
              setNeedsProfile(true);
              draftReady.current = true;
              setEditing({ ...blank, name: c.name || "" });
              if (window.location.pathname !== "/profile")
                router.replace("/profile");
            } else {
              setNeedsProfile(false);
            }
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load workspace");
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    const changed = (e: StorageEvent) => {
      if (authMode === "demo" && e.key === "creditlift-active" && !e.newValue)
        window.location.reload();
    };
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restored);
    void load();
    return () => {
      cancelled = true;
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restored);
    };
  }, [api, authMode, initialDemo, router]);
  useEffect(() => {
    if (ready && config.demo && activeDemo && store.profile !== blank) {
      try {
        localStorage.setItem(
          "creditlift-demo-" + activeDemo,
          JSON.stringify(store),
        );
        localStorage.setItem("creditlift-active", activeDemo);
      } catch {
        // Browser persistence errors need a visible failure state.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setError(
          "Browser storage is full or unavailable. Changes may not persist.",
        );
      }
    }
  }, [store, ready, config.demo, activeDemo]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({
      behavior: reduce ? "instant" : "smooth",
    });
  }, [store.messages, thinking, reduce]);
  useEffect(() => {
    if (!chatOpen) return;
    document.getElementById("chat-input")?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[role="dialog"]'))
        setChatOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [chatOpen]);
  useEffect(() => {
    if (ready && needsProfile && page !== "profile") {
      router.replace("/profile");
    }
  }, [ready, needsProfile, page, router]);
  useEffect(() => {
    if (page !== "profile") {
      draftReady.current = false;
      return;
    }
    if (ready && !draftReady.current) {
      draftReady.current = true;
      // Start the profile form from the saved profile when the page is opened directly.
      setEditing(structuredClone(store.profile));
    }
  }, [page, ready, store.profile]);
  function syncLoan(profile: Profile) {
    const l = profile.loans[0];
    setLoan(
      l
        ? {
            principal: l.principal,
            currentRate: l.rate,
            alternativeRate: Math.max(0, l.rate - 1),
            months: l.months,
            costs: 0,
          }
        : {
            principal: 0,
            currentRate: 0,
            alternativeRate: 0,
            months: 12,
            costs: 0,
          },
    );
  }
  function switchProfile(name: string) {
    if (!config.demo) return;
    const index = demoProfiles.findIndex((x) => x.name === name);
    let next = seed(Math.max(0, index));
    try {
      const raw = localStorage.getItem("creditlift-demo-" + name);
      if (raw) {
        const parsed = JSON.parse(raw);
        profileSchema.parse(parsed.profile);
        next = { ...next, ...parsed };
      }
    } catch {}
    setActiveDemo(name);
    setStore(next);
    syncLoan(next.profile);
    setSelected(undefined);
    setReason(null);
    setScenario({
      oneTime: next.profile.budget,
      monthly: 0,
      spending: 0,
      months: 6,
    });
    flash(`Switched to ${name}'s fictional profile`);
  }
  function openProfile() {
    draftReady.current = true;
    setEditing(structuredClone(p));
    setImportNotice("");
    setModal(null);
    router.push("/profile");
  }
  async function saveProfile(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const valid = profileSchema.parse(editing);
      await api("profile", "PUT", valid);
      setNeedsProfile(false);
      setStore((s) =>
        config.demo && valid.dataSource !== s.profile.dataSource
          ? {
              ...s,
              profile: valid,
              snapshots: [],
              actions: [],
              reminders: [],
              messages: [],
              scenarios: [],
            }
          : { ...s, profile: valid },
      );
      syncLoan(valid);
      setModal(null);
      flash("Profile saved. Recommendations updated.");
      if (page === "profile") router.push("/overview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please check your values");
    } finally {
      setBusy(false);
    }
  }
  async function saveAction(action: Action, currentActions = store.actions) {
    try {
      const committed = currentActions
        .filter((x) => x.id !== action.id && x.status !== "completed")
        .reduce((sum, x) => sum + (x.amount || 0), 0);
      if (
        action.status !== "completed" &&
        committed + (action.amount || 0) > p.budget
      ) {
        setError(
          "Your planned extra repayments would exceed your additional monthly budget. Complete existing steps or revise your budget first.",
        );
        return false;
      }
      const next = {
        ...action,
        status: action.status === "completed" ? "completed" : "planned",
      } as Action;
      if (!config.demo || config.persistence) await api("actions", "PUT", next);
      setStore((s) => ({
        ...s,
        actions: [...s.actions.filter((x) => x.id !== next.id), next],
      }));
      flash("Action saved to your improvement plan");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }
  async function toggleAction(action: Action) {
    const next = {
      ...action,
      status: action.status === "completed" ? "planned" : "completed",
    } as Action;
    if (await saveAction(next))
      flash(
        next.status === "completed"
          ? "Task completed. Reported financial data is unchanged."
          : "Task reopened",
      );
  }
  async function generatePlan() {
    const current = [...store.actions];
    for (const action of suggestions) {
      if (
        !current.some((x) => x.id === action.id) &&
        (await saveAction(action, current))
      )
        current.push({ ...action, status: "planned" });
    }
    flash("Personalized plan is ready");
  }
  async function checkIn() {
    try {
      const snapshot =
        config.demo && !config.persistence
          ? {
              date: today(),
              score: p.score,
              utilization: a.utilization,
              balance: a.balance,
              missedPayments: p.missedPayments,
            }
          : await api<Snapshot>("credit/snapshots", "POST", {});
      setStore((s) => ({
        ...s,
        snapshots: [
          ...s.snapshots.filter((x) => x.date !== snapshot.date),
          snapshot,
        ].sort((x, y) => x.date.localeCompare(y.date)),
      }));
      flash("Check-in saved from your current reported profile");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function ask(text: string, action?: Action) {
    setSelected(action);
    setQuestion(text);
    setChatOpen(true);
  }
  async function sendChat(e?: React.FormEvent, text = question) {
    e?.preventDefault();
    if (!text.trim() || thinking) return;
    const previous = store.messages.slice(-12);
    setQuestion("");
    setThinking(true);
    setStore((s) => ({
      ...s,
      messages: [...s.messages, { role: "user", text }],
    }));
    let hasReply = false;
    const updateReply = (message: ChatMessage) => {
      const replace = hasReply;
      setStore((s) => ({
        ...s,
        messages: (replace
          ? [...s.messages.slice(0, -1), message]
          : [...s.messages, message]
        ).slice(-40),
      }));
      hasReply = true;
    };
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          "x-creditlift-mode": authMode,
        },
        body: JSON.stringify({
          question: text,
          profile: p,
          page,
          scenario: page === "simulator" ? scenario : undefined,
          selected,
          history: previous.map(({ role, text }) => ({ role, text })),
          actions: store.actions,
          snapshots: store.snapshots,
        }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Assistant request failed");
      }
      if (!response.body) throw new Error("No assistant response");
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "",
        finished = false;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) !== -1) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          if (!event.startsWith("data: ")) continue;
          const data = JSON.parse(event.slice(6));
          if (data.type === "text")
            updateReply({
              role: "assistant",
              text: data.text,
              mode: "Gemini — streaming",
            });
          if (data.type === "done") {
            updateReply(data.message);
            finished = true;
          }
          if (data.type === "error") throw new Error(data.error);
        }
      }
      if (!finished)
        throw new Error("The response was interrupted. Please try again.");
    } catch (e) {
      updateReply({
        role: "assistant",
        text: (e as Error).message,
        mode: "Request failed",
      });
    } finally {
      setThinking(false);
    }
  }
  async function clearChat() {
    try {
      if (!config.demo || config.persistence)
        await api("assistant/history", "DELETE");
      setStore((s) => ({ ...s, messages: [] }));
      setSelected(undefined);
      flash("Conversation deleted");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function openReminder(action?: Action) {
    setReminderDraft({
      id: crypto.randomUUID(),
      title: action?.title || "Monthly credit check-in",
      date:
        action?.dueDate && action.dueDate >= today() ? action.dueDate : today(),
      channel: "in-app",
      status: "pending",
    });
    setModal("reminders");
  }
  async function saveReminder(
    e?: React.FormEvent,
    proposal?: Extract<Proposal, { kind: "reminder" }>,
  ) {
    e?.preventDefault();
    const reminder = proposal
      ? {
          id: crypto.randomUUID(),
          title: proposal.title,
          date: proposal.date,
          channel: proposal.channel,
          status: "pending",
        }
      : reminderDraft;
    try {
      if (!reminder.title.trim() || reminder.date < today())
        throw new Error("Enter a title and a current or future date");
      if (config.demo && !config.persistence && reminder.channel === "email")
        throw new Error("Sign in and configure email to send reminders");
      if (!config.demo || config.persistence)
        await api("reminders", "PUT", reminder);
      setStore((s) => ({
        ...s,
        reminders: [
          ...s.reminders.filter((x) => x.id !== reminder.id),
          reminder,
        ],
      }));
      setModal(null);
      flash("Reminder saved");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }
  async function deleteReminder(id: string) {
    try {
      if (!config.demo || config.persistence)
        await api("reminders", "DELETE", { id });
      setStore((s) => ({
        ...s,
        reminders: s.reminders.filter((x) => x.id !== id),
      }));
      flash("Reminder deleted");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function confirmProposal(proposal: Proposal, index: number) {
    const saved =
      proposal.kind === "action"
        ? await saveAction(proposal.action)
        : await saveReminder(undefined, proposal);
    if (!saved) return;
    setStore((s) => ({
      ...s,
      messages: s.messages.map((m, i) =>
        i === index ? { ...m, proposal: undefined } : m,
      ),
    }));
  }
  async function importPdf(file?: File) {
    if (!file) return;
    setBusy(true);
    setImportNotice("Reading the report securely…");
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/credit/upload", {
        method: "POST",
        headers: { "x-creditlift-mode": authMode },
        body: form,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      const d = result.extracted;
      setEditing((current) => ({
        ...current,
        dataSource: "pdf-verified",
        score: d.score ?? current.score,
        missedPayments: d.missedPayments ?? current.missedPayments,
        enquiries: d.enquiries ?? current.enquiries,
        historyYears: d.historyYears ?? current.historyYears,
        cards: [
          {
            id: "imported",
            name: "Imported card — verify",
            balance: d.balance ?? 0,
            limit: d.limit ?? 0,
            minimum: 0,
            dueDate: today(),
          },
        ],
      }));
      setImportNotice(
        `${result.warning} Missing fields: ${result.missing.join(", ") || "none of the supported fields"}.`,
      );
    } catch (e) {
      setImportNotice((e as Error).message);
    } finally {
      setBusy(false);
      if (uploadRef.current) uploadRef.current.value = "";
    }
  }
  function scenarioAction(): Action {
    return {
      id: "scenario-" + crypto.randomUUID(),
      title: `Plan ${money(scenario.oneTime)} now and ${money(scenario.monthly)}/month`,
      description: `${scenario.months}-month hypothetical plan`,
      reason: `Modeled balance ${money(simulation.balance)}, utilization ${simulation.utilization.toFixed(1)}%.`,
      trigger: "User-reviewed simulation",
      priority: 4,
      amount: scenario.oneTime + scenario.monthly,
      outcome: "Reduce balances according to an affordable plan",
      status: "planned",
      limitations: simulation.assumptions,
    };
  }
  async function saveScenario() {
    const saved = { id: crypto.randomUUID(), scenario: { ...scenario } };
    try {
      if (!config.demo || config.persistence)
        await api("simulations/saved", "POST", saved);
      setStore((s) => ({
        ...s,
        scenarios: [...s.scenarios, saved].slice(-20),
      }));
      flash("Scenario saved");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (ready && store.profile === blank)
    return (
      <main className="entry">
        <section>
          <p role="alert">{error || "Unable to load workspace"}</p>
          <button className="button" onClick={() => window.location.reload()}>
            Retry
          </button>
          <button className="button quiet" onClick={() => void exit()}>
            Sign out
          </button>
        </section>
      </main>
    );
  if (!ready || (needsProfile && page !== "profile"))
    return <LoadingScreen page={needsProfile ? "profile" : page} />;
  const actionRows = (items: Action[], inPlan = false) =>
    items.map((item) => {
      const saved = store.actions.find((x) => x.id === item.id);
      return (
        <article
          className={`action-row ${saved?.status === "completed" ? "done" : ""}`}
          key={item.id}
        >
          <div className="action-top">
            <div className={`action-icon priority-${item.priority}`}>
              <I
                name={
                  item.id.includes("payment")
                    ? "calendar-check"
                    : item.id === "balance"
                      ? "trend-down"
                      : item.id === "consistency"
                        ? "bell"
                        : "check-circle"
                }
              />
            </div>
            <div className="action-copy">
              <div className="inline">
                <span className="priority">
                  {item.priority <= 2
                    ? "Essential"
                    : item.priority <= 4
                      ? "Recommended"
                      : "Keep building"}
                </span>
                {item.dueDate && (
                  <span className="small muted">
                    Due{" "}
                    {new Date(item.dueDate + "T00:00:00").toLocaleDateString(
                      "en-IN",
                      { day: "numeric", month: "short" },
                    )}
                  </span>
                )}
              </div>
              <h3>{item.title}</h3>
              {page !== "overview" && <p>{item.reason}</p>}
              {!inPlan && !saved && <LiftTip topic={actionTip(item.id)} />}
            </div>
            {item.amount !== undefined && (
              <strong className="action-amount">{money(item.amount)}</strong>
            )}
          </div>
          <div className="action-bottom">
            <button
              className="text-button"
              onClick={() => setReason(reason === item.id ? null : item.id)}
            >
              <I name="info" />
              Why this recommendation?
            </button>
            <div className="inline">
              <button
                className="icon-button"
                aria-label={`Ask Lift AI about ${item.title}`}
                onClick={() =>
                  ask(`Explain this recommendation: ${item.title}`, item)
                }
              >
                <I name="sparkle" />
              </button>
              {inPlan && (
                <button
                  className="icon-button"
                  aria-label={`Remind me: ${item.title}`}
                  onClick={() => openReminder(item)}
                >
                  <I name="bell-plus" />
                </button>
              )}
              <button
                disabled={!inPlan && !!saved}
                className={
                  saved ? "button quiet small-button" : "button small-button"
                }
                onClick={() =>
                  inPlan ? void toggleAction(item) : void saveAction(item)
                }
              >
                {inPlan
                  ? saved?.status === "completed"
                    ? "Reopen"
                    : "Mark complete"
                  : saved
                    ? "In your plan"
                    : "Add to plan"}
                <I name={saved?.status === "completed" ? "check" : "plus"} />
              </button>
            </div>
          </div>
          <AnimatePresence>
            {reason === item.id && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="reason"
              >
                <b>How we decided</b>
                {page === "overview" && <p>{item.reason}</p>}
                <p>{item.trigger}</p>
                <p>
                  Priority {item.priority}: overdue obligations and required
                  payments come before additional balance reduction. Additional
                  budget: {money(p.budget)}.
                  {item.id === "balance" &&
                    ` Utilization = ${money(a.balance)} ÷ ${money(a.limit)} × 100 = ${a.utilization.toFixed(1)}%.`}
                </p>
                <p>
                  <b>Measurable outcome:</b> {item.outcome}
                </p>
                <p className="muted">{item.limitations}</p>
                <button
                  className="text-button"
                  onClick={() =>
                    ask("Explain this recommendation in simple language", item)
                  }
                >
                  Ask Lift AI
                  <I name="arrow-up-right" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </article>
      );
    });
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link href="/overview" className="brand">
          <span className="brand-mark">
            <I name="steps-bold" />
          </span>
          CreditLift<span className="brand-period">.</span>
        </Link>
        <nav aria-label="Main navigation">
          {nav.map(([href, label, icon]) => (
            <Link
              href={"/" + href}
              key={href}
              aria-label={label}
              title={label}
              className={page === href ? "nav-item active" : "nav-item"}
              aria-current={page === href ? "page" : undefined}
            >
              <I name={icon + "-duotone"} />
              <span className="full-name">{label}</span>
              <span className="short-name">
                {
                  {
                    overview: "Home",
                    "credit-health": "Health",
                    "improvement-plan": "Plan",
                    simulator: "Simulate",
                    progress: "Progress",
                    "loan-review": "Loans",
                  }[href]
                }
              </span>
              {href === "improvement-plan" && pending.length > 0 && (
                <span className="nav-count">{pending.length}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={() => setModal("settings")}>
            <I name="gear-six" />
            <span>Settings & privacy</span>
          </button>
          <button className="user-row" onClick={openProfile}>
            <span className="avatar">{p.name.charAt(0)}</span>
            <span>
              <b>{p.name}</b>
              <small>
                {config.demo ? "Demo workspace" : "Personal workspace"}
              </small>
            </span>
            <I name="caret-up-down" />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{title}</span>
          </div>
          <div className="top-actions">
            <button
              className="icon-button mobile-settings"
              aria-label="Settings and privacy"
              onClick={() => setModal("settings")}
            >
              <I name="gear-six" />
            </button>
            {config.demo && (
              <button
                className="demo-link"
                aria-label="Demo profiles"
                onClick={() => setModal("welcome")}
              >
                <I name="flask-duotone" />
                Demo profiles
              </button>
            )}
            <button
              className="icon-button notification"
              aria-label="Notifications and reminders"
              onClick={() => openReminder()}
            >
              <I name="bell" />
              {store.reminders.length > 0 && (
                <span className="notification-count">
                  {store.reminders.length}
                </span>
              )}
            </button>
            <button
              className={`assistant-launch ${chatOpen ? "is-open" : ""}`}
              onClick={() => setChatOpen(!chatOpen)}
              aria-label={chatOpen ? "Close Lift AI" : "Open Lift AI"}
            >
              <I name={chatOpen ? "x" : "sparkle"} />
              <span>Lift AI</span>
            </button>
            <button
              className="button quiet small-button"
              onClick={() => void exit()}
              aria-label="Log out"
            >
              <I name="sign-out" />
              <span>Log out</span>
            </button>
          </div>
        </header>
        <main id="main-content">
          {error && page !== "profile" && (
            <div className="error-banner" role="alert">
              {error}
              <button
                className="icon-button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <I name="x" />
              </button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <h1>
                {page === "overview"
                  ? p.name + ", here’s your credit overview"
                  : page === "profile"
                    ? "Your financial profile"
                    : page === "simulator"
                    ? "Plan a repayment"
                    : page === "loan-review"
                      ? "Compare loan rates"
                      : page === "progress"
                        ? "Monthly check-ins"
                        : page === "improvement-plan"
                          ? "Your action plan"
                          : "What affects your credit"}
              </h1>
            </div>
            <div className="heading-controls">
              {config.demo && (
                <label className="profile-select">
                  <span className="avatar mini-avatar">
                    {activeDemo.charAt(0)}
                  </span>
                  <select
                    aria-label="Select demo profile"
                    value={activeDemo}
                    onChange={(e) => switchProfile(e.target.value)}
                  >
                    {demoProfiles.map((d) => (
                      <option key={d.name}>{d.name}</option>
                    ))}
                  </select>
                </label>
              )}
              {page !== "profile" && (
                <button className="button quiet" onClick={openProfile}>
                  <I name="pencil-simple" />
                  Edit profile
                </button>
              )}
            </div>
          </div>
          {!ready && (
            <div className="loading" role="status">
              Opening your workspace…
            </div>
          )}
          {(page === "overview" ||
            (page !== "profile" && !nav.some((n) => n[0] === page))) && (
            <>
              <div className="summary-spread">
                <section className="score-print">
                  <div className="print-top">
                    <span>
                      <I name="gauge-duotone" />
                      {showHealth ? "CreditLift health score" : "Credit score"}
                    </span>
                    <Link href="/credit-health" aria-label="View credit health">
                      <I name="arrow-up-right-bold" />
                    </Link>
                  </div>
                  <svg
                    className="engraving"
                    viewBox="0 0 400 180"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    {Array.from({ length: 37 }, (_, i) => (
                      <path
                        key={i}
                        d={`M -10 ${159 + i * 2} C 132 ${-6 + i * 5}, 217 ${290 - i * 3}, 423 ${-10 + i * 3}`}
                      />
                    ))}
                  </svg>
                  <div className="print-value">
                    {p.score ?? health.value ?? "—"}
                    <small> / {showHealth ? 100 : 900}</small>
                  </div>
                  <div className="print-date">
                    {showHealth
                      ? health.reason ||
                        "Illustrative · Bureau score not supplied"
                      : config.demo && p.dataSource === "synthetic"
                        ? "Sample"
                        : "Reported"}{" "}
                    {p.score != null &&
                      new Date(p.scoreDate + "T00:00:00").toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short", year: "numeric" },
                      )}
                  </div>
                  {!showHealth && health.value !== null && (
                    <div className="print-date">
                      CreditLift health · {health.value}/100 (illustrative)
                    </div>
                  )}
                  <div className="ruler" aria-hidden="true">
                    {Array.from({ length: 61 }, (_, i) => (
                      <i
                        key={i}
                        className={
                          (
                            p.score != null
                              ? 300 + i * 10 <= p.score
                              : health.value != null &&
                                i < Math.round((61 * health.value) / 100)
                          )
                            ? "lit"
                            : ""
                        }
                      />
                    ))}
                  </div>
                  <div className="ruler-key">
                    <span>{showHealth ? 0 : 300}</span>
                    <span>{showHealth ? 50 : 600}</span>
                    <span>{showHealth ? 100 : 900}</span>
                  </div>
                </section>
                <section className="decision">
                  <div className="decision-label">
                    <I
                      name={
                        p.overdue
                          ? "warning-circle-duotone"
                          : "credit-card-duotone"
                      }
                    />
                    {p.overdue
                      ? "Overdue balance"
                      : a.utilizationKnown
                        ? "Card utilization"
                        : "Credit profile"}
                  </div>
                  {p.overdue ? (
                    <>
                      <h2>{money(p.overdue)} overdue</h2>
                      <p>
                        Review overdue payments before planning extra
                        repayments.
                      </p>
                    </>
                  ) : a.utilizationKnown &&
                    a.utilization > 30 &&
                    p.budget > 0 ? (
                    <>
                      <h2>
                        {a.utilization.toFixed(0)}%{" "}
                        <I name="arrow-right-thin" />{" "}
                        <em>
                          {(
                            (100 * Math.max(0, a.balance - p.budget)) /
                            a.limit
                          ).toFixed(0)}
                          %
                        </em>
                      </h2>
                      <p>
                        Paying {money(Math.min(p.budget, a.balance))} toward{" "}
                        {money(a.balance)} would reduce utilization if the limit
                        stays fixed and no new charges post.
                      </p>
                    </>
                  ) : (
                    <>
                      <h2>
                        {!a.utilizationKnown
                          ? "Check your card limits"
                          : a.utilization > 30
                            ? "Review your payment dates"
                            : p.missedPayments
                              ? "Make consistency a habit"
                              : "Turn healthy habits into a plan"}
                      </h2>
                      <p>
                        {a.utilizationKnown
                          ? money(a.balance) +
                            " used across a " +
                            money(a.limit) +
                            " limit. Review upcoming payments."
                          : "Add a card limit to calculate utilization."}
                      </p>
                    </>
                  )}
                  <div className="decision-buttons">
                    <Link
                      className="button"
                      href={
                        p.overdue ||
                        !p.budget ||
                        !a.utilizationKnown ||
                        a.utilization <= 30
                          ? "/improvement-plan"
                          : "/simulator"
                      }
                    >
                      {p.overdue ||
                      !p.budget ||
                      !a.utilizationKnown ||
                      a.utilization <= 30
                        ? "View plan"
                        : "Explore a repayment"}
                      <I name="arrow-right" />
                    </Link>
                    <button
                      className="text-button"
                      onClick={() =>
                        ask("What should I prioritize this month?")
                      }
                    >
                      <I name="sparkle-duotone" />
                      Ask Lift AI
                    </button>
                  </div>
                </section>
              </div>
              <div className="ledger">
                <div>
                  <I name="cards-duotone" />
                  <span>Card balance</span>
                  <b>{money(a.balance)}</b>
                </div>
                <button onClick={openProfile}>
                  <I name="wallet-duotone" />
                  <span>Extra monthly budget</span>
                  <b>
                    {money(p.budget)} <I name="pencil-simple" />
                  </b>
                </button>
                <Link href="/improvement-plan">
                  <I name="checks-bold" />
                  <span>Actions done</span>
                  <b>
                    {store.actions.length
                      ? completed.length + " / " + store.actions.length
                      : "Start plan"}
                  </b>
                </Link>
              </div>
              <div className="content-grid">
                <section className="panel">
                  <div className="section-top">
                    <div>
                      <h2>Next steps</h2>
                    </div>
                    <Link href="/improvement-plan" className="text-button">
                      View plan
                      <I name="arrow-up-right" />
                    </Link>
                  </div>
                  {actionRows(suggestions.slice(0, 3))}
                </section>
                <div className="right-stack">
                  <section className="panel trend-panel">
                    <div className="section-top">
                      <h2>Utilization over time</h2>
                      <span className="badge pale">
                        {store.snapshots.length} check-ins
                      </span>
                    </div>
                    <div className="trend-summary">
                      <strong>
                        {a.utilizationKnown
                          ? `${a.utilization.toFixed(0)}%`
                          : "—"}
                      </strong>
                      <span className="muted small">Current utilization</span>
                    </div>
                    <Trend data={store.snapshots} />
                    <Link href="/progress" className="text-button">
                      Explore your progress
                      <I name="arrow-right" />
                    </Link>
                  </section>
                  <section className="next-payment">
                    <div className="inline">
                      <span className="square-icon">
                        <I name="calendar-blank" />
                      </span>
                      <div>
                        <h3>Card payment</h3>
                        <p>
                          {p.cards[0]
                            ? `${money(p.cards[0].minimum)} required on ${new Date(p.cards[0].dueDate + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                            : "Add an account to track payments"}
                        </p>
                      </div>
                    </div>
                    <button
                      className="icon-button"
                      aria-label="Set payment reminder"
                      onClick={() =>
                        openReminder(
                          suggestions.find((x) => x.id.startsWith("payment")),
                        )
                      }
                    >
                      <I name="bell-plus" />
                    </button>
                  </section>
                </div>
              </div>
            </>
          )}
          {page === "profile" && (
            <>
              {needsProfile && (
                <div className="demo-banner" role="status">
                  <span>
                    <I name="user-circle-plus" />
                    Welcome to CreditLift! Complete your financial profile below
                    to unlock your credit overview and repayment plan.
                  </span>
                </div>
              )}
              <ProfileWizard
                demo={config.demo}
                editing={editing}
                setEditing={setEditing}
                saveProfile={() => saveProfile()}
                busy={busy}
                importNotice={importNotice}
                uploadRef={uploadRef}
                importPdf={importPdf}
                error={error}
                onCancel={() =>
                  needsProfile ? router.push("/profile") : router.push("/overview")
                }
              />
            </>
          )}
          {page === "credit-health" && (
            <>
              <div className="health-summary panel">
                <div>
                  <span className="muted">Reported score</span>
                  <strong>{p.score ?? "Not supplied"}</strong>
                </div>
                <div>
                  <span className="muted">Aggregate utilization</span>
                  <strong>
                    {a.utilizationKnown
                      ? `${a.utilization.toFixed(1)}%`
                      : "Unavailable"}
                  </strong>
                </div>
                <div>
                  <span className="muted">Active overdue</span>
                  <strong>{money(p.overdue)}</strong>
                </div>
                <div>
                  <span className="muted">Recent enquiries</span>
                  <strong>{p.enquiries}</strong>
                </div>
              </div>
              <HealthScore profile={p} />
              <div className="factor-grid">
                {a.factors.map((f) => (
                  <section className="panel factor" key={f.id}>
                    <div className="section-top">
                      <h2>{f.title}</h2>
                      <span
                        className={`badge ${f.assessment === "Healthy" ? "positive" : f.assessment === "Needs attention" ? "amber" : "pale"}`}
                      >
                        {f.assessment}
                      </span>
                    </div>
                    <strong className="factor-value">{f.value}</strong>
                    <LiftTip topic={factorTip(f.id, p)} />

                    <details>
                      <summary>How this works</summary>
                      <p>{f.explanation}</p>
                      <p>{f.trigger}</p>
                      <p>{f.action}</p>
                      <p className="muted">{f.limitations}</p>
                    </details>
                    <button
                      className="text-button"
                      onClick={() => ask(`Explain my ${f.title.toLowerCase()}`)}
                    >
                      Ask Lift AI
                      <I name="sparkle" />
                    </button>
                  </section>
                ))}
              </div>
              <section className="panel">
                <div className="section-top">
                  <h2>Account-level utilization</h2>
                  <button className="text-button" onClick={openProfile}>
                    Manage accounts
                    <I name="pencil-simple" />
                  </button>
                </div>
                {!a.cards.length && (
                  <p>
                    No cards reported. You can use CreditLift with a thin credit
                    file.
                  </p>
                )}
                {a.cards.map((c) => (
                  <div className="account-row" key={c.id}>
                    <span className="square-icon">
                      <I name="credit-card" />
                    </span>
                    <div>
                      <h3>{c.name}</h3>
                      <p>
                        {money(c.balance)} / {money(c.limit)} limit
                      </p>
                    </div>
                    <strong>
                      {c.utilization === null
                        ? "Unknown"
                        : `${c.utilization.toFixed(1)}%`}
                    </strong>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "improvement-plan" && (
            <>
              <div className="plan-banner">
                <div>
                  <I name="list-checks" />
                  <span>
                    <b>{pending.length} upcoming steps</b>
                    <small>
                      {completed.length} completed. Task completion never
                      changes bureau history.
                    </small>
                  </span>
                </div>
                <button className="button" onClick={() => void generatePlan()}>
                  <I name="arrows-clockwise" />
                  Generate plan
                </button>
              </div>
              <div className="content-grid">
                <section className="panel">
                  <div className="section-top">
                    <h2>Your action plan</h2>
                    <span className="badge pale">
                      {store.actions.length} steps
                    </span>
                  </div>
                  {store.actions.length ? (
                    actionRows(
                      [...store.actions].sort(
                        (x, y) => x.priority - y.priority,
                      ),
                      true,
                    )
                  ) : (
                    <div className="empty-state">
                      <I name="path" />
                      <h3>A plan starts with one step.</h3>
                      <p>Generate a plan or add a recommendation below.</p>
                      <button
                        className="button"
                        onClick={() => void generatePlan()}
                      >
                        Build my plan
                        <I name="arrow-right" />
                      </button>
                    </div>
                  )}
                </section>
                <aside className="right-stack">
                  <section className="panel budget-panel">
                    <span className="square-icon">
                      <I name="wallet" />
                    </span>
                    <h2>Your affordability guardrail</h2>
                    <strong>
                      {money(p.budget)}
                      <small>/ month additional</small>
                    </strong>
                    <p>
                      Required payments come first. Recommendations share this
                      budget across overdue obligations and extra repayments.
                    </p>
                    <button className="button quiet" onClick={openProfile}>
                      Update budget
                      <I name="pencil-simple" />
                    </button>
                  </section>
                  <section className="panel">
                    <h2>Keep the plan on track</h2>
                    <p>
                      Create a payment, action or monthly check-in reminder.
                    </p>
                    <button
                      className="text-button"
                      onClick={() => openReminder()}
                    >
                      Set a reminder
                      <I name="bell-plus" />
                    </button>
                  </section>
                </aside>
              </div>
              <section className="panel">
                <div className="section-top">
                  <h2>Recommended for you</h2>
                  <button
                    className="text-button"
                    onClick={() =>
                      ask(
                        "Explain the priorities in my current plan and suggest a practical next step.",
                      )
                    }
                  >
                    Ask Lift AI
                    <I name="sparkle" />
                  </button>
                </div>
                <p className="small muted">
                  CreditLift calculates priorities and amounts. Gemini wrote the
                  tips for sample situations. Matching happens on your device.
                </p>
                {actionRows(
                  suggestions.filter(
                    (x) => !store.actions.some((s) => s.id === x.id),
                  ),
                )}
                {suggestions.every((x) =>
                  store.actions.some((s) => s.id === x.id),
                ) && (
                  <p>
                    All current recommendations are in your plan. Update your
                    profile as your circumstances change.
                  </p>
                )}
              </section>
            </>
          )}
          {page === "simulator" && (
            <>
              <div className="simulation-label">
                <I name="flask" />
                <span>Preview only. Your balances stay unchanged.</span>
              </div>
              <div className="simulator-grid">
                <section className="panel simulator-controls">
                  <div className="section-top">
                    <h2>Repayment details</h2>
                    <button
                      className="text-button"
                      onClick={() =>
                        setScenario({
                          oneTime: 0,
                          monthly: 0,
                          spending: 0,
                          months: 6,
                        })
                      }
                    >
                      Reset
                      <I name="arrow-counter-clockwise" />
                    </button>
                  </div>
                  {(
                    [
                      [
                        "oneTime",
                        "One-time extra repayment",
                        Math.max(a.balance, 1000),
                      ],
                      [
                        "monthly",
                        "Monthly extra repayment",
                        Math.max(p.budget * 2, 10000),
                      ],
                      [
                        "spending",
                        "Additional monthly spending",
                        Math.max(a.limit, 10000),
                      ],
                      ["months", "Repayment duration", 24],
                    ] as const
                  ).map(([key, label, max]) => (
                    <div className="slider-field" key={key}>
                      <NumberField
                        label={
                          label + (key === "months" ? " (months)" : " (₹)")
                        }
                        value={scenario[key]}
                        max={key === "months" ? 60 : 1e8}
                        min={key === "months" ? 1 : 0}
                        onChange={(n) =>
                          setScenario((s) => ({
                            ...s,
                            [key]:
                              key === "months"
                                ? Math.min(60, Math.max(1, Math.round(n)))
                                : Math.max(0, n),
                          }))
                        }
                      />
                      <input
                        aria-label={label + " slider"}
                        type="range"
                        min={key === "months" ? 1 : 0}
                        max={max}
                        step={key === "months" ? 1 : 500}
                        value={Math.min(scenario[key], max)}
                        onChange={(e) =>
                          setScenario((s) => ({
                            ...s,
                            [key]: Number(e.target.value),
                          }))
                        }
                      />
                    </div>
                  ))}
                  {scenario.oneTime + scenario.monthly > p.budget && (
                    <p className="inline-warning">
                      <I name="warning" />
                      First-month extra repayment exceeds your {money(
                        p.budget,
                      )}{" "}
                      budget. You can explore it, but reduce it or revise your
                      budget before adding a plan.
                    </p>
                  )}
                  <div className="button-row">
                    <button
                      className="button quiet"
                      onClick={() => void saveScenario()}
                    >
                      <I name="bookmark-simple" />
                      Save scenario
                    </button>
                    <button
                      className="button"
                      disabled={
                        scenario.oneTime + scenario.monthly > p.budget ||
                        scenario.oneTime + scenario.monthly === 0
                      }
                      onClick={() => void saveAction(scenarioAction())}
                    >
                      Add to plan
                      <I name="plus" />
                    </button>
                  </div>
                </section>
                <div className="right-stack">
                  <section className="panel simulation-result">
                    <div className="section-top">
                      <h2>Projected balance</h2>
                      <span className="badge pale">
                        After {scenario.months} months
                      </span>
                    </div>
                    <div className="comparison">
                      <div>
                        <span>Current outstanding</span>
                        <strong>{money(a.balance)}</strong>
                      </div>
                      <I name="arrow-right" />
                      <div>
                        <span>Modeled outstanding</span>
                        <motion.strong
                          key={simulation.balance}
                          initial={{ opacity: 0.5, y: reduce ? 0 : 5 }}
                          animate={{ opacity: 1, y: 0 }}
                        >
                          {money(simulation.balance)}
                        </motion.strong>
                      </div>
                    </div>
                    <div className="chart">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                          data={[
                            { month: -1, balance: a.balance },
                            ...simulation.timeline,
                          ]}
                          margin={{ left: -15, right: 16, top: 15 }}
                        >
                          <CartesianGrid
                            vertical={false}
                            stroke="var(--line)"
                            strokeDasharray="3 5"
                          />
                          <XAxis
                            dataKey="month"
                            tick={{ fontSize: 12 }}
                            tickFormatter={(v) =>
                              v === -1 ? "Now" : v === 0 ? "After" : "M" + v
                            }
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            tick={{ fontSize: 12 }}
                            tickFormatter={(v) =>
                              new Intl.NumberFormat("en-IN", {
                                notation: "compact",
                              }).format(v)
                            }
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            formatter={(v) => money(Number(v))}
                            labelFormatter={(v) =>
                              Number(v) === -1
                                ? "Current balance"
                                : Number(v) === 0
                                  ? "After one-time repayment"
                                  : "Month " + v
                            }
                          />
                          <Area
                            dataKey="balance"
                            stroke="var(--green)"
                            fill="var(--mint)"
                            strokeWidth={3}
                            isAnimationActive={!reduce}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="result-footer">
                      <span>Utilization comparison</span>
                      <strong>
                        {a.utilizationKnown
                          ? `${a.utilization.toFixed(1)}% → ${simulation.utilization.toFixed(1)}%`
                          : "Unavailable without a credit limit"}
                      </strong>
                    </div>
                    {health.value !== null && modeledHealth.value !== null && (
                      <div className="result-footer">
                        <span>CreditLift health (illustrative)</span>
                        <strong>
                          {health.value} → {modeledHealth.value} / 100
                        </strong>
                      </div>
                    )}
                    {p.cards.length > 0 && (
                      <LiftTip
                        topic={simulationTip(
                          a.balance,
                          simulation.balance,
                          scenario.oneTime + scenario.monthly,
                          Math.max(
                            0,
                            p.budget -
                              pending.reduce(
                                (sum, t) => sum + (t.amount ?? 0),
                                0,
                              ),
                          ),
                        )}
                      />
                    )}
                    <button
                      className="text-button"
                      onClick={() =>
                        ask(
                          `Explain this scenario: one-time ${scenario.oneTime}, monthly ${scenario.monthly}, spending ${scenario.spending} over ${scenario.months} months`,
                        )
                      }
                    >
                      Ask Lift AI
                      <I name="sparkle" />
                    </button>
                  </section>
                  <section className="assumptions">
                    <div className="assumption-heading">
                      <I name="info" />
                      <h3>The assumptions behind the numbers</h3>
                    </div>
                    <p>
                      {simulation.assumptions} Payments are allocated across
                      cards in the order shown in your profile. Only utilization
                      changes in the health calculation. No future bureau score
                      is estimated.
                    </p>
                    {simulation.cards.map((c) => (
                      <div className="small" key={c.id}>
                        {c.name}: modeled balance {money(c.balance)}
                      </div>
                    ))}
                  </section>
                </div>
              </div>
              {store.scenarios.length > 0 && (
                <section className="panel">
                  <h2>Saved scenarios</h2>
                  {store.scenarios.map((s, i) => (
                    <div className="account-row" key={s.id}>
                      <div>
                        <h3>Scenario {i + 1}</h3>
                        <p>
                          {money(s.scenario.oneTime)} now +{" "}
                          {money(s.scenario.monthly)}/month, {s.scenario.months}{" "}
                          months
                        </p>
                      </div>
                      <button
                        className="button quiet small-button"
                        onClick={() => {
                          setScenario(s.scenario);
                          flash("Scenario loaded");
                        }}
                      >
                        Load
                        <I name="arrow-up-right" />
                      </button>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
          {page === "progress" && (
            <>
              <div className="section-top progress-heading">
                <p>
                  {config.demo && p.dataSource === "synthetic"
                    ? "Synthetic history for this fictional profile."
                    : "Only your own recorded check-ins are displayed."}
                </p>
                <button className="button" onClick={() => void checkIn()}>
                  <I name="calendar-plus" />
                  Record monthly check-in
                </button>
              </div>
              <LiftTip topic={progressTip(store.snapshots)} />
              {store.snapshots.length > 1 && (
                <section className="insight-strip">
                  <I name="chart-line-up" />
                  <p>
                    <b>Your latest check-in.</b> Outstanding changed from{" "}
                    {money(store.snapshots.at(-2)!.balance)} to{" "}
                    {money(store.snapshots.at(-1)!.balance)}. Utilization moved
                    from {store.snapshots.at(-2)!.utilization.toFixed(1)}% to{" "}
                    {store.snapshots.at(-1)!.utilization.toFixed(1)}%.{" "}
                    {completed.length} tasks are complete. These observations do
                    not establish what caused a score change.
                  </p>
                </section>
              )}
              <div className="factor-grid">
                <section className="panel">
                  <h2>Reported score history</h2>
                  <Trend data={store.snapshots} metric="score" />
                </section>
                <section className="panel">
                  <h2>Credit utilization</h2>
                  <Trend data={store.snapshots} />
                </section>
              </div>
              <section className="panel">
                <div className="section-top">
                  <h2>Your check-ins</h2>
                  <button
                    className="text-button"
                    onClick={() => ask("What has changed since last month?")}
                  >
                    Explain my progress
                    <I name="sparkle" />
                  </button>
                </div>
                {store.snapshots.length === 0 ? (
                  <div className="empty-state">
                    <h3>Your first check-in is a starting point.</h3>
                    <p>
                      Update your profile with reported information, then record
                      a check-in.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Reported score</th>
                            <th>Utilization</th>
                            <th>Outstanding</th>
                            <th>Historical misses</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...store.snapshots].reverse().map((s) => (
                            <tr key={s.date}>
                              <td>{s.date}</td>
                              <td>{s.score ?? "Not supplied"}</td>
                              <td>{s.utilization.toFixed(1)}%</td>
                              <td>{money(s.balance)}</td>
                              <td>{s.missedPayments}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="muted small">
                      Changes are observations. A completed task does not
                      establish the cause of a score change.
                    </p>
                  </>
                )}
              </section>
              <section className="insight-strip">
                <I name="check-circle" />
                <p>
                  <b>{completed.length} tasks completed.</b> Keep your profile
                  up to date so check-ins reflect actual reported balances,
                  rather than simulations.
                </p>
                <button className="text-button" onClick={openProfile}>
                  Update profile
                  <I name="pencil-simple" />
                </button>
              </section>
            </>
          )}
          {page === "loan-review" && (
            <>
              <div className="simulator-grid">
                <section className="panel">
                  <div className="section-top">
                    <h2>Compare your loan</h2>
                    <span className="badge pale">Hypothetical</span>
                  </div>
                  <div className="form-grid">
                    <NumberField
                      label="Outstanding principal (₹)"
                      value={loan.principal}
                      onChange={(n) =>
                        setLoan((s) => ({ ...s, principal: Math.max(0, n) }))
                      }
                    />
                    <NumberField
                      label="Remaining tenure (months)"
                      value={loan.months}
                      min={1}
                      max={600}
                      onChange={(n) =>
                        setLoan((s) => ({
                          ...s,
                          months: Math.min(600, Math.max(1, Math.round(n))),
                        }))
                      }
                    />
                    <NumberField
                      label="Existing annual rate (%)"
                      value={loan.currentRate}
                      step={0.05}
                      max={100}
                      onChange={(n) =>
                        setLoan((s) => ({
                          ...s,
                          currentRate: Math.min(100, Math.max(0, n)),
                        }))
                      }
                    />
                    <NumberField
                      label="Hypothetical annual rate (%)"
                      value={loan.alternativeRate}
                      step={0.05}
                      max={100}
                      onChange={(n) =>
                        setLoan((s) => ({
                          ...s,
                          alternativeRate: Math.min(100, Math.max(0, n)),
                        }))
                      }
                    />
                    <NumberField
                      label="Processing & switching costs (₹)"
                      value={loan.costs}
                      onChange={(n) =>
                        setLoan((s) => ({ ...s, costs: Math.max(0, n) }))
                      }
                    />
                  </div>
                  <p className="muted small">
                    Standard reducing-balance EMI. Same principal and tenure.
                    Assumes fixed rates over the comparison period; excludes
                    taxes and unentered fees.
                  </p>
                  <details>
                    <summary>How is EMI calculated?</summary>
                    <p>
                      EMI = P × r × (1+r)ⁿ ÷ ((1+r)ⁿ − 1), where r is annual
                      rate / 1200. At 0% interest, EMI = P / n.
                    </p>
                  </details>
                </section>
                <section className="loan-result">
                  <I name="bank" />
                  <span>Potential net interest savings</span>
                  <strong>{money(savings.netSavings)}</strong>
                  <p>After {money(loan.costs)} in estimated switching costs</p>
                  <div>
                    <span>Existing calculated EMI</span>
                    <b>{money(savings.currentEmi)}</b>
                  </div>
                  <div>
                    <span>Hypothetical EMI</span>
                    <b>{money(savings.revisedEmi)}</b>
                  </div>
                  <div>
                    <span>Monthly difference</span>
                    <b>{money(savings.monthlyDifference)}</b>
                  </div>
                  <div>
                    <span>Remaining interest difference</span>
                    <b>{money(savings.interestDifference)}</b>
                  </div>
                  <p className="small">
                    An estimate, not an offer. Rates, approval and eligibility
                    depend on lender assessment.
                  </p>
                  <LiftTip
                    topic={loanTip(loan.principal, savings.netSavings)}
                  />
                  <button
                    className="button light"
                    onClick={() => ask("How can I prepare for a loan review?")}
                  >
                    Prepare with Lift AI
                    <I name="sparkle" />
                  </button>
                </section>
              </div>
              <section className="panel">
                <div className="section-top">
                  <h2>Your loan review preparation</h2>
                  <span className="badge pale">Readiness checklist</span>
                </div>
                {[
                  {
                    label: "Review your latest credit report",
                    ready: store.snapshots.length > 0,
                  },
                  {
                    label: "Keep card utilization manageable",
                    ready: a.utilizationKnown && a.utilization <= 30,
                  },
                  {
                    label: "Resolve active overdue obligations",
                    ready: p.overdue === 0,
                  },
                  {
                    label: "Review and resolve reporting inaccuracies",
                    ready: !p.reportingErrors,
                  },
                  {
                    label:
                      "Collect loan statements and compare all switching costs",
                    ready: false,
                  },
                ].map((c) => (
                  <div className="checklist-row" key={c.label}>
                    <I name={c.ready ? "check-circle-fill" : "circle"} />
                    <span>{c.label}</span>
                    <span className="small muted">
                      {c.ready ? "Based on your profile" : "Review needed"}
                    </span>
                  </div>
                ))}
                <p className="muted small">
                  CreditLift is an independent product hypothesis inspired by
                  the preparation journey before loan review.{" "}
                  <a
                    href="https://www.sure.financial/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Explore SURE’s public offering
                  </a>
                  .
                </p>
              </section>
            </>
          )}
          <footer className="workspace-footer">
            <span>
              <I name="lock-key" />
              {config.demo
                ? "Demo changes stay in this browser"
                : "Personal workspace"}
            </span>
            <span>
              {config.demo && p.dataSource === "synthetic"
                ? "Synthetic demo data"
                : "Self-reported financial data"}
              <span className="footer-separator">/</span>Credit education, not a
              score guarantee
            </span>
          </footer>
        </main>
      </div>
      <AnimatePresence>
        {chatOpen && (
          <motion.aside
            className="chat-panel"
            initial={{ opacity: 0, x: reduce ? 0 : 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduce ? 0 : 30 }}
            aria-label="Lift AI assistant"
          >
            <header>
              <div className="inline">
                <span className="assistant-orb">
                  <I name="sparkle" />
                </span>
                <div>
                  <h2>Lift AI</h2>
                  <span className="small muted">
                    Clarity for your next step
                  </span>
                </div>
              </div>
              <div className="inline">
                <button
                  className="icon-button"
                  aria-label="Delete conversation and start new"
                  onClick={() => void clearChat()}
                >
                  <I name="trash" />
                </button>
                <button
                  className="icon-button"
                  aria-label="Close assistant"
                  onClick={() => setChatOpen(false)}
                >
                  <I name="x" />
                </button>
              </div>
            </header>
            <div className="chat-context">
              <I name="stack" />
              <span>
                {p.name}&apos;s profile / {title}
                {selected ? " / Selected recommendation" : ""}
              </span>
            </div>
            <div className="chat-messages" aria-live="polite">
              {!store.messages.length && (
                <div className="chat-welcome">
                  <div className="assistant-orb large">
                    <I name="sparkle" />
                  </div>
                  <h3>
                    Let’s make the numbers
                    <br />
                    make sense.
                  </h3>
                  <p>
                    I can explain your profile, run calculations and help you
                    plan a next step.
                  </p>
                  {[
                    "What should I prioritize this month?",
                    "What happens if I repay ₹5,000?",
                    "How can I prepare for a loan review?",
                    "Create a repayment action",
                  ].map((q) => (
                    <button
                      className="suggested-question"
                      key={q}
                      onClick={() => void sendChat(undefined, q)}
                    >
                      {q}
                      <I name="arrow-up-right" />
                    </button>
                  ))}
                </div>
              )}
              {store.messages.map((m, index) => (
                <div className={"chat-message " + m.role} key={index}>
                  {m.role === "assistant" && (
                    <span className="chat-mode">
                      <I name="sparkle" />
                      {m.mode || "Lift AI"}
                    </span>
                  )}
                  <p>{m.text}</p>
                  {m.proposal && (
                    <div className="proposal">
                      <b>
                        {m.proposal.kind === "action"
                          ? m.proposal.action.title
                          : m.proposal.title}
                      </b>
                      <p>
                        {m.proposal.kind === "reminder"
                          ? `In-app reminder on ${m.proposal.date}`
                          : m.proposal.action.limitations}
                      </p>
                      <button
                        className="button small-button"
                        onClick={() => void confirmProposal(m.proposal!, index)}
                      >
                        Confirm {m.proposal.kind}
                        <I name="check" />
                      </button>
                    </div>
                  )}
                  {m.sources?.map((s) => (
                    <a
                      className="chat-source"
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      key={s.url}
                    >
                      {s.title}
                      <I name="arrow-up-right" />
                    </a>
                  ))}
                </div>
              ))}
              {thinking && (
                <div className="thinking" role="status">
                  <I name="circle-notch" />
                  Working with your current profile…
                </div>
              )}
              <div ref={chatEnd} />
            </div>
            <form className="chat-form" onSubmit={(e) => void sendChat(e)}>
              <label className="sr-only" htmlFor="chat-input">
                Ask Lift AI
              </label>
              <textarea
                id="chat-input"
                value={question}
                maxLength={1500}
                placeholder="Ask about your next step…"
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendChat();
                  }
                }}
              />
              <button
                type="submit"
                className="button icon-button"
                disabled={thinking || !question.trim()}
                aria-label="Send message"
              >
                <I name="arrow-up" />
              </button>
            </form>
            <div className="chat-disclaimer">
              {config.ai
                ? "Gemini with controlled calculations"
                : "Deterministic assistant fallback"}
              <br />
              No score predictions. Review any action before confirming.
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {modal && (
          <Dialog
            title={
              modal === "profile"
                ? "Your financial profile"
                : modal === "settings"
                  ? "Settings & privacy"
                  : modal === "reminders"
                    ? "Reminders"
                    : "Choose your starting point"
            }
            close={() => {
              setModal(null);
              setError("");
            }}
            wide={modal === "profile"}
          >
            {config.demo && modal === "welcome" && (
              <>
                <p className="muted">
                  Explore fictional profiles, or enter your own information
                  manually. Demo information stays in this browser.
                </p>
                <div className="demo-options">
                  {demoProfiles.map((d, i) => (
                    <button
                      key={d.name}
                      onClick={() => {
                        switchProfile(d.name);
                        setModal(null);
                      }}
                    >
                      <span className="avatar">{d.name[0]}</span>
                      <span>
                        <b>{d.name}</b>
                        <small>{d.score} reported score</small>
                        <p>
                          {
                            [
                              "High credit utilization",
                              "Payment consistency",
                              "Preparing for loan review",
                            ][i]
                          }
                        </p>
                      </span>
                      <I name="arrow-right" />
                    </button>
                  ))}
                </div>
                <button
                  className="button quiet full"
                  onClick={() => {
                    draftReady.current = true;
                    setEditing(structuredClone(blank));
                    setImportNotice(
                      "Manual entry. This replaces the current demo profile when you confirm saving.",
                    );
                    setModal(null);
                    router.push("/profile");
                  }}
                >
                  Enter manually
                  <I name="pencil-simple" />
                </button>
                <button
                  className="text-button"
                  onClick={() => {
                    draftReady.current = true;
                    setEditing(structuredClone(blank));
                    setModal(null);
                    router.push("/profile");
                    setImportNotice(
                      "Choose a text-based PDF below. Extracted values require verification.",
                    );
                  }}
                >
                  Import a supported PDF
                  <I name="upload-simple" />
                </button>
              </>
            )}
            {modal === "reminders" && (
              <>
                <p className="muted">
                  Times use Asia/Kolkata. In-app reminders stay available
                  without email credentials.
                </p>
                <form onSubmit={(e) => void saveReminder(e)}>
                  <label className="field">
                    <span>Reminder title</span>
                    <input
                      required
                      maxLength={120}
                      value={reminderDraft.title}
                      onChange={(e) =>
                        setReminderDraft((s) => ({
                          ...s,
                          title: e.target.value,
                        }))
                      }
                    />
                  </label>
                  <div className="form-grid">
                    <label className="field">
                      <span>Reminder date</span>
                      <input
                        required
                        type="date"
                        min={today()}
                        value={reminderDraft.date}
                        onChange={(e) =>
                          setReminderDraft((s) => ({
                            ...s,
                            date: e.target.value,
                          }))
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Channel</span>
                      <select
                        value={reminderDraft.channel}
                        onChange={(e) =>
                          setReminderDraft((s) => ({
                            ...s,
                            channel: e.target.value as "in-app" | "email",
                          }))
                        }
                      >
                        <option value="in-app">In-app</option>
                        <option
                          value="email"
                          disabled={
                            !config.email || config.demo || !store.email
                          }
                        >
                          Email
                          {!config.email
                            ? " — not configured"
                            : !store.email
                              ? " — enable in settings"
                              : ""}
                        </option>
                      </select>
                    </label>
                  </div>
                  <button className="button" type="submit">
                    Save reminder
                    <I name="bell-plus" />
                  </button>
                </form>
                <h3 className="form-section">Your reminders</h3>
                {!store.reminders.length && (
                  <p className="muted">No reminders yet.</p>
                )}
                {store.reminders.map((r) => (
                  <div className="reminder-row" key={r.id}>
                    <div>
                      <b>{r.title}</b>
                      <p>
                        {r.date} / {r.channel} /{" "}
                        {r.channel === "in-app"
                          ? r.date <= today()
                            ? "Due"
                            : "Upcoming"
                          : r.status}
                      </p>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={`Edit ${r.title}`}
                      onClick={() => setReminderDraft(r)}
                    >
                      <I name="pencil-simple" />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${r.title}`}
                      onClick={() => void deleteReminder(r.id)}
                    >
                      <I name="trash" />
                    </button>
                  </div>
                ))}
                {error && (
                  <p className="danger-text" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
            {modal === "settings" && (
              <>
                <div className="settings-row">
                  <div>
                    <h3>
                      {config.demo
                        ? "Guest demonstration"
                        : "Signed-in account"}
                    </h3>
                    <p>
                      {config.demo
                        ? "Demo profiles are isolated in this browser."
                        : "Account records are persisted in MongoDB."}
                    </p>
                  </div>
                  {config.demo ? (
                    <button
                      className="button quiet"
                      disabled={!config.googleEnabled}
                      onClick={() => void exit(true)}
                    >
                      Google sign-in
                      <I name="google-logo" />
                    </button>
                  ) : (
                    <button
                      className="button quiet"
                      onClick={() => void exit()}
                    >
                      Sign out
                      <I name="sign-out" />
                    </button>
                  )}
                </div>
                {config.demo && (
                  <button className="text-button" onClick={() => void exit()}>
                    Sign out
                  </button>
                )}
                {!config.googleEnabled && (
                  <p className="muted small">
                    Google sign-in requires Auth.js credentials, AUTH_SECRET and
                    MongoDB.
                  </p>
                )}
                <div className="settings-row">
                  <div>
                    <h3>Email reminders</h3>
                    <p>
                      {config.email
                        ? "Send generic reminders only. No financial amounts in emails."
                        : "Resend is not configured. In-app reminders work normally."}
                    </p>
                  </div>
                  <input
                    aria-label="Enable email reminders"
                    type="checkbox"
                    disabled={config.demo || !config.email}
                    checked={store.email}
                    onChange={async (e) => {
                      const email = e.target.checked;
                      try {
                        await api("settings", "PUT", {
                          email,
                          timezone: "Asia/Kolkata",
                        });
                        setStore((s) => ({ ...s, email }));
                        flash("Preferences saved");
                      } catch (e) {
                        setError((e as Error).message);
                      }
                    }}
                  />
                </div>
                <div className="settings-row">
                  <div>
                    <h3>AI context & retention</h3>
                    <p>
                      {config.ai
                        ? "Gemini is configured."
                        : "Deterministic fallback is active."}{" "}
                      Only minimal financial context is sent. Names, email and
                      raw reports are excluded.{" "}
                      {config.demo
                        ? "Demo chats stay in this browser until you leave or delete them."
                        : "Server chat retention is 30 days."}
                    </p>
                  </div>
                </div>
                <button
                  className="button quiet"
                  onClick={() => void clearChat()}
                >
                  Delete conversation
                  <I name="trash" />
                </button>
                <div className="settings-row">
                  <div>
                    <h3>
                      {config.demo ? "Reset this demo" : "Delete account data"}
                    </h3>
                    <p>
                      {config.demo
                        ? "Restore the fictional profile and clear its local actions and conversations."
                        : "Permanently deletes your stored financial profile, snapshots, actions, reminders and chat."}
                    </p>
                  </div>
                </div>
                <button
                  className="button danger"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        config.demo
                          ? "Reset the current demo profile?"
                          : "Permanently delete all your CreditLift data?",
                      )
                    )
                      return;
                    try {
                      if (config.demo) {
                        const next = seed(
                          Math.max(
                            0,
                            demoProfiles.findIndex(
                              (d) => d.name === activeDemo,
                            ),
                          ),
                        );
                        setStore(next);
                        setModal(null);
                        flash("Demo reset");
                      } else {
                        await api("profile", "DELETE");
                        await exit();
                      }
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  {config.demo ? "Reset demo" : "Delete all account data"}
                  <I name="trash" />
                </button>
                {error && (
                  <p className="danger-text" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </Dialog>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <I name="check-circle-fill" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
