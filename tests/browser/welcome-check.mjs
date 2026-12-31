// Checks the welcome (owner, 13 October), as a new user meets it at 1366 × 768: three steps over Home the
// first time Pensieve opens, each with the owner's picture for the look on now; the last picks the look,
// which changes at once; then the tips. It isn't shown again, nor to someone whose settings are kept from
// before. The first step offers both languages, and the first project, made before she could choose, follows the one
// chosen (IMP-121). Nothing pressed beside it ends it, the keyboard stays in it to its last step, and the first project
// follows a language chosen after it too, until something of hers is in it (IMP-122). Usage: node welcome-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
// Its files kept between page loads, as on a disk, so that Pensieve started again finds its first project.
await page.harness({ tips: true, keep: true });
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
// The window as she sees it: its heading, its picture (and whether it is drawn), its buttons and dots.
const shown = () =>
  page.run(`(() => {
    const win = document.querySelector(".welcome")?.closest(".window");
    if (!win) return null;
    const art = win.querySelector("img.art");
    return {
      heading: win.querySelector("h2")?.textContent.trim() ?? "",
      art: art?.getAttribute("src") ?? "",
      drawn: !!art && art.complete && art.naturalWidth > 0,
      buttons: [...win.querySelectorAll("footer button")].map((el) => el.textContent.trim()),
      dot: [...win.querySelectorAll(".dots span")].findIndex((el) => el.classList.contains("on")),
      languages: [...win.querySelectorAll(".languages button")].map((el) => (el.getAttribute("aria-checked") === "true" ? "*" : "") + el.textContent.trim()).join(" "),
      looks: [...win.querySelectorAll(".looks button")].map((el) => (el.getAttribute("aria-checked") === "true" ? "*" : "") + el.textContent.trim()),
      inside: (() => { const box = win.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth; })(),
    };
  })()`);
const press = (label) => page.run(`(() => { const el = [...document.querySelectorAll(".window footer button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);
const saved = () => page.run(`JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}")`);

// A first start: nothing kept from before.
await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".home .continue")`);
check("a first start opens the welcome over Home", await until(`!!document.querySelector(".welcome")`, 40));
await until(`document.querySelector(".welcome img.art")?.complete && document.querySelector(".welcome img.art").naturalWidth > 0`, 40);
let info = await shown();
check(
  "step 1: the scene and a welcome, in Slovenian",
  info?.heading === "Dobrodošli v Pensieve" && info.art === "/art/onboarding/onboarding-1-daylight.svg" && info.drawn && info.dot === 0 && JSON.stringify(info.buttons) === JSON.stringify(["Preskoči", "Naprej"]) && info.inside,
  JSON.stringify(info),
);
check("with both languages to choose from, Slovenian on", info?.languages === "English *Slovenščina", info?.languages);
check("the tips wait while it is open", !(await page.run(`!!document.querySelector(".tip")`)));
await page.shoot(`${shots}welcome-1.png`);

await press("Naprej");
await sleep(400);
info = await shown();
check(
  "step 2: a page above the basin, her writing and its notes",
  info?.heading === "Vaše pisanje in zapiski" && info.art === "/art/onboarding/onboarding-2-daylight.svg" && info.dot === 1 && JSON.stringify(info.buttons) === JSON.stringify(["Preskoči", "Nazaj", "Naprej"]),
  JSON.stringify(info),
);
await press("Nazaj");
await sleep(300);
check("Nazaj goes back a step", (await shown())?.dot === 0);
await press("Naprej");
await sleep(200);
await press("Naprej");
await sleep(400);
info = await shown();
check(
  "step 3: the five looks, the one on now marked",
  info?.heading === "Izberite videz" && info.art === "/art/onboarding/onboarding-3-daylight.svg" && JSON.stringify(info.looks) === JSON.stringify(["*Dnevna svetloba", "Sončni zahod", "Ob sveči", "Mesečina", "Gozd"]) && JSON.stringify(info.buttons) === JSON.stringify(["Nazaj", "Začni pisati"]),
  JSON.stringify(info),
);

// A look picked changes at once, the picture too.
await page.run(`[...document.querySelectorAll(".welcome .looks button")].find((el) => el.textContent.includes("Mesečina")).click(), true`);
check("a look picked changes at once", await until(`document.documentElement.dataset.theme === "moonlit"`, 40), await page.run(`document.documentElement.dataset.theme`));
await until(`document.querySelector(".welcome img.art")?.getAttribute("src")?.includes("moonlit") && document.querySelector(".welcome img.art").naturalWidth > 0`, 40);
info = await shown();
check("its picture and mark follow", info?.art === "/art/onboarding/onboarding-3-moonlit.svg" && info.drawn && info.looks[3] === "*Mesečina", JSON.stringify(info));
await page.shoot(`${shots}welcome-3.png`);

// Done: the tips follow, and it is remembered.
await press("Začni pisati");
check("Začni pisati closes it", await until(`!document.querySelector(".welcome")`, 20));
check("then the tips, beginning with Home", await until(`document.querySelector(".tip h2")?.textContent.trim() === "To je domača stran"`, 40), await page.run(`document.querySelector(".tip h2")?.textContent ?? ""`));
const after = await saved();
check("the first project stays in Slovenian", await page.run(`/Brez naslova/i.test(document.querySelector(".home").innerText) && !/Untitled/i.test(document.querySelector(".home").innerText)`));
check("the look and the welcome are kept", after.theme === "moonlit" && after.welcomed === true, JSON.stringify({ theme: after.theme, welcomed: after.welcomed }));
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".home .continue")`);
await sleep(1500);
check("it isn't shown again", !(await page.run(`!!document.querySelector(".welcome")`)));

