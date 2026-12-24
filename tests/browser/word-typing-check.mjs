// Checks what the keys do on the page as in Word (owner, 24 December), with real keys, in Slovenian: Tab sets a
// paragraph's first line in, then all of it, and Enter carries it on; Backspace and Shift+Tab take it back; further on
// in a line Tab is a tab, and in a list a level. The indents are in the file, and in the Book.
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

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
