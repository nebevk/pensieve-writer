// Settings at Eva's 1366 × 768 (LOOK-4, ST-11): every section fits its window with no sideways scroll and nothing
// squeezed, and all but the shortcuts on one screen, in a light look in English and a dark one in Slovenian; a click on a switch's
// words turns it; what a button did is said in its section and goes with it; Home's sound opens where the sounds are; the
// shortcuts listed are the ones there are; Ctrl+/ on a Slovenian keyboard opens them without touching the page; F5 and Ctrl+R never reload; a book target typed the
// Slovenian way is kept, Esc or not. Screenshots of each section land in shots/. Usage: node settings-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
await page.harness();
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
const write = async (button = "Continue writing") => {
  await until(`!!document.querySelector(".home .continue")`);
  await page.clickText(".home button", button);
  await until(`!!document.querySelector(".paper .ProseMirror")`);
  await sleep(600);
};
const settings = async (section) => {
  await page.click(".gear");
  await until(`!!document.querySelector(".window")`);
  await sleep(300);
  await page.clickText(".window nav button", section);
  await sleep(300);
};
const close = async () => {
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);
  await sleep(200);
};

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run("localStorage.clear(), localStorage.setItem('pensieve-prefs', JSON.stringify({ uiLanguage: 'en' })), true");
await page.open(`http://127.0.0.1:${port}/`, 500);
await write();

const sections = async (look, order) => {
  await page.click(".gear");
  await until(`!!document.querySelector(".window")`);
  await sleep(400);
  const names = await page.run(`[...document.querySelectorAll(".window nav button")].map((button) => button.textContent.trim())`);
  check(`${look}: the sections, in their order`, JSON.stringify(names) === JSON.stringify(order), JSON.stringify(names));
  check(`${look}: the gear opens the first`, (await page.run(`document.querySelector(".window nav button.active")?.textContent.trim()`)) === order[0]);
  for (const [index, name] of names.entries()) {
    await page.clickText(".window nav button", name);
    await sleep(300);
    // Squeezed: a control drawn smaller than what it holds, as the language switch once was.
    const fit = await page.run(`(() => {
      const pane = document.querySelector(".window .pane");
      const box = document.querySelector(".window").getBoundingClientRect();
      const squeezed = [...pane.querySelectorAll(".segment, .row, .actions, .controls, .split, .page-look, .swatches, .fonts")]
        .filter((el) => el.scrollHeight > el.clientHeight + 1)
        .map((el) => el.className.split(" ")[0] + ": " + el.textContent.trim().slice(0, 30));
      return { sideways: pane.scrollWidth - pane.clientWidth, below: pane.scrollHeight - pane.clientHeight, inside: box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth, squeezed };
    })()`);
    check(`${look}: ${name} fits its window, nothing squeezed or to scroll sideways`, fit.sideways <= 0 && fit.inside && fit.squeezed.length === 0, JSON.stringify(fit));
    if (index < order.length - 1) check(`${look}: ${name} is on one screen, with nothing to scroll`, fit.below <= 0, `${fit.below} px below`);
    await page.shoot(`${shots}settings-${look}-${index + 1}-${name.toLowerCase().replace(/[^a-z]+/g, "-")}.png`);
  }
  await close();
};
await sections("daylight", ["Appearance", "Writing & sound", "This writing", "Backup & export", "General", "Shortcuts"]);

// A switch turns once, by its words as by itself.
await settings("Appearance");
const GENTLE = `document.querySelector('.window [role=switch][aria-label="Gentle mode"]')`;
const gentle = () => page.run(`${GENTLE}.getAttribute("aria-checked")`);
await page.clickText(".window .row .what > span", "Gentle mode");
await sleep(200);
check("a click on a switch's words turns it on, once", (await gentle()) === "true");
await page.click('.window [role=switch][aria-label="Gentle mode"]');
await sleep(200);
check("and a click on the switch itself turns it off, once", (await gentle()) === "false");

