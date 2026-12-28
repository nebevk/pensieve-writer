// Checks that the line she writes stays in sight at the window's foot, above the bar that lies over the page there
// (IMP-93): at the end of a chapter and in its middle, after a letter, Enter, the down arrow, a paste and Ctrl+Z; in a
// small window, and in Zen over its own bar; and on sheets, where the pause after a line ran over a sheet's end puts it on
// the next one. A click on a line moves nothing, nor does writing clear of the bar, nor that pause once she has scrolled
// away. Usage: node line-above-bar-check.mjs [port]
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
/** Types with a key for each character, as she would. */
const keys = async (text) => {
  for (const char of text) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: char, text: char, unmodifiedText: char });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: char });
  }
  await sleep(80);
};
const enter = () => page.key("Enter", "Enter", 13);
/** The cursor's line: the air between it and the bar (below 0 the bar covers it), how far down the paper it ends, and where the page is. */
const line = () =>
  page.run(`(() => {
    const at = getSelection();
    const rects = at.getRangeAt(0).getClientRects();
    const box = rects.length ? rects[rects.length - 1] : (at.focusNode.nodeType === 1 ? at.focusNode : at.focusNode.parentElement).getBoundingClientRect();
    const bar = [...document.querySelectorAll(".statusbar, .zen-tools")].map((el) => el.getBoundingClientRect()).find((r) => r.width > 0);
    return { air: Math.round(bar.top - box.bottom), down: Math.round(box.bottom - document.querySelector(".paper").getBoundingClientRect().top), place: Math.round(document.querySelector(".stage").scrollTop) };
  })()`);
const clear = ({ air }) => air >= 5;
const told = ({ air, place }) => `${air} px of air, the page at ${place}`;
/** The cursor at the end of the paragraph that starts with `words` (the last one without), that line's foot `over` px over the window's. */
const put = async (words, over) => {
  await page.run(`(() => {
    const editor = document.querySelector(".paper .ProseMirror");
    const all = [...editor.querySelectorAll(":scope > p")];
    const p = ${JSON.stringify(words)} ? all.find((el) => el.textContent.startsWith(${JSON.stringify(words)})) : all.at(-1);
    editor.focus();
    getSelection().collapse(p.lastChild, p.lastChild.length ?? 0);
    const stage = document.querySelector(".stage");
    stage.scrollTop += p.getBoundingClientRect().bottom - (stage.getBoundingClientRect().bottom - ${over});
    return true;
  })()`);
  await sleep(250);
};
const paste = async (html) => {
  await page.run(`(() => { const data = new DataTransfer(); data.setData("text/html", ${JSON.stringify(html)}); data.setData("text/plain", "x"); document.querySelector(".paper .ProseMirror").dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); return true; })()`);
  await sleep(150);
};
/** Write, with these settings beside the ones kept. */
const open = async (prefs) => {
  await page.run(`localStorage.setItem("pensieve-prefs", JSON.stringify({ ...JSON.parse(localStorage.getItem("pensieve-prefs") ?? "{}"), ...${JSON.stringify(prefs)} })), true`);
  await page.open(`http://127.0.0.1:${port}/`, 800);
  await until(`!!document.querySelector(".home .continue")`);
  await page.click(".home .continue .go");
  await until(`!!document.querySelector(".paper .ProseMirror p")`);
  await sleep(1000);
};

