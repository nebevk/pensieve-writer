// What notices-check and notices-place-check share: Pensieve open in the harness, its notices, and what one lies on.
import { connect, sleep } from "./cdp.mjs";

export const LIBRARY = "C:\\Users\\Eva\\Documents\\Pensieve";
export const dbOf = (project) => `window.__PV_HARNESS__.books.get(${JSON.stringify(`sqlite:${LIBRARY}\\${project}\\pensieve.db`)})`;
export const BAR = `(document.querySelector(".titlebar .save")?.textContent.replace(/\\s+/g, " ").trim() ?? "")`;
/** What Home's header has: its words and buttons, not the room between them. */
export const HEADER = ".home-header > *:not(.spacer)";

export async function openPensieve(port) {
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
  const start = async (prefs = {}) => {
    await page.open(`http://127.0.0.1:${port}/`, 1500);
    await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", ${JSON.stringify(JSON.stringify({ uiLanguage: "en", theme: "daylight", sidebarView: "chapters", ...prefs }))}), true`);
    await page.open(`http://127.0.0.1:${port}/`, 800);
    await until(`!!document.querySelector(".home .continue")`);
    await sleep(600);
  };
  const inWrite = () => until(`!!document.querySelector(".paper .ProseMirror p")`);
  const write = async () => {
    await page.click(".home .continue .go");
    await inWrite();
    await sleep(2600);
  };
  const home = async () => {
    await page.click(".titlebar .mark");
    await until(`!!document.querySelector(".home .continue")`);
  };
  const tab = (name) => page.clickText(".titlebar [role=tab]", name);
  const toEnd = () => page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
  const notices = () => page.run(`[...document.querySelectorAll(".notice")].map((el) => el.textContent.trim())`);
  const says = (words, tries = 40) => until(`[...document.querySelectorAll(".notice")].some((el) => el.textContent.includes(${JSON.stringify(words)}))`, tries);
  const boxes = (selector) => page.run(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0).map((r) => ({ x: Math.round(r.left), y: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }))`);
  /** What of these a notice lies on, at 1366 × 768 and at 125 % scaling. */
  const covered = async (places, wait = 300) => {
    const found = [];
    for (const [width, height, scale] of [[1093, 614, 1.25], [1366, 768, 1]]) {
      await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
      await sleep(wait);
      const slips = await boxes(".notice");
      if (slips.length === 0) found.push("no notice at " + width);
      for (const [name, selector] of Object.entries(places)) {
        const others = await boxes(selector);
        if (others.length === 0) found.push("no " + name + " at " + width);
        for (const slip of slips) for (const other of others) if (slip.x < other.right && other.x < slip.right && slip.y < other.bottom && other.y < slip.bottom) found.push(name + " at " + width + ": " + JSON.stringify([slip, other]));
      }
    }
    return found;
  };
  const clear = async (name, places) => {
    const found = await covered(places);
    check(name, found.length === 0, found.join("; "));
  };
  const quickIdea = async (words) => {
    await page.key("N", "KeyN", 78, 2 | 8);
    await until(`!!document.querySelector(".window textarea")`);
    await page.type(words);
    await page.key("Enter", "Enter", 13);
    await until(`!document.querySelector(".window")`);
  };
  const choose = async (label) => {
    await until(`!!document.querySelector(".tree-menu")`);
    return page.run(`(() => { const el = [...document.querySelectorAll(".tree-menu button")].find((b) => b.querySelector(".label")?.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);
  };
  const done = () => {
    check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
    console.log(results.every(Boolean) ? "\nALL PASSED" : "\n" + results.filter((ok) => !ok).length + " FAILED");
    page.close();
  };
  return { page, check, until, start, inWrite, write, home, tab, toEnd, notices, says, clear, quickIdea, choose, done };
}