// Escape, in English, counts as done; settings from before the welcome never see it.
await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", welcomed: false })), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".welcome")`, 40);
info = await shown();
check("in English", info?.heading === "Welcome to Pensieve" && JSON.stringify(info.buttons) === JSON.stringify(["Skip", "Next"]), JSON.stringify(info));
await page.key("Escape", "Escape", 27);
check("Escape closes it for good", (await until(`!document.querySelector(".welcome")`, 20)) && (await saved()).welcomed === true);
await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", tipsSeen: ["home"] })), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".home .continue")`);
await sleep(1500);
check("settings kept from before mean she knows Pensieve: no welcome", !(await page.run(`!!document.querySelector(".welcome")`)));

// English chosen in the first step, on a first start that began in Slovenian: at once in the welcome, then in the first
// project too, its title, pages and folder.
await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".welcome")`, 40);
await page.run(`[...document.querySelectorAll(".welcome .languages button")].find((el) => el.textContent.trim() === "English").click(), true`);
await until(`document.querySelector(".welcome h2")?.textContent.trim() === "Welcome to Pensieve"`, 20);
info = await shown();
check("English chosen: the welcome speaks it at once", info?.heading === "Welcome to Pensieve" && info.languages === "*English Slovenščina" && info.dot === 0 && JSON.stringify(info.buttons) === JSON.stringify(["Skip", "Next"]), JSON.stringify(info));
check("and so does the page, for the screen reader", (await page.run(`document.documentElement.lang`)) === "en");
await page.shoot(`${shots}welcome-language.png`);
await press("Skip");
await until(`!document.querySelector(".welcome")`, 20);
const known = () => page.run(`JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}").knownProjects ?? []`);
check("the first project's folder is named in English", await until(`JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}").knownProjects?.[0]?.path.endsWith("My first project\\\\pensieve.db")`, 40), JSON.stringify((await known()).map((item) => [item.path, item.title])));
check("under one name, once", (await known()).length === 1 && (await known())[0].title === "My first project", JSON.stringify(await known()));
check("Home shows it in English", await until(`/Untitled/i.test(document.querySelector(".home .continue").innerText) && !/Brez naslova|Dobrodošli/i.test(document.querySelector(".home").innerText)`, 20), await page.run(`document.querySelector(".home .continue").innerText.replace(/\\s+/g, " ")`));
const counted = await saved();
check("no words count as written today", counted.dayStartWords > 0 && counted.dayStartWords === counted.knownProjects[0].summary.words, JSON.stringify([counted.dayStartWords, counted.knownProjects[0].summary.words]));
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);
const words = await page.run(`document.querySelector(".paper .ProseMirror").innerText`);
check("its first page is in English", /This page is only here for the first sitting/.test(words) && !/Ta stran/.test(words), words.slice(0, 90));
const beside = await page.run(`document.querySelector(".sidebar").innerText.replace(/\\s+/g, " ")`);
check("and its chapters beside it", /Welcome/.test(beside) && /Chapter 1/.test(beside) && !/Dobrodošli|Poglavje/.test(beside), beside);

