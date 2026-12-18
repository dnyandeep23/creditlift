import puppeteer from "puppeteer-core";
import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://localhost:3000";
const browser = await puppeteer.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function textButton(text, exact = false) {
  const buttons = await page.$$("button");
  for (const b of buttons) {
    const label = await b.evaluate((e) => e.textContent);
    if (exact ? label.trim() === text : label.includes(text)) {
      await b.click();
      return;
    }
  }
  throw new Error("Missing button: " + text);
}
async function waitText(text) {
  console.log("Checking:", text);
  await page.waitForFunction(
    (t) => document.body.innerText.includes(t),
    {},
    text,
  );
}
async function route(path) {
  await page.goto(base + path, { waitUntil: "networkidle2" });
  await page.waitForFunction(
    () => !document.body.innerText.includes("Opening your workspace"),
  );
}
try {
  await page.setViewport({ width: 1440, height: 900 });
  await route("/overview");
  await waitText("Continue with demo user");
  assert.equal(await page.$(".entry-list"), null);
  await textButton("Continue with demo user");
  await waitText("Priya");
  await textButton("Back");
  await textButton("Continue with demo user");
  await waitText("Use this profile");
  await textButton("Use this profile");
  await page.waitForSelector(".demo-link");
  await waitText("680");
  await page.select('select[aria-label="Select demo profile"]', "Priya");
  await waitText("710");
  await waitText("Make consistency");
  await page.select('select[aria-label="Select demo profile"]', "Arjun");
  await waitText("765");
  await waitText("Turn healthy habits");
  await page.select('select[aria-label="Select demo profile"]', "Rahul");
  await waitText("680");
  await textButton("Edit profile");
  await page.waitForSelector("[role=dialog]");
  const input = await page.$("[role=dialog] .field input");
  await input.focus();
  await input.evaluate((e) => e.select());
  await input.type("Rahul edited", { delay: 15 });
  assert.equal(await input.evaluate((e) => e.value), "Rahul edited");
  await textButton("Save profile", true);
  await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
  await waitText("Rahul edited,");
  await page.reload({ waitUntil: "networkidle2" });
  await waitText("Rahul edited,");
  await textButton("Why this recommendation?");
  await waitText("How we decided");
  await route("/improvement-plan");
  await textButton("Generate plan");
  await waitText("Mark complete");
  await textButton("Mark complete");
  await waitText("Reopen");
  await route("/simulator");
  assert.ok((await page.$$("input[type=range]")).length === 4);
  await waitText("₹35,000");
  await textButton("Save scenario");
  await waitText("Saved scenarios");
  await textButton("Open Lift AI", true).catch(async () => {
    await page.click('[aria-label="Open Lift AI"]');
  });
  await page.type("#chat-input", "What happens if I repay ₹5,000?");
  await page.click('[aria-label="Send message"]');
  await waitText("Deterministic fallback");
  await waitText("70.0%");
  await page.type("#chat-input", "Create a repayment action");
  await page.click('[aria-label="Send message"]');
  await waitText("Confirm action");
  assert.ok(await page.$(".proposal"));
  await textButton("Confirm action");
  await waitText("Action saved to your improvement plan");
  await page.click('[aria-label="Close assistant"]');
  await route("/progress");
  await textButton("Record monthly check-in");
  await waitText("Check-in saved");
  await route("/loan-review");
  await waitText("Potential net interest savings");
  assert.ok((await page.$$("input[type=number]")).length === 5);
  await page.click('[aria-label="Notifications and reminders"]');
  await page.waitForSelector("[role=dialog]");
  await textButton("Save reminder", true);
  await waitText("Reminder saved");
  await route("/credit-health");
  await waitText("Account-level utilization");
  const profile = await page.evaluate(
    () => JSON.parse(localStorage.getItem("creditlift-demo-Rahul")).profile,
  );
  const cookie = (await browser.cookies())
    .map((c) => c.name + "=" + c.value)
    .join("; ");
  const invalid = await fetch(base + "/api/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      cookie,
      "x-forwarded-for": "e2e-validation",
    },
    body: JSON.stringify({ ...profile, budget: -1 }),
  });
  assert.equal(invalid.status, 400);
  const ownership = await fetch(base + "/api/actions", {
    headers: {
      "x-user-id": "different-owner",
      "x-forwarded-for": "e2e-ownership",
    },
  });
  assert.equal(ownership.status, 401);
  const cron = await fetch(base + "/api/cron/reminders");
  assert.equal(cron.status, 401);
  const crossOrigin = await fetch(base + "/api/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      origin: "https://untrusted.example",
      "x-forwarded-for": "e2e-origin",
    },
    body: JSON.stringify(profile),
  });
  assert.equal(crossOrigin.status, 403);
  const pdfForm = new FormData();
  pdfForm.set(
    "file",
    new Blob(
      [await (await fetch(base + "/sample-credit-report.pdf")).arrayBuffer()],
      { type: "application/pdf" },
    ),
    "sample.pdf",
  );
  const pdf = await fetch(base + "/api/credit/upload", {
    method: "POST",
    headers: { cookie, "x-forwarded-for": "e2e-pdf" },
    body: pdfForm,
  });
  assert.equal(pdf.status, 200);
  assert.equal((await pdf.json()).extracted.balance, 40000);
  await page.setViewport({ width: 390, height: 844 });
  await route("/overview");
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.click('[aria-label="Settings and privacy"]');
  await waitText("Settings & privacy");
  await page.click('[aria-label="Close dialog"]');
  await page.waitForFunction(() => !document.querySelector("[role=dialog]"));
  await page.click('[aria-label="Open Lift AI"]');
  await page.waitForSelector(".chat-panel");
  await page.waitForFunction(
    () =>
      document.querySelector(".chat-panel").getBoundingClientRect().right <=
      innerWidth,
  );
  await page.click('[aria-label="Close assistant"]');
  for (const path of [
    "/credit-health",
    "/improvement-plan",
    "/simulator",
    "/progress",
    "/loan-review",
  ]) {
    await route(path);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `Mobile overflow at ${path}`,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: six routes, three profiles, persisted profile edit, dialog typing, explanation, plan completion, simulator, saved scenario, assistant calculation/proposal, check-in, loan calculator, reminder, mobile layout/settings/chat, and no page errors.",
  );
} catch (error) {
  console.error(
    await page.evaluate(() => ({
      invalid: [...document.querySelectorAll("input:invalid")].map((e) => ({
        name: e.closest("label")?.innerText,
        value: e.value,
        reason: e.validationMessage,
      })),
      dialog: document.querySelector("[role=dialog]")?.innerText,
      errors: document.querySelector(".error-banner")?.innerText,
    })),
  );
  throw error;
} finally {
  await browser.close();
}
