// The two window bars, Home's and the one over her writing, with as much in them as there can be (IMP-117): a new version
// offered or one that didn't install, her last backup or that it failed, why her writing isn't saved, and a long name.
// In the narrowest window there is, in Eva's (1366 px at 125 %) and at 1366, in both languages: the window's buttons are
// in the window and can be pressed, nothing runs over anything else or onto a second line, and whether her writing is
// saved can be read whole. The search opens from its lens alone. Usage: node window-bars-check.mjs [port]
import { readFileSync } from "node:fs";
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const page = await connect({ width: 1366, height: 768 });
await page.harness({ keep: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const until = async (expression, tries = 80) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (await page.run(expression)) return true;
    await sleep(100);
  }
  return false;
};
// The window's least width counts the frame it is resized by, which can't be seen: 8 px at each side.
const NARROWEST = JSON.parse(readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8")).app.windows[0].minWidth - 16;
const size = async (width) => {
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: 700, deviceScaleFactor: 1, mobile: false });
  await until(`innerWidth === ${width}`);
  await sleep(100);
};

/** What is wrong in a bar, by what is drawn and not by its boxes alone, and how much of each part's words shows. */
const look = (bar) =>
  page.run(`(() => {
    const root = document.querySelector(${JSON.stringify(bar)});
    const seen = (rect, from) => {
      let { left, right } = rect;
      for (let el = from; el !== root; el = el.parentElement) {
        if (getComputedStyle(el).overflowX === "visible") continue;
        const box = el.getBoundingClientRect();
        left = Math.max(left, box.left);
        right = Math.min(right, box.right);
      }
      return { left, right: Math.max(left, right) };
    };
    const parts = [...root.children].filter((el) => el.getClientRects().length > 0 && !el.matches(".spacer")).map((el) => {
      const box = el.getBoundingClientRect();
      const drawn = [...el.querySelectorAll("svg")].filter((svg) => svg.getClientRects().length > 0).map((svg) => seen(svg.getBoundingClientRect(), svg.parentElement));
      let words = 0;
      let shown = 0;
      const lines = new Set();
      const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(texts.currentNode);
        if (range.getClientRects().length === 0 || !texts.currentNode.data.trim()) continue;
        const whole = range.getBoundingClientRect();
        lines.add(Math.round(whole.height / parseFloat(getComputedStyle(texts.currentNode.parentElement).fontSize)));
        const some = seen(whole, texts.currentNode.parentElement);
        words += whole.width;
        shown += some.right - some.left;
        drawn.push(some);
      }
      return { name: el.classList[0], text: el.textContent.trim(), left: Math.min(box.left, ...drawn.map((one) => one.left)), right: Math.max(box.right, ...drawn.map((one) => one.right)), whole: shown > words - 1, shown: Math.round(shown), wraps: Math.max(0, ...lines) > 1 };
    });
    const wrong = [];
    parts.forEach((part, i) => {
      if (i > 0 && part.left < parts[i - 1].right - 0.5) wrong.push(parts[i - 1].name + " runs over " + part.name);
      if (part.left < -0.5 || part.right > innerWidth + 0.5) wrong.push(part.name + " is outside");
      if (part.wraps) wrong.push(part.name + " is on two lines");
    });
    for (const button of root.querySelectorAll(".controls button")) {
      const box = button.getBoundingClientRect();
      if (document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest("button") !== button) wrong.push(button.getAttribute("aria-label") + " can't be pressed");
    }
    return { wrong: wrong.join(", "), parts: Object.fromEntries(parts.map((part) => [part.name, part])) };
  })()`);

/** Looks at a bar at each width; `also` says what else is wrong there, or "". */
const bar = async (selector, name, also = () => "") => {
  for (const width of [NARROWEST, 1093, 1366]) {
    await size(width);
    const { wrong, parts } = await look(selector);
    const all = [wrong, also(parts, width)].filter(Boolean).join(", ");
    check(`${name}, at ${width}`, all === "", all);
  }
};
const cut = (parts, name) => (parts[name]?.whole ? "" : `${name} isn't whole`);
const says = (parts, name, words) => (parts[name]?.text === words ? "" : `${name} says "${parts[name]?.text ?? ""}"`);

