// Checks what the keys do on the page as in Word (owner, 24 December), with real keys, in Slovenian: Tab sets a
// paragraph's first line in, then all of it, and Enter carries it on; Backspace and Shift+Tab take it back; further on
// in a line Tab is a tab, and in a list a level. The indents are in the file, and in the Book. Quotes, dashes and three
// dots turn as she types (IMP-91), by the language of the text; Ctrl+Z takes only that back; what is pasted stays; a
// note turns them too; the switch in Settings puts it off; and Find finds them typed plain. A date stays as typed, and
// so does a scene's * or # alone on its line; "1." and a space begin a list, which Backspace or Ctrl+Z right after takes
// back (IMP-94).
// Usage: node word-typing-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
await page.harness({ keep: true });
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
/** The page below its title, a line for each paragraph: → for a first line set in, then its left margin in em. */
const look = () =>
  page.run(`[...document.querySelectorAll(".paper .ProseMirror :is(p, h3)")].map((el) => (el.hasAttribute("data-first-line") ? "→" : "") + (parseFloat(el.style.marginLeft) || "") + "|" + el.textContent)`);
const tab = (modifiers = 0) => page.key("Tab", "Tab", 9, modifiers);
const enter = () => page.key("Enter", "Enter", 13);
const backspace = () => page.key("Backspace", "Backspace", 8);
const undo = () => page.key("z", "KeyZ", 90, 2);
/** Types with a key for each character, as she would: page.type puts whole strings in, which the app takes for a paste. */
const keys = async (text) => {
  for (const char of text) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: char, text: char, unmodifiedText: char });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: char });
  }
  await sleep(60);
};
const caretTo = async (block, offset) => {
  await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const el = editor.querySelectorAll("p, h3")[${block}]; const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode(); getSelection().collapse(text ?? el, text ? Math.min(${offset}, text.length) : 0); return true; })()`);
  await sleep(120);
};
/** An empty page under its title. */
const clearPage = async () => {
  await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const first = editor.querySelector("p, ul, ol, blockquote"); const range = document.createRange(); range.setStartBefore(first); range.setEndAfter(editor.lastElementChild); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
  await sleep(120);
  await backspace();
  await sleep(120);
  await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); getSelection().collapse(editor.lastElementChild, 0); return true; })()`);
  await sleep(120);
};

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "sl", theme: "daylight" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 800);
await until(`!!document.querySelector(".home .continue")`);
await page.clickText(".home button", "Nadaljuj s pisanjem");
await until(`!!document.querySelector(".paper .ProseMirror p")`);
await sleep(500);

// Tab.
await clearPage();
check("(an empty page under its title)", JSON.stringify(await look()) === JSON.stringify(["|"]), JSON.stringify(await look()));
await tab();
await keys("Čez reko je šla.");
await enter();
await keys("Druga.");
check("Tab sets the first line in, and Enter carries it on", JSON.stringify(await look()) === JSON.stringify(["→|Čez reko je šla.", "→|Druga."]), JSON.stringify(await look()));
const inches = await page.run(`(() => { const p = document.querySelector(".paper .ProseMirror p"); const range = document.createRange(); range.setStart(p.firstChild, 0); range.setEnd(p.firstChild, 1); return (range.getBoundingClientRect().left - p.getBoundingClientRect().left) / parseFloat(getComputedStyle(p).fontSize); })()`);
check("by three of its letters' height, half an inch at 12 points", Math.abs(inches - 3) < 0.15, String(inches));
await caretTo(1, 0);
await tab();
check("Tab again sets the whole paragraph in", (await look())[1] === "→3|Druga.", JSON.stringify(await look()));
await undo();
check("one Ctrl+Z takes back that Tab alone", (await look())[1] === "→|Druga.", JSON.stringify(await look()));
await backspace();
check("Backspace at the start takes the indent back", (await look())[1] === "|Druga.", JSON.stringify(await look()));
await backspace();
check("and then joins the paragraph above, as before", JSON.stringify(await look()) === JSON.stringify(["→|Čez reko je šla.Druga."]), JSON.stringify(await look()));
await caretTo(0, 8);
await tab();
check("further on in a line Tab is a tab", (await look())[0] === "→|Čez reko\t je šla.Druga.", JSON.stringify(await look()));
const tabWide = await page.run(`(() => { const text = document.querySelector(".paper .ProseMirror p").firstChild; const range = document.createRange(); range.setStart(text, 8); range.setEnd(text, 9); return range.getBoundingClientRect().width; })()`);
check("as wide as a tab", tabWide > 4, String(tabWide));
await caretTo(0, 99);
await enter();
await backspace();
await page.key("8", "Digit8", 56, 2 | 8);
await keys("Prva");
await enter();
await tab();
await keys("Spodaj");
const list = await page.run(`document.querySelector(".paper .ProseMirror > ul > li > ul > li")?.textContent ?? ""`);
check("in a list Tab moves the item a level in", list === "Spodaj", list);
await page.shoot(`${shots}word-typing-tab.png`);

// Saved, and in the Book.
await page.key("s", "KeyS", 83, 2);
const stored = `[...window.__PV_HARNESS__.books.values()].flatMap((db) => db.exec("SELECT content_json FROM chapters")[0]?.values.flat() ?? []).join("")`;
check("the indent and the tab are in the file", await until(`(() => { const text = ${stored}; return text.includes('"firstLine":true') && text.includes("reko\\\\t je"); })()`), await page.run(`${stored}.slice(-400)`));
await page.clickText(".titlebar [role=tab]", "Knjiga");
await until(`!!document.querySelector(".copy p.first-line")`);
await sleep(600);
const book = await page.run(`(() => { const p = document.querySelector(".copy p.first-line"); const tab = p?.querySelector("span"); return p ? { indent: parseFloat(getComputedStyle(p).textIndent) / parseFloat(getComputedStyle(p).fontSize), tab: tab?.getBoundingClientRect().width ?? 0 } : null; })()`);
check("the Book sets it in as its own paragraphs, right under the title too", !!book && Math.abs(book.indent - 1.3) < 0.05 && book.tab > 4, JSON.stringify(book));
await page.clickText(".titlebar [role=tab]", "Pisanje");
await until(`!!document.querySelector(".paper .ProseMirror p")`);
await sleep(500);