// The paper's two buttons stay under the pointer: what follows them is as wide as it likes.
const paperAt = () => page.run(`(() => { const box = document.querySelector('.window [role=radiogroup][aria-label="Paper"]').getBoundingClientRect(); return [Math.round(box.left), Math.round(box.top)].join(); })()`);
const continuousAt = await paperAt();
await page.clickText('.window [aria-label="Paper"] button', "Pages");
check("with Pages chosen there is a page size to choose", await until(`!!document.querySelector('.window [aria-label="Page size"]')`, 20));
check("and the paper's buttons stay where they were", (await paperAt()) === continuousAt, `${continuousAt} → ${await paperAt()}`);
await page.clickText('.window [aria-label="Paper"] button', "Continuous");
await until(`!!document.querySelector('.window [aria-label="Page width"]')`, 20);

// The shortcuts are longer than the window: Tab reaches the list, Page Down reads on, and the next section starts at its top.
const PANE = `document.querySelector(".window .pane")`;
await page.clickText(".window nav button", "Shortcuts");
await sleep(300);
await page.run(`document.querySelector(".window nav button.active").focus(), true`);
await page.key("Tab", "Tab", 9);
check("the keyboard reaches the list of shortcuts", await page.run(`document.activeElement === ${PANE}`), await page.run(`document.activeElement?.className ?? ""`));
await page.key("PageDown", "PageDown", 34);
check("and Page Down reads on", await until(`${PANE}.scrollTop > 200`, 20), String(await page.run(`${PANE}.scrollTop`)));
await page.clickText(".window nav button", "Backup & export");
await sleep(300);
check("the next section starts at its top", (await page.run(`${PANE}.scrollTop`)) === 0);
check("with no backup folder there is no button to back up with", !(await page.run(`[...document.querySelectorAll(".window button")].some((button) => button.textContent.trim() === "Back up now")`)));
await close();

// A sound has a volume only while there is one to hear. Nothing plays here: the checks are muted.
await settings("Writing & sound");
const ambience = (name) =>
  page.run(`(() => { const sound = document.querySelector('.window select[aria-label="Background sound"]'); sound.value = ${JSON.stringify(name)}; sound.dispatchEvent(new Event("change", { bubbles: true })); return true; })()`);
const volumes = (count) => until(`document.querySelectorAll(".window .volume").length === ${count}`, 20);
check("with no sound on, there is no volume to set", await volumes(0));
await ambience("rain");
check("rain on, its volume is beside it", await volumes(1));
await ambience("off");
check("off again, it goes", await volumes(0));
await close();

// What is only the open writing's, and what is its project's, under their names.
await settings("This writing");
const owners = await page.run(`[...document.querySelectorAll(".window .pane .lab")].map((el) => el.textContent.trim())`);
check("This writing names the writing and the project it changes", JSON.stringify(owners) === JSON.stringify(["The writing “Untitled”", "The project “My first project”"]), JSON.stringify(owners));
await close();

// What a button did is said under its section, whichever it is, and goes as she turns away (IMP-109).
const said = () => page.run(`document.querySelector(".window .said")?.textContent.trim() ?? ""`);
await page.run(`(Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: async () => {} }), true)`);
await settings("Backup & export");
await page.clickText(".window button", "Copy HTML");
check("what a button did is said in its section", await until(`document.querySelector(".window .said")?.textContent.trim() === "Copied clean HTML"`, 20), await said());
await page.clickText(".window nav button", "General");
await sleep(300);
check("and not in the next one", (await said()) === "", await said());
await page.clickText(".window nav button", "Backup & export");
await sleep(300);
check("nor when she comes back", (await said()) === "", await said());
await page.clickText(".window button", "Copy HTML");
check("said again", await until(`!!document.querySelector(".window .said")`, 20));
await close();
// Read before turning to a section: turning would clear it by itself.
await page.click(".gear");
await until(`!!document.querySelector(".window")`);
await sleep(300);
check("nor after Settings was closed", (await said()) === "", await said());
// What ends only after they are closed (an export, say) is said at the top of the window, and not again in Settings.
await page.run(`(Object.defineProperty(navigator.clipboard, "writeText", { configurable: true, value: () => new Promise((done) => (window.__copied = done)) }), true)`);
await page.clickText(".window nav button", "Backup & export");
await page.clickText(".window button", "Copy HTML");
await until(`!!window.__copied`, 20);
await close();
await page.run(`(window.__copied(), true)`);
check("what ends once Settings are closed is said in a notice", await until(`document.querySelector(".notice")?.textContent.trim() === "Copied clean HTML"`, 20), await page.run(`document.querySelector(".notice")?.textContent.trim() ?? "nothing"`));
await page.click(".gear");
await until(`!!document.querySelector(".window")`);
await sleep(300);
check("and not again as they open", (await said()) === "", await said());
await close();

