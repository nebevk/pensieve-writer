// Hushed Tales, the version for the owner's friends (IMP-29), as its own build shows it: its name in the welcome, the
// window's title, Home and the ribbon; a greeting without a name; its library in Documents\Hushed Tales; and not a
// word of Pensieve in anything it says, on Home, in Write or in any of Settings' sections, in Slovenian or English. A
// first start is in English, on a Slovenian Windows too, its first project with it; Slovenian chosen in the welcome
// turns both. Settings → General is on one screen, names whose the sounds and fonts are, takes her to where a problem
// is reported, and has no long test book (IMP-121).
// Usage: node edition-hushed-check.mjs [port], or through run.mjs --hushed, which builds it.
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
// The tips on, as on a first start, so the welcome shows; off once it is read.
await page.harness({ tips: true, keep: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const until = async (expression, tries = 60) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if ((await page.run(expression)) === true) return true;
    await sleep(150);
  }
  return false;
};
// Where any text on the screen still says Pensieve, with a little around it.
const PENSIEVE = `(() => { const text = document.body.innerText; const at = text.search(/Pensiev/); return at < 0 ? "" : text.slice(Math.max(0, at - 40), at + 40).replace(/\\s+/g, " "); })()`;
const GREETING = `(document.querySelector(".home h1.greeting strong")?.textContent.trim() ?? "")`;
// Home's quote, and whom it is by: words about writing, never a Bible verse's chapter and verse.
const QUOTE = `(() => { const card = document.querySelector(".home blockquote.verse"); return card ? { text: card.querySelector("p")?.textContent.trim() ?? "", by: card.querySelector("footer")?.textContent.trim() ?? "" } : null; })()`;
const aboutWriting = (quote) => !!quote && quote.text.length > 0 && /^\p{Lu}/u.test(quote.by) && !/\d+[:,]\d+|\(SSP\)/.test(quote.by);
const press = (label) =>
  page.run(`(() => { const el = [...document.querySelectorAll(".window footer button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);

/** Every section of Settings, each read through: what still says Pensieve, and the library's folder as shown. */
async function settingsSections() {
  await page.click(".gear");
  await until(`!!document.querySelector(".window nav")`);
  const sections = await page.run(`[...document.querySelectorAll(".window nav button")].map((button) => button.textContent.trim())`);
  const said = [];
  let library = "";
  for (const name of sections) {
    await page.clickText(".window nav button", name);
    await sleep(250);
    const left = await page.run(PENSIEVE);
    if (left) said.push(`${name}: ${left}`);
    library ||= await page.run(`[...document.querySelectorAll(".window .row .path")].map((el) => el.textContent.trim()).find((path) => /Hushed Tales$|Pensieve$/.test(path)) ?? ""`);
  }
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);
  return { count: sections.length, said, library };
}

/** Settings → General: on one screen, whose the sounds and fonts are, where a problem is reported, no long test book. */
async function generalSays(language, words) {
  await page.click(".gear");
  await until(`!!document.querySelector(".window nav")`);
  await page.clickText(".window nav button", words.section);
  await sleep(250);
  const below = await page.run(`(() => { const pane = document.querySelector(".window .pane"); return pane.scrollHeight - pane.clientHeight; })()`);
  check(`General is on one screen (${language})`, below <= 0, `${below} px below`);
  await page.clickText(".window .link", words.credits);
  await sleep(150);
  const general = await page.run(`document.querySelector(".window .pane").innerText`);
  check(`Settings names whose the sounds and fonts are (${language})`, /mechvibes\.com/.test(general) && /CC BY 4\.0/.test(general) && /Musopen/.test(general) && /Hanken Grotesk/.test(general));
  check(`and has no long test book (${language})`, general.includes(words.examples) && !words.longBook.test(general), general.match(words.longBook)?.[0] ?? "");
  await page.shoot(`${shots}hushed-general-${language}.png`);
  await page.clickText(".window .link", words.report);
  await sleep(150);
  const opened = await page.run(`window.__PV_HARNESS__.links.at(-1) ?? ""`);
  check(`a problem is reported on Hushed Tales' page (${language})`, opened === "https://github.com/nebevk/hushed-tales/issues/new", opened);
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);
}