for (const [language, backup, words] of [
  ["sl", "failed", { general: "Splošno", look: "Preveri posodobitve", failed: "Posodobitev ni uspela · Poskusi znova", unsaved: "Shranjevanje ni uspelo" }],
  ["en", "done", { general: "General", look: "Check for updates", failed: "The update didn't install · Try again", unsaved: "Not saved" }],
]) {
  await size(1366);
  await page.open(`http://127.0.0.1:${port}/`, 800);
  const prefs = { uiLanguage: language, theme: "daylight", tips: false, lastBackupAt: new Date(Date.now() - 12 * 60_000).toISOString(), lastBackupError: backup === "failed" ? "Choose a folder that exists." : "" };
  await page.run(`window.__PV_HARNESS__.forget(), localStorage.clear(), localStorage.setItem("pensieve-prefs", ${JSON.stringify(JSON.stringify(prefs))}), localStorage.setItem("pv-update", "0.5.10"), true`);
  await page.open(`http://127.0.0.1:${port}/`, 800);
  await until(`!!document.querySelector(".home .continue .go")`);
  await sleep(500);
  await page.click(".gear");
  await until(`!!document.querySelector(".window nav button")`);
  await page.clickText(".window nav button", words.general);
  await until(`[...document.querySelectorAll(".window button")].some((el) => el.textContent.trim() === ${JSON.stringify(words.look)})`);
  await page.clickText(".window button", words.look);
  await until(`!!document.querySelector(".home-header .update")`);
  // Pensieve's own look for one, 20 seconds after its start, finds nothing: found again, the one that didn't install
  // would only be offered once more.
  await page.run(`(localStorage.removeItem("pv-update"), true)`);
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);

  const offered = (parts, width) => (width >= 1093 ? cut(parts, "update") : "");
  await bar(".home-header", `${language}: Home, a new version offered, the backup ${backup}`, offered);

  await size(NARROWEST);
  const lens = await page.run(`(() => { const find = document.querySelector(".home-header .find"); const field = find.getBoundingClientRect(); const lens = find.querySelector("svg").getBoundingClientRect(); return { words: find.querySelector(".label").getClientRects().length, off: Math.abs(lens.left + lens.right - field.left - field.right) / 2 }; })()`);
  await page.click(".home-header .find");
  check(`${language}: at the narrowest the search opens from its lens alone, in the middle of its field`, lens.words === 0 && lens.off < 0.6 && (await until(`!!document.activeElement?.matches(".window input")`)), JSON.stringify(lens));
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);

  await size(1366);
  await page.click(".home .continue .go");
  await until(`!!document.querySelector(".paper .ProseMirror p")`);
  await sleep(600);
  await page.run(`(document.querySelector(".titlebar .project").textContent = "Zgodbe s konca sveta, zapisane ob reki in v mlinu", true)`);
  await bar(".titlebar", `${language}: Write, a new version offered`, (parts, width) => cut(parts, "save") || offered(parts, width));

  // It doesn't install, and then nothing can be saved.
  await page.run(`(() => { const inner = window.__TAURI_INTERNALS__.invoke; window.__TAURI_INTERNALS__.invoke = (command, args, options) => (command === "plugin:updater|download_and_install" ? Promise.reject("error sending request") : inner(command, args, options)); return true; })()`);
  await page.click(".titlebar .update");
  await until(`!!document.querySelector(".titlebar .update.failed")`);
  await page.run(`(() => { window.__PV_HARNESS__.failSaves = true; const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
  await page.type(" Reka narašča.");
  await until(`document.querySelector(".titlebar .save")?.textContent.trim().endsWith(${JSON.stringify(words.unsaved)}) && !!document.querySelector(".titlebar .error")`, 120);
  await bar(".titlebar", `${language}: Write, not saved, and a new version that didn't install`, (parts) => says(parts, "update", words.failed) || says(parts, "save", words.unsaved) || cut(parts, "save"));
  const why = await page.run(`({ said: document.querySelector(".titlebar .error").textContent, title: document.querySelector(".titlebar .save").title })`);
  check(`${language}: resting on the words that it isn't saved says why`, why.said.length > 20 && why.title === why.said, JSON.stringify(why));

  await page.click(".titlebar .mark");
  await until(`!!document.querySelector(".home-header .error")`);
  await bar(".home-header", `${language}: Home, with all of it`, (parts) => says(parts, "update", words.failed) || (parts.error?.shown >= 120 ? "" : `of why it isn't saved only ${parts.error?.shown} px shows`) || (parts.backup.right - parts.backup.left > 35 ? "" : "the backup line is gone"));
  await page.run(`(window.__PV_HARNESS__.failSaves = false, true)`);
}

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