const SENTENCE = "Čez reko je padal mrak in Špela je štela stopnice, ki so škripale pod njenimi koraki, ena za drugo, dokler ni prišla do vrha. ";
await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "sl", theme: "daylight" })), true`);
await open({});
await put("", 300);
await enter();
await paste(Array.from({ length: 40 }, (_, index) => `<p>${index + 1}. ${SENTENCE.repeat(2)}</p>`).join(""));

// At the end of the chapter, where she writes on.
await put("", 5);
await keys("a");
const first = await line();
check("a letter at the end of a long chapter: its line is above the bar", clear(first), told(first));
let least = first;
const lower = async () => {
  const now = await line();
  if (now.air < least.air) least = now;
};
for (let round = 0; round < 3; round += 1) {
  await keys(" beseda in še ena beseda v tej vrstici, ki se prelomi enkrat na koncu");
  await lower();
}
await enter();
await lower();
await keys("Nov odstavek.");
await lower();
check("and stays there as she writes on, over new lines and a new paragraph", clear(least), told(least));
await page.shoot(`${shots}line-above-bar.png`);

// In the middle, a line under the bar: a click on its start, which the bar leaves free.
await put("20.", 300);
await page.run(`(() => { const p = [...document.querySelectorAll(".paper .ProseMirror > p")].find((el) => el.textContent.startsWith("22.")); const stage = document.querySelector(".stage"); stage.scrollTop += p.getBoundingClientRect().bottom - (stage.getBoundingClientRect().bottom - 22); return true; })()`);
await sleep(200);
const spot = await page.run(`(() => { const p = [...document.querySelectorAll(".paper .ProseMirror > p")].find((el) => el.textContent.startsWith("22.")).getBoundingClientRect(); return { x: p.left + 12, y: p.bottom - 12, place: Math.round(document.querySelector(".stage").scrollTop) }; })()`);
for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await page.send("Input.dispatchMouseEvent", { type, x: spot.x, y: spot.y, button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
await sleep(300);
const clicked = await line();
check("a click on a line under the bar moves nothing", clicked.place === spot.place && clicked.air < 0, `${told(clicked)}, before at ${spot.place}`);
await keys("b");
const begun = await line();
check("the first letter there brings the line above the bar", clear(begun), told(begun));

// Enter, the down arrow, a paste and Ctrl+Z at the window's foot.
await put("20.", 20);
await enter();
const entered = await line();
check("Enter at the foot: the new line is above the bar", clear(entered), told(entered));
await put("20.", 70);
least = await line();
for (let step = 0; step < 6; step += 1) {
  await page.key("ArrowDown", "ArrowDown", 40);
  await sleep(120);
  await lower();
}
check("so is each line the down arrow goes to", clear(least), told(least));
await put("20.", 70);
await paste("<p>Prilepljeno prvo.</p><p>Prilepljeno drugo.</p><p>Prilepljeno tretje.</p>");
const pasted = await line();
check("and the end of what she pastes", clear(pasted), told(pasted));
await sleep(700);
await keys(" Zadnja");
await put("Prilepljeno tretje.", 20);
await page.key("z", "KeyZ", 90, 2);
await sleep(200);
const undone = await line();
check("and what Ctrl+Z takes back", clear(undone) && !(await page.run(`document.querySelector(".paper .ProseMirror").textContent.includes("Zadnja")`)), told(undone));
await put("20.", 350);
const resting = await line();
await keys("bes");
const still = await line();
check("writing clear of the bar moves nothing", still.place === resting.place, `${resting.place} → ${still.place}`);

// Windows at 125 % on her screen.
await page.send("Emulation.setDeviceMetricsOverride", { width: 1093, height: 614, deviceScaleFactor: 1.25, mobile: false });
await sleep(500);
await put("20.", 20);
await keys("c");
const small = await line();
await put("", 20);
await keys("c");
const smallEnd = await line();
check("in a small window too, in the middle and at the end", clear(small) && clear(smallEnd), `${told(small)}; ${told(smallEnd)}`);
await page.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
await sleep(400);

// Zen has a bar of its own.
await page.clickText(".statusbar button", "Zen");
await until(`!!document.querySelector(".zen-tools")`);
await sleep(600);
await put("20.", 20);
await keys("d");
const zen = await line();
await put("", 20);
await keys("d");
const zenEnd = await line();
check("in Zen the line is above Zen's bar", clear(zen) && clear(zenEnd), `${told(zen)}; ${told(zenEnd)}`);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".zen-tools")`);
await page.key("s", "KeyS", 83, 2);
await sleep(1200);

// Sheets of A4: short paragraphs down to the last line of a sheet, then one over its end.
await open({ paper: "pages", paperSize: "a4" });
await until(`document.querySelectorAll(".leaf").length > 1`);
await sleep(600);
const PITCH = 1123 + 28;
const sheetOf = ({ down }) => Math.floor(down / PITCH);
const leftOnSheet = ({ down }) => 1123 - 94 - (down % PITCH);
await put("", 80);
let now = await line();
for (let guard = 0; guard < 60 && !(leftOnSheet(now) >= 0 && leftOnSheet(now) < 34); guard += 1) {
  await enter();
  await keys("v");
  // One over a sheet's end waits for the pause that puts it on the next.
  if (leftOnSheet(await line()) < 0) await sleep(900);
  now = await line();
}
await enter();
await keys("Nov");
const running = await line();
await sleep(1200);
const carried = await line();
check(
  "a line that ran over a sheet's end is above the bar once a pause has put it on the next sheet",
  sheetOf(carried) === sheetOf(now) + 1 && clear(running) && clear(carried),
  `sheet ${sheetOf(now) + 1} → ${sheetOf(carried) + 1}; ${told(running)} → ${told(carried)}`,
);
await page.shoot(`${shots}line-above-bar-sheet.png`);
await put("12.", 300);
await enter();
await keys("n");
await page.run(`document.querySelector(".stage").scrollTop += 1500, true`);
const away = await line();
await sleep(1200);
const later = await line();
check("scrolled away before that pause, the page stays where she went", Math.abs(later.place - away.place) < 100, `${away.place} → ${later.place}`);
// One notch of the wheel leaves her line in sight, and holds as well: here the line runs over a sheet's end that falls inside a paragraph.
await page.run(`(() => {
  const { view, commands } = document.querySelector(".paper .ProseMirror").editor;
  const at = view.posAtDOM([...view.dom.querySelectorAll("p > .page-gap")].find((gap) => gap.previousSibling), 0) - 2;
  view.focus();
  commands.setTextSelection(at);
  const stage = document.querySelector(".stage");
  stage.scrollTop += view.coordsAtPos(at, 1).bottom - (stage.getBoundingClientRect().bottom - 200);
  return true;
})()`);
await sleep(700);
const held = await line();
await keys(" beseda in še ena beseda");
await page.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: 640, y: 380, deltaX: 0, deltaY: -120 });
await sleep(1200);
const turned = await line();
check(
  "and after one notch of the wheel, her line still in sight, it stays there too",
  sheetOf(turned) === sheetOf(held) + 1 && Math.abs(turned.place - (held.place - 120)) <= 2,
  `sheet ${sheetOf(held) + 1} → ${sheetOf(turned) + 1}; ${held.place} → ${turned.place}`,
);

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