/** Nothing kept from before, on a Windows that speaks `language`. */
async function firstStart(language) {
  const userAgent = await page.run(`navigator.userAgent`);
  await page.send("Emulation.setUserAgentOverride", { userAgent, acceptLanguage: language });
  await page.open(`http://127.0.0.1:${port}/`, 1500);
  await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), true`);
  await page.open(`http://127.0.0.1:${port}/`, 500);
  await until(`!!document.querySelector(".home .continue")`);
  await until(`!!document.querySelector(".welcome")`, 40);
}
const WELCOME = `document.querySelector(".welcome h2")?.textContent.trim() ?? ""`;
const ON = `document.querySelector(".welcome .languages [aria-checked=true]")?.textContent.trim() ?? ""`;

/** The welcome's words: Hushed Tales', and never Pensieve's. */
const welcomeIsOurs = async (language) => {
  const text = await page.run(`document.querySelector(".welcome")?.closest(".window").innerText ?? ""`);
  check(`the welcome is Hushed Tales', and doesn't say Pensieve (${language})`, text.includes("Hushed Tales") && !/Pensiev/.test(text), text.slice(0, 120).replace(/\s+/g, " "));
};
const HOME = `document.querySelector(".home").innerText.replace(/\\s+/g, " ")`;
const PROJECTS = `(JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}").knownProjects ?? []).map((item) => item.path + " | " + item.title)`;

// A first start on a Slovenian Windows: in English all the same, the first project too.
await firstStart("sl-SI");
check("a first start opens the welcome", await until(`!!document.querySelector(".welcome")`, 40));
check("in English, though Windows is in Slovenian", (await page.run(`navigator.language`)) === "sl-SI" && (await page.run(WELCOME)) === "Welcome to Hushed Tales" && (await page.run(ON)) === "English", `${await page.run(`navigator.language`)}: ${await page.run(WELCOME)}`);
check("its page too, for the screen reader and the spelling", (await page.run(`document.documentElement.lang`)) === "en", await page.run(`document.documentElement.lang`));
check("its first project too", (await page.run(`/Untitled/i.test(${HOME}) && !/Brez naslova|Dobrodošli|Moj prvi/i.test(${HOME})`)) && /\\My first project\\pensieve\.db \| My first project$/.test((await page.run(PROJECTS)).join("; ")), (await page.run(PROJECTS)).join("; "));
await welcomeIsOurs("en");
await page.shoot(`${shots}hushed-welcome-en.png`);