// Quotes, dashes and the ellipsis.
await clearPage();
await keys('"Kam greš?" je vprašala. "Rekla je \'pridi\'..." -- in šla - domov.');
const said = async () => (await look()).at(-1).replace(/^[^|]*\|/, "");
check("quotes, dashes and dots turn as she types, in Slovenian", (await said()) === "„Kam greš?“ je vprašala. „Rekla je ‚pridi‘…“ – in šla – domov.", await said());
await page.shoot(`${shots}word-typing-quotes.png`);
await enter();
await keys('Rekel je "');
check("(a quote just typed)", (await said()) === "Rekel je „", await said());
await undo();
check("Ctrl+Z right after takes only the turning back", (await said()) === 'Rekel je "', await said());
await keys("Da");
check("and it stays as she wants it", (await said()) === 'Rekel je "Da', await said());
await enter();
await page.type('Prilepljeno: "tako" -- in...');
check("what comes in whole stays as it is", (await said()) === 'Prilepljeno: "tako" -- in...', await said());
await enter();
await keys("---");
check("--- is still the line across the page", await page.run(`!!document.querySelector(".paper .ProseMirror hr")`), JSON.stringify(await look()));

// Find, typed plain.
await page.key("f", "KeyF", 70, 2);
await until(`!!document.querySelector(".find-panel input, .find input")`);
await sleep(200);
await page.type('"kam greš?" je');
await sleep(500);
const marked = await page.run(`[...document.querySelectorAll(".pv-find")].map((el) => el.textContent).join("")`);
check("Find finds them typed plain", marked === "„Kam greš?“ je", marked);
await page.key("Escape", "Escape", 27);
await sleep(300);

await clearPage();

// A date, a scene's sign, and a numbered list.
const lines = () => page.run(`[...document.querySelectorAll(".paper .ProseMirror > :is(p, ol, ul, h1, h3)")].map((el) => (el.tagName === "OL" ? "(" + el.start + ") " : "") + el.textContent).join(" / ")`);
await keys("12. junija je prišel.");
check("a date at the start stays as typed", (await lines()) === "12. junija je prišel.", await lines());
for (const sign of ["*", "#"]) {
  await enter();
  await keys(sign);
  await enter();
  await keys("Zjutraj.");
}
check("so does a scene's * or # alone on its line, and the Enter after it", (await lines()) === "12. junija je prišel. / * / Zjutraj. / # / Zjutraj." && !(await page.run(`!!document.querySelector(".paper .ProseMirror > :is(ul, h1)")`)), await lines());
await clearPage();
await keys("12. junija je prišel.");
await enter();
await keys("1. ");
check("1. and a space begin a list", (await lines()).includes(" / (1) "), await lines());
await backspace();
check("Backspace right after gives 1. back, at the end of the page too", (await lines()) === "12. junija je prišel. / 1. ", await lines());
for (let key = 0; key < 3; key += 1) await backspace();
await keys("1. ");
await undo();
check("and so does Ctrl+Z", (await lines()) === "12. junija je prišel. / 1. ", await lines());
await keys("januarja");
check("and what she types on stays", (await lines()) === "12. junija je prišel. / 1. januarja", await lines());
await clearPage();

// By the language of the text: the chapter's, turned with the badge.
await page.click(".titlebar .lang");
await sleep(300);
await caretTo(0, 0);
await keys('"Don\'t," she said--"go."');
check("in English text they are English", (await said()) === "“Don’t,” she said—“go.”", await said());
await page.click(".titlebar .lang");
await sleep(300);
await clearPage();

// Words selected take the other language, and with a second click the chapter's again (WIN-3).
await caretTo(0, 0);
await keys("Rekel je never mind in odšel.");
await page.selectWords("never mind");
await sleep(200);
const english = () => page.run(`document.querySelector('.paper .ProseMirror [lang="en"]')?.textContent ?? ""`);
await page.click(".titlebar .lang");
check("words selected are marked as English", await until(`document.querySelector('.paper .ProseMirror [lang="en"]')?.textContent === "never mind"`), await english());
await page.click(".titlebar .lang");
check("and a second click gives them the chapter's language back", await until(`!document.querySelector('.paper .ProseMirror [lang="en"]')`, 20), await english());
await clearPage();

// Off in Settings.
await page.click(".gear");
await until(`!!document.querySelector(".window nav")`);
await page.clickText(".window nav button", "Pisanje in zvok");
await sleep(300);
const toggle = '.window [role=switch][aria-label="Tipografski narekovaji in pomišljaji"]';
check("Settings has its switch, on to start with", (await page.run(`document.querySelector(${JSON.stringify(toggle)})?.getAttribute("aria-checked")`)) === "true");
await page.run(`document.querySelector(${JSON.stringify(toggle)})?.scrollIntoView({ block: "center" }), true`);
await sleep(200);
await page.shoot(`${shots}word-typing-settings.png`);
await page.click(toggle);
await sleep(200);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
await caretTo(0, 0);
await keys('"Ne" -- res...');
check("off, everything stays as typed", (await said()) === '"Ne" -- res...', await said());

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
