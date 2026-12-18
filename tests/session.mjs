import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { encode } from "next-auth/jwt";
import puppeteer from "puppeteer-core";
import { setTimeout as delay } from "node:timers/promises";
import { existsSync } from "node:fs";

// Run only in an isolated production build with no project secrets.
assert(
  ![".env", ".env.local", ".env.production", ".env.production.local"].some(
    (f) => existsSync(f),
  ),
);
const secret = randomBytes(32).toString("hex");
const base = "http://127.0.0.1:3497";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3497"],
  {
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      AUTH_SECRET: secret,
      AUTH_TRUST_HOST: "true",
      DEMO_MODE: "true",
      AUTH_GOOGLE_ID: "test",
      AUTH_GOOGLE_SECRET: "test",
      MONGODB_URI: "mongodb://127.0.0.1:1/test",
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: "inherit",
  },
);
let browser;
try {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Test server failed");
    if (await fetch(base).catch(() => null)) break;
    await delay(150);
  }
  assert.equal((await fetch(base + "/api/config")).status, 401);
  browser = await puppeteer.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => console.error(e.message));
  const wait = async (text) => {
    console.log("Checking", text);
    await page.waitForFunction(
      (s) => document.body.innerText.includes(s),
      {},
      text,
    );
  };
  const click = async (text) => {
    await wait(text);
    await page.evaluate(
      (s) =>
        [...document.querySelectorAll("button")]
          .find((b) => b.textContent.trim() === s)
          .click(),
      text,
    );
  };
  const visit = async (path) => {
    await page.goto(base + path, { waitUntil: "networkidle2" });
    await page.waitForFunction(
      () => !document.body.innerText.includes("Opening your workspace"),
    );
  };
  await page.setViewport({ width: 390, height: 844 });
  for (const width of [320, 360, 390, 768, 1280, 1920, 1366]) {
    await page.setViewport({ width, height: 844 });
    await visit("/");
    await page.waitForSelector("main h1");
    assert.equal(
      await page.evaluate(
        () => document.querySelectorAll("main>section").length,
      ),
      6,
    );
    assert.equal(
      await page.evaluate(
        () => document.querySelectorAll("#features article").length,
      ),
      6,
    );
    assert.equal(
      await page.evaluate(() => document.querySelectorAll("#how li").length),
      4,
    );
    assert.equal(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll("main article, nav a,main h1,figure"),
          ].every((e) => e.getBoundingClientRect().right <= innerWidth + 1),
      ),
      true,
    );
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.querySelector("header")).position,
      ),
      "sticky",
    );
  }
  await page.waitForFunction(
    () =>
      document.querySelector("figure strong").textContent === "680" &&
      document.querySelector("figure b").textContent === "70%",
  );
  const scrollFeature = async (n) => {
    await page.evaluate(
      (i) =>
        document
          .querySelectorAll("#features article")
          [i].firstElementChild.scrollIntoView({
            block: "center",
            behavior: "instant",
          }),
      n,
    );
    await page.waitForFunction(
      (i) =>
        document
          .querySelectorAll("#features article")
          [i].hasAttribute("data-active"),
      {},
      n,
    );
    await delay(380);
  };
  await scrollFeature(2);
  assert.equal(
    await page.$eval(
      "[data-active] [data-preview]",
      (e) => getComputedStyle(e).position,
    ),
    "sticky",
  );
  assert.ok(await page.$('nav a[href="#features"][aria-current]'));
  await page.focus("#payment");
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(
    () =>
      document.querySelector("output").textContent.includes("₹34,500") &&
      document.querySelector("output").textContent.includes("69%"),
  );
  await scrollFeature(3);
  await page.waitForSelector("[data-active] [data-drawn]");
  await page.click('nav a[href="#how"]');
  await page.waitForSelector('nav a[href="#how"][aria-current]');
  await page.emulateMediaFeatures([
    { name: "prefers-reduced-motion", value: "reduce" },
  ]);
  await visit("/");
  assert.equal(
    await page.$eval("[data-preview]", (e) => getComputedStyle(e).position),
    "static",
  );
  assert.equal(
    await page.$eval("figure", (e) => getComputedStyle(e).transform),
    "none",
  );
  await page.emulateMediaFeatures([]);
  await page.setViewport({ width: 390, height: 844 });
  await page.click('nav a[href="/overview"]');
  await wait("Continue with demo user");
  await visit("/progress");
  await click("Continue with demo user");
  await page.waitForSelector(".entry-list article");
  assert.equal((await page.$$(".entry-list article")).length, 3);
  await click("Back");
  await click("Continue with demo user");
  await wait("Priya");
  await page.click(".entry-list article:nth-child(2) button");
  await page.waitForSelector(".demo-link");
  await wait("710");
  await visit("/");
  assert.equal(new URL(page.url()).pathname, "/overview");
  await page.waitForSelector(".demo-link");
  await visit("/progress");
  await wait("Synthetic history");
  await page.click(".mobile-settings");
  await click("Sign out");
  await wait("Continue with demo user");
  assert.equal(await page.$(".entry-list"), null);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("creditlift-active")),
    null,
  );
  await visit("/");
  await page.click('a[href="/overview?demo=1"]');
  await page.waitForSelector(".entry-list article");
  await click("Use this profile");
  await page.waitForSelector(".demo-link");
  await wait("680");
  await page.waitForSelector(".action-copy .lift-tip");
  await page.setViewport({ width: 1280, height: 900 });
  await click("Edit profile");
  await page.waitForSelector(".account-face input");
  await wait("64 / 100");
  await page.evaluate(() => {
    const field = document.querySelectorAll(
      ".account-face input[type=number]",
    )[1];
    field.focus();
    field.select();
  });
  await page.keyboard.type("35000");
  await wait("67 / 100");
  await page.evaluate(() => {
    const field = document.querySelectorAll(
      ".account-face input[type=number]",
    )[1];
    field.focus();
    field.select();
  });
  await page.keyboard.type("40000");
  await wait("64 / 100");
  for (const [i, amount] of ["1250", "600"].entries()) {
    const books = await page.$$(".purchase-book");
    await books[i].$eval("button", (el) => el.click());
    const field = await books[i].waitForSelector("input[type=number]");
    await field.type(amount);
    await wait(i === 0 ? "₹1,250" : "₹600");
  }
  for (const width of [360, 768, 1280]) {
    await page.setViewport({ width, height: 850 });
    assert.deepEqual(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            ".dialog,.account-face,.purchase-book,.purchase-row",
          ),
        ]
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.className),
      ),
      [],
    );
  }
  await click("Save profile");
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  await visit("/overview");
  await click("Edit profile");
  await page.waitForSelector(".purchase-row");
  assert.deepEqual(
    await page.$$eval(".purchase-row input[type=number]", (nodes) =>
      nodes.map((n) => n.value),
    ),
    ["1250", "600"],
  );
  await click("Remove purchase");
  await page.waitForFunction(
    () => document.querySelectorAll(".purchase-row").length === 1,
  );
  await click("Cancel");
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  // A fresh Auth.js test fixture replaces only the external Google exchange.
  const name = "authjs.session-token";
  const value = await encode({
    secret,
    salt: name,
    token: { sub: "google:fixture", name: "Test owner", authMode: "user" },
  });
  await browser.setCookie({
    name,
    value,
    url: base,
    httpOnly: true,
    sameSite: "Lax",
  });
  const config = await page.evaluate(
    async () => await (await fetch("/api/config")).json(),
  );
  assert.equal(config.authMode, "user");
  assert.equal(config.demo, false);
  assert.equal(
    await page.evaluate(
      async () =>
        (
          await fetch("/api/profile", {
            headers: { "x-creditlift-mode": "demo" },
          })
        ).status,
    ),
    409,
  );
  let fresh = true;
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (
      url.origin === base &&
      /^\/api\/(profile|actions|progress|reminders|assistant\/history|simulations\/saved)$/.test(
        url.pathname,
      )
    ) {
      const profile = fresh
        ? null
        : {
            name: "Test owner",
            score: null,
            scoreDate: "2026-12-01",
            cards: [],
            loans: [],
            missedPayments: 0,
            overdue: 0,
            enquiries: 0,
            historyYears: 0,
            budget: 0,
            reportingErrors: false,
            dataSource: "manual",
          };
      return req.respond({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(
          url.pathname === "/api/profile"
            ? { profile, preferences: { email: false } }
            : [],
        ),
      });
    }
    return req.continue();
  });
  const clean = async () => {
    assert.doesNotMatch(
      await page.evaluate(() => document.body.innerText),
      /demo|synthetic|fictional|Rahul|Priya|Arjun/i,
    );
    assert.equal(
      await page.$(
        ".demo-link,.profile-select,[href='/sample-credit-report.pdf']",
      ),
      null,
    );
  };
  await visit("/");
  assert.equal(new URL(page.url()).pathname, "/overview");
  await wait("Your financial profile");
  await clean();
  assert.equal(await page.$eval('input[min="300"]', (e) => e.value), "");
  assert.equal(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) => k.startsWith("creditlift-demo"))
          .length,
    ),
    0,
  );
  fresh = false;
  await page.setViewport({ width: 1366, height: 820 });
  for (const path of [
    "overview",
    "credit-health",
    "simulator",
    "improvement-plan",
    "progress",
    "loan-review",
  ]) {
    console.log(path);
    await visit("/" + path);
    await wait("Personal workspace");
    await clean();
  }
  await page.click('[aria-label="Open Lift AI"]');
  await page.waitForSelector('[aria-label="Lift AI assistant"]');
  await clean();
  await page.click('[aria-label="Close assistant"]');
  await page.click(".sidebar-bottom .nav-item");
  await wait("Signed-in account");
  await clean();
  await click("Sign out");
  await wait("Continue with demo user");
  assert.equal(
    await page.evaluate(async () => (await fetch("/api/config")).status),
    401,
  );
  console.log("PASS session boundaries");
} finally {
  await browser?.close();
  server.kill();
}
