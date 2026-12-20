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

// market: post from this browser, two neighbours race to claim, poster confirms pickup
await page.getByRole("link", { name: "Market" }).first().click();
await page.getByRole("heading", { name: "Neighbourhood market" }).waitFor();
await page.getByRole("button", { name: "Reset the market" }).click();
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Post", exact: true }).first().click();
const form = page.getByRole("dialog");
await form.getByLabel("Your name").fill("Salma");
await form.getByLabel("Neighbourhood (public)").fill("Résidence Al Amal");
await form.getByLabel(/Pickup address/).fill("Building B, apt 4, 2nd floor");
await form.getByRole("checkbox").check();
const posted = (await form.getByLabel("Item from your fridge").locator("option:checked").innerText()).replace(/ \(.*\)$/, "");
await form.getByRole("button", { name: "Post for free" }).click();
await page.getByText("Waiting for a neighbour").first().waitFor();
check(true, `Posted "${posted}" on the market`);

const buyer = await (await browser.newContext()).newPage();
const rival = await (await browser.newContext()).newPage();
for (const p of [buyer, rival]) {
  await p.goto(`${base}/share`);
  await p.getByText(posted, { exact: false }).first().waitFor();
}
const row = (p) => p.getByRole("listitem").filter({ hasText: posted }).first();
check(!(await rival.content()).includes("apt 4"), "Exact address hidden before claiming");
await row(buyer).getByRole("button", { name: "Claim" }).click();
await buyer.getByPlaceholder("Your first name").fill("Youssef");
await buyer.getByRole("button", { name: "Claim it" }).click();
await buyer.getByRole("heading", { name: "Your pickups" }).waitFor();
check((await buyer.content()).includes("apt 4"), "Claimer sees the pickup address");

await row(rival).getByRole("button", { name: "Claim" }).click();
await rival.getByPlaceholder("Your first name").fill("Nadia");
await rival.getByRole("button", { name: "Claim it" }).click();
await rival.waitForTimeout(800);
check((await rival.getByRole("status").last().innerText()).includes("Too late"), "Second claimer loses the race");
await rival.screenshot({ path: `${dir}/e2e-market-rival.png` });

await page.getByText(/Youssef claimed it/).waitFor({ timeout: 8000 });
await page.screenshot({ path: `${dir}/e2e-market-poster.png` });
await page.getByRole("button", { name: "Picked up" }).click();
await page.waitForTimeout(600);
check((await page.getByRole("status").innerText()).includes("picked up"), "Poster confirms the pickup");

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