// What is pressed beside it doesn't end it (IMP-122), with a real mouse: Home's bar stays in use, for the window's own
// buttons and for the language, which the welcome then speaks. The keyboard stays in the welcome.
const fresh = async () => {
  await page.run(`window.__PV_HARNESS__?.forget?.(), localStorage.clear(), true`);
  await page.open(`http://127.0.0.1:${port}/`, 500);
  await until(`!!document.querySelector(".welcome")`, 40);
};
const HEADING = `document.querySelector(".welcome h2")?.textContent.trim() ?? ""`;
const open = () => page.run(`!!document.querySelector(".welcome")?.closest(".window").contains(document.activeElement)`);
const clickAt = async (x, y) => {
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
  await sleep(250);
};
await fresh();
await page.run(`window.__PV_HARNESS__.calls.length = 0, true`);
for (const nth of [1, 2, 3]) await page.mouse(`.home-header .controls button:nth-child(${nth})`);
await sleep(250);
const asked = await page.run(`window.__PV_HARNESS__.calls.filter((call) => /window\\|(minimize|toggle_maximize|close)$/.test(call)).map((call) => call.split("|")[1]).join(" ")`);
check("the window's own buttons work beside it, and don't end it", asked === "minimize toggle_maximize close" && (await open()), asked);
check("the window can be dragged by the bar", await page.run(`!!document.elementFromPoint(420, 30)?.closest("[data-tauri-drag-region]")`));
await clickAt(60, 500);
check("a click beside it doesn't end it, and the keyboard stays in it", await open(), await page.run(`document.activeElement?.outerHTML.slice(0, 80)`));
await page.mouse(".home-header .lang");
await until(`(${HEADING}) === "Welcome to Pensieve"`, 20);
info = await shown();
check("SL/EN on Home turns the welcome too", info?.heading === "Welcome to Pensieve" && info.languages === "*English Slovenščina" && (await open()), JSON.stringify(info));
await page.shoot(`${shots}welcome-beside.png`);
check("the first project waits for its end", (await known()).length === 1 && (await known())[0].path.endsWith("Moj prvi projekt\\pensieve.db"), JSON.stringify(await known()));
await page.open(`http://127.0.0.1:${port}/`, 500);
check("Pensieve closed before its end, it comes again", (await until(`!!document.querySelector(".welcome")`, 40)) && (await page.run(HEADING)) === "Welcome to Pensieve", await page.run(HEADING));