// Home's Change, beside the sound Continue writing starts with, opens Settings where the sounds are.
await page.click(".titlebar .mark");
await until(`!!document.querySelector(".home .sound button")`);
await page.clickText(".home .sound button", "Change");
check(
  "Home's sound opens Settings where the sounds are",
  await until(`document.querySelector(".window nav button.active")?.textContent.trim() === "Writing & sound" && !!document.querySelector('.window select[aria-label="Background sound"]')`, 40),
  await page.run(`document.querySelector(".window nav button.active")?.textContent.trim() ?? "no Settings"`),
);
await close();
await write();

// The shortcuts, in groups, each key as it is printed.
await settings("Shortcuts");
const groups = await page.run(`[...document.querySelectorAll(".window .keys .lab")].map((el) => el.textContent.trim())`);
check("Shortcuts come in four groups", JSON.stringify(groups) === JSON.stringify(["On the page", "Finding", "Anywhere", "The library, chapters and lists"]), JSON.stringify(groups));
const listed = await page.run(`[...document.querySelectorAll(".window .keys .row")].map((row) => row.querySelector("span").textContent.trim() + " = " + [...row.querySelectorAll("kbd")].map((key) => key.textContent).join("+"))`);
for (const row of ["Bold = Ctrl+B", "Search everything = Ctrl+Shift+F", "Comment = Ctrl+Alt+M", "Quick idea = Ctrl+Shift+N", "This list = Ctrl+/", "Rename = F2", "Its menu, as with a right-click = Shift+F10", "Paste as plain text = Ctrl+Shift+V", "Align left, center, right or justify = Ctrl+L+E+R+J", "Print / PDF = Ctrl+P"]) {
  check(`Shortcuts list ${row}`, listed.includes(row));
}
check("…and not Ctrl+Shift+7, which on a Slovenian keyboard is Ctrl+/", !listed.some((row) => row.includes("Shift+7")), listed.join(" | "));
await close();

// Ctrl+/ as a Slovenian keyboard sends it (Ctrl+Shift+7), with the cursor in the text: the list opens and the
// paragraph stays a paragraph. On an English keyboard Ctrl+Shift+7 is still a numbered list.
const caretInText = () =>
  page.run(`(() => {
    const editor = document.querySelector(".paper .ProseMirror");
    const block = [...editor.children].find((el) => el.tagName === "P" && el.textContent.trim().length > 8);
    const text = document.createTreeWalker(block, NodeFilter.SHOW_TEXT).nextNode();
    editor.focus();
    const range = document.createRange();
    range.setStart(text, 2);
    range.collapse(true);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    return true;
  })()`);
