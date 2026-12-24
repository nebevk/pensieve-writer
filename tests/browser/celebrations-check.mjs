// Checks Eva's own days on Home (VW-4): on her name day and her birthday, every year, the greeting wishes her well
// in place of the words of encouragement, in Slovenian and English; at midnight it goes back to them by itself.
// The birthday here is made up: hers is only in the settings on her computer.
// Usage: node celebrations-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
await page.harness({ keep: true });
// The computer's clock, set to a moment of the check's choosing and running on from there, from a page's first script;
// and the page's minute clock ticking every second, so a midnight doesn't take a minute to notice.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const Real = Date;
    const every = window.setInterval.bind(window);
    window.setInterval = (work, ms, ...rest) => every(work, ms === 60000 ? 1000 : ms, ...rest);
    const wanted = localStorage.getItem("pv-clock");
    if (!wanted) return;
    let shift = new Real(wanted).getTime() - Real.now();
    window.__setClock = (at) => { shift = new Real(at).getTime() - Real.now(); };
    window.Date = class extends Real {
      constructor(...args) { if (args.length === 0) super(Real.now() + shift); else super(...args); }
      static now() { return Real.now() + shift; }
    };
  })();`,
});
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const until = async (expression, tries = 60) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (await page.run(expression)) return true;
    await sleep(150);
  }
  return false;
};
const greeting = () => page.run(`document.querySelector(".home h1.greeting")?.textContent.replace(/\\s+/g, " ").trim() ?? ""`);
const startAt = async (clock) => {
  await page.run(`(localStorage.setItem("pv-clock", ${JSON.stringify(clock)}), true)`);
  await page.open(`http://127.0.0.1:${port}/`, 800);
  await until(`!!document.querySelector(".home h1.greeting")`);
  await sleep(300);
  return greeting();
};

// A start of its own, in Slovenian, whatever the check before left.
await page.open(`http://127.0.0.1:${port}/`, 1000);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.clear(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "sl", birthday: "07-03" })), true`);

const nameDay = await startAt("2026-12-24T18:30:00");
check("her name day, in Slovenian", nameDay === "Dober večer, Eva. Vse najboljše za god! Naj vam prinese veliko veselja in lepih besed.", nameDay);
const boxNow = () => page.run(`(() => { const home = document.querySelector("section.home"); const el = document.querySelector(".home h1.greeting"); const left = document.querySelector(".home .left").getBoundingClientRect(); const at = el.getBoundingClientRect(); return { lines: Math.round(at.height / parseFloat(getComputedStyle(el).lineHeight)), inside: at.right <= left.right + 1, across: document.documentElement.scrollWidth <= innerWidth, down: home.scrollHeight <= home.clientHeight }; })()`);
const fits = (box) => box.lines <= 2 && box.inside && box.across && box.down;
let box = await boxNow();
check("on two lines at most, inside its column, and Home still fits the screen", fits(box), JSON.stringify(box));
await page.shoot(`${shots}celebration-name-day.png`);

const birthday = await startAt("2027-07-03T09:00:00");
check("her birthday, in Slovenian", birthday === "Dobro jutro, Eva. Vse najboljše za rojstni dan! Naj bo leto polno zdravja in dobrih zgodb.", birthday);
box = await boxNow();
check("which fits too", fits(box), JSON.stringify(box));
await page.shoot(`${shots}celebration-birthday.png`);
await startAt("2031-07-03T14:00:00");
await page.click(".home .lang");
await sleep(400);
const english = await greeting();
await page.click(".home .lang");
await sleep(400);
check("and every year, in English too", english.startsWith("Good afternoon, Eva. Happy birthday! "), english);

const eve = await startAt("2027-12-23T20:00:00");
check("the day before it says nothing of it", /^Dober večer, Eva\. \S/.test(eve) && !eve.includes("najboljše"), eve);

// Home left open over midnight: the page's minute clock takes the wish on, and off again.
await page.run(`(window.__setClock("2027-12-24T00:00:30"), true)`);
check("left open, Home takes the wish on when the day comes", await until(`document.querySelector(".home h1.greeting").textContent.includes("Vse najboljše za god!")`), await greeting());
await page.run(`(window.__setClock("2027-12-25T00:00:30"), true)`);
check("and puts it away when the day is over", await until(`!document.querySelector(".home h1.greeting").textContent.includes("najboljše")`), await greeting());

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