// The keyboard stays in it from step to step, there and back, so Enter and Escape are heard at each.
const DOT = `[...document.querySelectorAll(".welcome, .window .dots span")].filter((el) => el.matches("span")).findIndex((el) => el.classList.contains("on"))`;
const at = async (step) => (await until(`(${DOT}) === ${step}`, 20)) && (await open());
const enter = () => page.key("Enter", "Enter", 13);
const where = () => page.run(`(${DOT}) + " " + document.activeElement?.outerHTML.slice(0, 80)`);
await at(0);
await enter();
const onward = await at(1);
await page.mouse(".window footer button", "Back");
check("back on the first step, the keyboard is still in it", onward && (await at(0)), await where());
await enter();
await at(1);
await page.mouse(".gear");
await until(`!!document.querySelector(".window nav")`, 20);
await page.key("Escape", "Escape", 27);
check("Settings opened from Home's bar give the same step back", await at(1), await where());
await enter();
check("on the last step too the keyboard is in it", await at(2), await where());
await clickAt(60, 500);
await page.key("Escape", "Escape", 27);
check("Escape ends it there, after a click beside it", (await until(`!document.querySelector(".welcome")`, 20)) && (await saved()).welcomed === true);

const PROJECT = `JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}").knownProjects?.[0]?.path ?? ""`;
const CARD = `(document.querySelector(".home .continue")?.innerText ?? "")`;
const first = { en: `(${PROJECT}).endsWith("My first project\\\\pensieve.db") && /Untitled/i.test(${CARD})`, sl: `(${PROJECT}).endsWith("Moj prvi projekt\\\\pensieve.db") && /Brez naslova/i.test(${CARD})` };
const now = async () => JSON.stringify([await page.run(PROJECT), (await page.run(CARD)).replace(/\s+/g, " ").slice(0, 80)]);
check("and the first project, read from its file again, takes the language chosen before", await until(first.en, 40), await now());

// A language chosen after its end takes the first project along too, while it is as it was made: on Home, then in Settings.
await fresh();
await page.mouse(".window header button");
check("its ✕ ends it", (await until(`!document.querySelector(".welcome")`, 20)) && (await saved()).welcomed === true);
await page.mouse(".home-header .lang");
check("a language chosen on Home later takes the first project along", await until(first.en, 40), await now());
await page.click(".gear");
await until(`!!document.querySelector(".window nav")`);
await page.clickText(".window nav button", "General");
await page.mouse(".window .segment button", "Slovenščina");
check("and one chosen in Settings", await until(first.sl, 40), await now());
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`, 20);
// Changed back before the first change is through: the project ends in the language that is on.
await page.run(`(() => { const lang = document.querySelector(".home-header .lang"); lang.click(); lang.click(); return true; })()`);
await sleep(1200);
check("chosen and taken back at once, it stays as it was", (await page.run(first.sl)) && (await saved()).uiLanguage === "sl", await now());
await page.run(`(async () => { const lang = document.querySelector(".home-header .lang"); for (let n = 0; n < 5; n += 1) { lang.click(); await new Promise((done) => setTimeout(done, 90)); } return true; })()`);
check("and after five quick presses it speaks the last", (await until(first.en, 40)) && (await saved()).uiLanguage === "en", await now());
await sleep(800);
check("for good", (await page.run(first.en)) && (await known()).length === 1, JSON.stringify(await known()));

// Chosen in Settings over its page, still as it was made: the page turns beneath them, and the keyboard stays in Settings
// until they close. Three choices in a row end in the last one, the folder's name too.
const PAGE = `(document.querySelector(".paper .ProseMirror")?.innerText ?? "")`;
const settings = async () => {
  await page.click(".gear");
  await until(`!!document.querySelector(".window nav")`);
  await page.clickText(".window nav button", "General");
  await until(`document.querySelectorAll(".window .segment button").length > 0`, 20);
};
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(600);
await settings();
await page.mouse(".window .segment button", "Slovenščina");
const turned = await until(`/Ta stran je tu le/.test(${PAGE})`, 40);
await sleep(500);
const keyboard = await page.run(`document.activeElement?.closest(".window") ? "Settings" : document.activeElement?.closest(".paper") ? "the page" : "nowhere"`);
check("chosen in Settings over the page, the page turns too, and the keyboard stays in Settings", turned && keyboard === "Settings", keyboard);
await page.run(`(async () => { const pick = (name) => [...document.querySelectorAll(".window .segment button")].find((el) => el.textContent.trim() === name).click(); for (const name of ["English", "Slovenščina", "English"]) { pick(name); await new Promise((done) => setTimeout(done, 60)); } return true; })()`);
check("three choices in a row end in the last, the folder's name too", (await until(`(${PROJECT}).endsWith("My first project\\\\pensieve.db") && /This page is only here/.test(${PAGE})`, 40)) && (await saved()).uiLanguage === "en", await now());
await sleep(500);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`, 20);
const CURSOR = `(() => { const el = document.querySelector(".paper .ProseMirror"); return [document.activeElement === el, el.editor.state.doc.content.size - el.editor.state.selection.to]; })()`;
check("as they close it is on the page again, at its end", await until(`(([on, left]) => on && left <= 1)(${CURSOR})`, 10), JSON.stringify(await page.run(CURSOR)));