// Slovenian chosen there: the welcome at once, then the first project, its folder, its pages and their spelling.
await page.run(`[...document.querySelectorAll(".welcome .languages button")].find((el) => el.textContent.trim() === "Slovenščina").click(), true`);
check("Slovenian chosen there, the welcome speaks it at once", (await until(`(${WELCOME}).startsWith("Dobrodošli")`, 20)) && (await page.run(ON)) === "Slovenščina", await page.run(WELCOME));
check("and so does the page, for the screen reader and the spelling", (await page.run(`document.documentElement.lang`)) === "sl", await page.run(`document.documentElement.lang`));
await welcomeIsOurs("sl");
await press("Preskoči");
await until(`!document.querySelector(".welcome")`);
check("and the first project turns to it, its folder too, once", (await until(`${PROJECTS}[0]?.endsWith("Moj prvi projekt")`, 40)) && (await page.run(PROJECTS)).length === 1 && /\\Moj prvi projekt\\pensieve\.db \| Moj prvi projekt$/.test((await page.run(PROJECTS))[0]), (await page.run(PROJECTS)).join("; "));
check("Home shows it in Slovenian", await until(`/Brez naslova/i.test(${HOME}) && !/Untitled|My first project/i.test(${HOME})`, 20), await page.run(HOME));
await page.run(`(() => { const prefs = JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}"); localStorage.setItem("pensieve-prefs", JSON.stringify({ ...prefs, tips: false })); return true; })()`);
await page.open(`http://127.0.0.1:${port}/`, 1500);
await until(`!!document.querySelector(".home .continue")`);
await sleep(400);
check("the window's title is Hushed Tales", (await page.run(`document.title`)) === "Hushed Tales", await page.run(`document.title`));
check("Home's bar says Hushed Tales", (await page.run(`document.querySelector(".home-header .name")?.textContent.trim()`)) === "Hushed Tales");
check("Home greets without a name", /^[^,]+\.$/.test(await page.run(GREETING)), await page.run(GREETING));
let quote = await page.run(QUOTE);
check("Home's quote is about writing, by its author, not a verse (sl)", aboutWriting(quote), JSON.stringify(quote));
await page.shoot(`${shots}hushed-home-sl.png`);
check("nothing on Home says Pensieve (sl)", (await page.run(PENSIEVE)) === "", await page.run(PENSIEVE));
let settings = await settingsSections();
check("no section of Settings says Pensieve (sl)", settings.count >= 6 && settings.said.length === 0, settings.said.join(" | "));
check("the library is in Documents\\Hushed Tales", /\\Documents\\Hushed Tales$/.test(settings.library), settings.library);

await generalSays("sl", { section: "Splošno", credits: "Čigavi so zvoki in pisave", examples: "Primeri knjig", longBook: /testn/i, report: "Prijavi težavo" });

// Write, with the ribbon's group named after the app.
await page.clickText(".home button", "Nadaljuj s pisanjem");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);
const firstPage = await page.run(`(() => { const pm = document.querySelector(".paper .ProseMirror"); return { lang: pm?.getAttribute("lang") ?? "", text: (pm?.innerText ?? "").replace(/\\s+/g, " ") }; })()`);
check("its first page is in Slovenian, and spelled as Slovenian", firstPage.lang === "sl" && /^Dobrodošli/.test(firstPage.text) && !/Welcome|This page/.test(firstPage.text), `${firstPage.lang}: ${firstPage.text.slice(0, 80)}`);
check("the ribbon names Hushed Tales", (await page.run(`[...document.querySelectorAll(".ribbon .group > p")].map((p) => p.textContent.trim())`)).includes("Hushed Tales"));
check("nothing in Write says Pensieve (sl)", (await page.run(PENSIEVE)) === "", await page.run(PENSIEVE));

// In English too.
await page.run(`(() => { const prefs = JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}"); localStorage.setItem("pensieve-prefs", JSON.stringify({ ...prefs, uiLanguage: "en" })); return true; })()`);
await page.open(`http://127.0.0.1:${port}/`, 1500);
await until(`!!document.querySelector(".home .continue")`);
await sleep(400);
check("in English, Home greets without a name", /^(Good morning|Good afternoon|Good evening|Late again)\.$/.test(await page.run(GREETING)), await page.run(GREETING));
quote = await page.run(QUOTE);
check("Home's quote is about writing, by its author, not a verse (en)", aboutWriting(quote), JSON.stringify(quote));
await page.shoot(`${shots}hushed-home-en.png`);
check("nothing on Home says Pensieve (en)", (await page.run(PENSIEVE)) === "", await page.run(PENSIEVE));
settings = await settingsSections();
check("no section of Settings says Pensieve (en)", settings.said.length === 0, settings.said.join(" | "));
await generalSays("en", { section: "General", credits: "Sound and font credits", examples: "Example books", longBook: /long test book/i, report: "Report a problem" });
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);
check("nothing in Write says Pensieve (en)", (await page.run(PENSIEVE)) === "", await page.run(PENSIEVE));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