const lists = () => page.run(`document.querySelectorAll(".paper .ProseMirror ol").length`);
await caretInText();
await sleep(200);
await page.key("/", "Digit7", 55, 2 | 8);
await until(`!!document.querySelector(".window")`, 20);
check(
  "Ctrl+/ on a Slovenian keyboard opens the shortcuts and leaves the paragraph as it was",
  (await page.run(`document.querySelector(".window nav button.active")?.textContent.trim()`)) === "Shortcuts" && (await lists()) === 0,
  `lists: ${await lists()}`,
);
await close();
await caretInText();
await sleep(200);
await page.key("&", "Digit7", 55, 2 | 8);
await sleep(300);
check("Ctrl+Shift+7 on an English keyboard is still a numbered list", (await lists()) === 1 && !(await page.run(`!!document.querySelector(".window")`)));
await page.key("z", "KeyZ", 90, 2);
await sleep(300);

// Word's alignment keys (owner, 14 October): on the text as the toolbar aligns it, never "code"; the title
// line keeps its style.
const alignOf = (selector) => page.run(`(document.querySelector(".paper .ProseMirror ${selector}")?.style.textAlign || "left")`);
const firstText = `> p:nth-child(${await page.run(`[...document.querySelector(".paper .ProseMirror").children].findIndex((el) => el.tagName === "P" && el.textContent.trim().length > 8) + 1`)})`;
await caretInText();
await sleep(200);
for (const [key, side] of [["e", "center"], ["r", "right"], ["j", "justify"], ["l", "left"]]) {
  await page.key(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0), 2);
  await sleep(200);
  check(`Ctrl+${key.toUpperCase()} aligns the paragraph ${side}, as in Word`, (await alignOf(firstText)) === side, await alignOf(firstText));
}
check("and Ctrl+E makes no code of it", await page.run(`!document.querySelector(".paper .ProseMirror code")`));
await page.run(`(() => {
  const editor = document.querySelector(".paper .ProseMirror");
  const text = document.createTreeWalker(editor.querySelector("h2"), NodeFilter.SHOW_TEXT).nextNode();
  editor.focus();
  const range = document.createRange();
  range.setStart(text, 1);
  range.collapse(true);
  getSelection().removeAllRanges();
  getSelection().addRange(range);
  return true;
})()`);
await sleep(200);
await page.key("e", "KeyE", 69, 2);
await sleep(200);
check("on the title line Ctrl+E leaves it as it is, as the toolbar does", (await alignOf("> h2:first-child")) === "left" && (await page.run(`!document.querySelector(".paper .ProseMirror code")`)));

// Ctrl+P prints the writing, every chapter, from the Book view, as Print / PDF does.
await page.run(`(window.__printed = 0, window.print = () => { window.__printed += 1; }, true)`);
await caretInText();
await page.key("p", "KeyP", 80, 2);
check("Ctrl+P prints the writing from the Book view", (await until(`window.__printed === 1`, 100)) && (await page.run(`!!document.querySelector(".book")`)));
await page.clickText(".titlebar [role=tab]", "Write");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(600);

// F5 and Ctrl+R would reload the window; in the built app they do nothing (on the page Ctrl+R aligns right).
const prevented = (init, inside = ".paper .ProseMirror") =>
  page.run(`(() => { const event = new KeyboardEvent("keydown", { ...${JSON.stringify(init)}, bubbles: true, cancelable: true }); document.querySelector(${JSON.stringify(inside)}).dispatchEvent(event); return event.defaultPrevented; })()`);
check("F5 doesn't reload Pensieve", await prevented({ key: "F5", code: "F5" }));
check("nor Ctrl+R (Word's align right)", await prevented({ key: "r", code: "KeyR", ctrlKey: true }));
check("nor Ctrl+Shift+R", await prevented({ key: "R", code: "KeyR", ctrlKey: true, shiftKey: true }));
await settings("General");
check("nor either inside a window, which keeps the page's other keys", (await prevented({ key: "F5", code: "F5" }, ".window nav button")) && (await prevented({ key: "r", code: "KeyR", ctrlKey: true }, ".window nav button")));
await close();