// Once she has written in it, it is hers: only the menus turn.
await page.run(`document.querySelector(".paper .ProseMirror").focus(), true`);
await page.type("Moje besede. ");
await sleep(400);
await settings();
await page.mouse(".window .segment button", "Slovenščina");
await sleep(1500);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`, 20);
const hers = await page.run(`document.querySelector(".paper .ProseMirror").innerText`);
check("a project she has written in keeps its language, its name and her words", /Moje besede\. /.test(hers) && /This page is only here/.test(hers) && (await page.run(PROJECT)).endsWith("My first project\\pensieve.db") && (await saved()).uiLanguage === "sl", JSON.stringify([hers.slice(0, 90), await page.run(PROJECT)]));

// Nor does one with only an idea of hers in it.
await fresh();
await press("Preskoči");
await until(`!document.querySelector(".welcome")`, 20);
await page.key("N", "KeyN", 78, 2 | 8);
await until(`!!document.querySelector(".window textarea")`);
await page.type("Moja ideja");
await enter();
await until(`!document.querySelector(".window")`);
await page.mouse(".home-header .lang");
await sleep(1500);
check("nor does one with an idea of hers in it turn", (await saved()).uiLanguage === "en" && (await page.run(PROJECT)).endsWith("Moj prvi projekt\\pensieve.db") && /Ko se znajdete/.test(await page.run(CARD)), await now());

// Nor does one she has renamed.
await fresh();
await press("Preskoči");
await until(`!document.querySelector(".welcome")`, 20);
await page.clickText(".home .right .switch button", "Seznam");
await until(`!!document.querySelector(".home .library .tree-row.project")`);
await page.run(`(() => { const row = document.querySelector(".home .library .tree-row.project"); row.focus(); row.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true })); return true; })()`);
await until(`!!document.activeElement?.closest(".tree-input")`, 20);
await page.type("Svetilnik");
await enter();
const renamed = await until(`(${PROJECT}).endsWith("Svetilnik\\\\pensieve.db")`, 40);
await page.mouse(".home-header .lang");
await sleep(1500);
check("nor does one she has renamed", renamed && (await saved()).uiLanguage === "en" && (await page.run(PROJECT)).endsWith("Svetilnik\\pensieve.db") && /Ko se znajdete/.test(await page.run(CARD)), await now());

// Whole at each step in the window a 1366 × 768 screen has room for, free of the taskbar (IMP-107), and in the smallest.
for (const [width, height] of [[1100, 728], [800, 600]]) {
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await fresh();
  const steps = [];
  for (const step of [0, 1, 2]) {
    if (step > 0) await enter();
    await at(step);
    await until(`document.querySelector(".welcome img.art")?.complete && document.querySelector(".welcome img.art").naturalWidth > 0`, 40);
    steps.push((await shown()).inside && (await page.run(`(() => { const step = document.querySelector(".welcome"); return step.scrollHeight <= step.clientHeight; })()`)));
  }
  check(`in a window of ${width} × ${height} each step is whole, its buttons too`, steps.every((whole) => whole === true), JSON.stringify(steps));
}

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
