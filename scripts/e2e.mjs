// Click-through test of the demo flow. Usage: node scripts/e2e.mjs [baseUrl] [shotDir]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3100";
const dir = process.argv[3] ?? ".";
const browser = await chromium.launch({ executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const check = (ok, msg) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${msg}`);
  if (!ok) process.exitCode = 1;
};
const h1 = () => page.locator("h1").first().innerText();

await page.goto(base);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByRole("heading", { level: 1 }).waitFor();
check((await h1()).startsWith("3 things"), `Today headline: "${await h1()}"`);

// open the most urgent jar
await page.getByRole("button", { name: /^Milk,/ }).click();
await page.getByRole("dialog").waitFor();
const dialogText = await page.getByRole("dialog").innerText();
check(dialogText.includes("99") && dialogText.includes("Use today"), "Milk panel shows score 99, Use today");
check(/opened/i.test(dialogText), "Milk panel explains 'opened'");
const titleColor = await page.getByRole("dialog").locator("h2").first().evaluate((el) => getComputedStyle(el).color);
check(titleColor !== "rgb(255, 255, 255)", `Panel title is readable (color ${titleColor})`);
await page.screenshot({ path: `${dir}/e2e-panel.png` });

await page.getByRole("button", { name: "We ate it" }).click();
await page.waitForTimeout(600);
check((await h1()).startsWith("2 things"), `After eating milk: "${await h1()}"`);
check((await page.getByRole("status").innerText()).includes("Milk eaten"), "Toast confirms Milk eaten");

// simulate time passing
await page.getByRole("button", { name: "Simulate +1 day" }).click();
await page.waitForTimeout(900);
check(/things? to rescue/.test(await h1()), `After +1 day: "${await h1()}"`);
await page.screenshot({ path: `${dir}/e2e-day2.png` });

// add food from a preset
await page.getByRole("button", { name: "Add food" }).first().click();
await page.getByRole("button", { name: "Bananas", exact: true }).click();
await page.getByRole("button", { name: "Add to fridge" }).click();
await page.waitForTimeout(600);
check((await page.getByRole("status").innerText()).includes("Bananas added"), "Preset Bananas added");

// cook the top recipe
await page.getByRole("link", { name: "Recipes" }).first().click();
await page.getByRole("heading", { name: "Cook what's at risk" }).waitFor();
await page.getByRole("button", { name: "We cooked it" }).first().click();
await page.waitForTimeout(600);
check(/cooked: \d+ item/.test(await page.getByRole("status").innerText()), "Cooking a recipe rescues items");

// share an item, then mark collected
await page.getByRole("link", { name: "Share" }).first().click();
await page.getByRole("heading", { name: "Share before it spoils" }).waitFor();
await page.getByRole("button", { name: "Share", exact: true }).first().click();
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Mark as collected" }).first().click();
await page.waitForTimeout(500);
check((await page.getByRole("status").innerText()).includes("collected"), "Own donation marked collected");

// impact reflects the actions
await page.getByRole("link", { name: "Impact" }).first().click();
await page.getByRole("heading", { level: 1 }).waitFor();
const thisWeek = await page.locator("text=This week").locator("..").innerText();
check(!thisWeek.includes("0.0 / 0.0"), `Impact this week updated: ${thisWeek.replace(/\s+/g, " ")}`);
await page.screenshot({ path: `${dir}/e2e-impact.png` });

// persistence
await page.reload();
await page.getByRole("heading", { level: 1 }).waitFor();
const after = await page.locator("text=This week").locator("..").innerText();
check(after === thisWeek, "State survives a reload (localStorage)");

check(errors.length === 0, `No console errors${errors.length ? ": " + errors.join(" | ") : ""}`);
await browser.close();