// Backup & export is for export only: Word comes in where it acts (owner, 14 October).
await settings("Backup & export");
const backup = await page.run(`({ fields: document.querySelectorAll(".window input[type=file]").length, text: document.querySelector(".window .pane").innerText })`);
check(
  "Backup & export has no import, and says what there is without a folder: no backups, no Word copy",
  backup.fields === 0 && !/Import/.test(backup.text) && backup.text.includes("so there are no backups") && backup.text.includes("Once you choose a folder"),
  JSON.stringify({ fields: backup.fields }),
);
// The Word copy's button stays where it is as a folder is chosen, or left, so the keyboard isn't lost.
const WORD_ROW = `[...document.querySelectorAll(".window .row")].find((row) => row.querySelector(".what > span")?.textContent.trim() === "Word copy")`;
const wordButton = (label) => `[...(${WORD_ROW}).querySelectorAll("button")].find((button) => button.textContent.trim() === ${JSON.stringify(label)})`;
await page.run(`(window.__PV_HARNESS__.dialogAnswers = ["C:\\\\Users\\\\Eva\\\\Documents\\\\Word"], (${wordButton("Choose folder…")}).focus(), (${wordButton("Choose folder…")}).click(), true)`);
check(
  "with a folder, the Word copy says how its changes come back",
  await until(`(${WORD_ROW})?.innerText.includes("Bring back from Word") && !!(${wordButton("Stop updating")})`, 40),
  await page.run(`(${WORD_ROW})?.innerText ?? ""`),
);
check("and the keyboard is still on its button", await page.run(`document.activeElement === (${wordButton("Choose folder…")})`));
await page.run(`(${wordButton("Stop updating")}).click(), true`);
check("stopped, the keyboard is on the button that starts it", await until(`!(${wordButton("Stop updating")}) && document.activeElement === (${wordButton("Choose folder…")})`, 20));
await close();

// A book target typed the Slovenian way, then Enter; another, then Esc at once: both kept.
const goal = async (typed, end) => {
  await settings("This writing");
  await page.run(`(() => { const input = document.querySelector("#settings-book-goal"); input.focus(); input.select(); return true; })()`);
  await page.type(typed);
  if (end === "Enter") {
    await page.key("Enter", "Enter", 13);
    await sleep(200);
  }
  await close();
  await settings("This writing");
  const kept = await page.run(`document.querySelector("#settings-book-goal").value`);
  await close();
  return kept;
};
const first = await goal("80.000", "Enter");
check("a book target typed 80.000 and Enter is eighty thousand", first === "80000", first);
const second = await goal("95.500", "Escape");
check("one typed and left with Esc at once is kept too", second === "95500", second);

// The dictionary starts in the writing's language; the other, once picked, stays through a save, which makes the writing anew.
await settings("This writing");
const TONGUE = `document.querySelector('.window select[aria-label="Dictionary language"]')`;
const tongues = [await page.run(`${TONGUE}.value`)];
const other = tongues[0] === "sl" ? "en" : "sl";
await page.run(`(${TONGUE}.value = ${JSON.stringify(other)}, ${TONGUE}.dispatchEvent(new Event("change", { bubbles: true })), true)`);
await page.run(`(() => { const input = document.querySelector("#settings-book-goal"); input.focus(); input.select(); return true; })()`);
await page.type("96.000");
await page.key("Enter", "Enter", 13);
await sleep(300);
tongues.push(await page.run(`${TONGUE}.value`));
check("the dictionary's language, once picked, stays as the writing is saved", tongues[1] === other, tongues.join(" → "));
await close();

await page.run(`(() => {
  const prefs = JSON.parse(localStorage.getItem("pensieve-prefs"));
  localStorage.setItem("pensieve-prefs", JSON.stringify({ ...prefs, theme: "candlelit", uiLanguage: "sl" }));
  return true;
})()`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await write("Nadaljuj s pisanjem");
await sections("candlelit", ["Videz", "Pisanje in zvok", "To besedilo", "Varnostne kopije in izvoz", "Splošno", "Bližnjice"]);

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
