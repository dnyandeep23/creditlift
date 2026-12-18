"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./landing.module.css";

export function LandingSurface({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const site = root.current!;
    const motion = matchMedia("(prefers-reduced-motion: no-preference)");
    const card = site.querySelector<HTMLElement>("figure")!;
    const layers = Array.from(
      card.querySelectorAll<HTMLElement>("[data-depth]"),
      (el) => ({ el, speed: Number(el.dataset.depth) }),
    );
    const score = card.querySelector("strong")!;
    const usage = card.querySelector("b")!;
    const bar = card.querySelector("i")!;
    const links = Array.from(
      site.querySelectorAll<HTMLAnchorElement>('nav a[href^="#"]'),
    );
    const sections = links.map((link) => site.querySelector(link.hash)!);
    const features = Array.from(
      site.querySelectorAll<HTMLElement>("#features article"),
    );
    const descriptions = features.map((item) => item.firstElementChild!);
    const slider = site.querySelector<HTMLInputElement>("#payment")!;
    const simulator = features.findIndex((item) => item.contains(slider));
    function focusSlider() {
      if (pinned && active !== simulator)
        descriptions[simulator].scrollIntoView({
          block: "center",
          behavior: "instant",
        });
    }
    slider.addEventListener("focus", focusSlider);
    const chart = site.querySelector<HTMLElement>("[data-chart]")!;
    let centers: number[] = [],
      starts: number[] = [],
      height = 0,
      heroEnd = 0;
    let pinned = false;
    let frame = 0,
      countFrame = 0,
      active = -1,
      current = -2,
      previous = -1;
    function paint() {
      frame = 0;
      const y = window.scrollY;
      const offset = Math.min(heroEnd, Math.max(0, y));
      if (motion.matches && offset !== previous) {
        card.style.transform = "translate3d(0," + offset * 0.045 + "px,0)";
        for (const { el, speed } of layers) {
          const travel = Math.min(offset, 360) * speed;
          el.style.transform =
            "translate3d(" + travel * 0.25 + "px," + travel + "px,0)";
        }
        previous = offset;
      }
      const section = starts.findIndex(
        (start, i) => y + height * 0.36 >= start && y + height * 0.36 < ends[i],
      );
      if (section !== current) {
        links.forEach((link, i) => {
          if (i === section) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        });
        current = section;
      }
      const focus = y + height * 0.52;
      const index = centers.reduce(
        (best, center, i) =>
          Math.abs(center - focus) < Math.abs(centers[best] - focus) ? i : best,
        0,
      );
      if (index !== active) {
        if (pinned && active === simulator && document.activeElement === slider)
          slider.blur();
        features[active]?.removeAttribute("data-active");
        features[index].setAttribute("data-active", "");
        active = index;
      }
      if (
        pinned &&
        features[index].contains(chart) &&
        !chart.hasAttribute("data-drawn")
      )
        chart.dataset.drawn = "";
    }
    let ends: number[] = [];
    function measure() {
      const y = window.scrollY;
      height = innerHeight;
      pinned =
        getComputedStyle(chart.closest("[data-preview]")!).position ===
        "sticky";
      heroEnd = card.parentElement!.getBoundingClientRect().bottom + y;
      const bounds = sections.map((el) => el.getBoundingClientRect());
      starts = bounds.map((rect) => rect.top + y);
      ends = bounds.map((rect) => rect.bottom + y);
      centers = descriptions.map((el) => {
        const r = el.getBoundingClientRect();
        return r.top + y + r.height / 2;
      });
      schedule();
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    const resize = new ResizeObserver(measure);
    resize.observe(site);
    descriptions.forEach((el) => resize.observe(el));
    site.dataset.ready = "";
    measure();
    cancelAnimationFrame(frame);
    paint();

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    const reveals = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-shown", "");
          reveals.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -5% 0px" },
    );
    const targets = site.querySelectorAll<HTMLElement>("[data-reveal]");
    targets.forEach((el) => reveals.observe(el));
    const draw = new IntersectionObserver(
      (entries) => {
        if (!pinned && entries.some((e) => e.isIntersecting)) {
          chart.dataset.drawn = "";
          draw.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    draw.observe(chart);
    function update(t: number) {
      score.textContent = String(Math.round(300 + 380 * t));
      usage.textContent = Math.round(80 - 10 * t) + "%";
      bar.style.transform = "scaleX(" + (0.8 - 0.1 * t) + ")";
    }
    function settle() {
      cancelAnimationFrame(countFrame);
      update(1);
      previous = -1;
      card.style.transform = "";
      for (const { el } of layers) el.style.transform = "";
      schedule();
    }
    motion.addEventListener("change", settle);
    const intro = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      intro.disconnect();
      if (!motion.matches) return;
      const start = performance.now();
      function tick(now: number) {
        const t = Math.min(1, Math.max(0, (now - start) / 1250));
        update(1 - (1 - t) ** 3);
        if (t < 1) countFrame = requestAnimationFrame(tick);
      }
      countFrame = requestAnimationFrame(tick);
    });
    intro.observe(card);
    return () => {
      slider.removeEventListener("focus", focusSlider);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", settle);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(countFrame);
      resize.disconnect();
      intro.disconnect();
      reveals.disconnect();
      draw.disconnect();
      delete site.dataset.ready;
    };
  }, []);
  return (
    <div ref={root} className={s.site}>
      {children}
    </div>
  );
}

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export function SimulatorPreview() {
  const [payment, setPayment] = useState(5000);
  const balance = 40000 - payment;
  return (
    <>
      <label htmlFor="payment" className={s.row}>
        Repayment <strong>{rupees.format(payment)}</strong>
      </label>
      <input
        id="payment"
        type="range"
        min="0"
        max="40000"
        step="500"
        value={payment}
        aria-valuetext={rupees.format(payment)}
        onChange={(event) => setPayment(event.currentTarget.valueAsNumber)}
      />
      <output htmlFor="payment">
        <span className={s.row}>
          Projected balance <b>{rupees.format(balance)}</b>
        </span>
        <span className={s.row}>
          Utilization <b>{balance / 500}%</b>
        </span>
      </output>
      <div className={s.track}>
        <i style={{ transform: "scaleX(" + balance / 50000 + ")" }} />
      </div>
      <small>₹40,000 balance · ₹50,000 limit</small>
    </>
  );
}
