// Replace all in This project while she writes on. The version kept before it takes a moment, on a slow disk a long one:
// what she writes meanwhile stays, on the page she is on or one she turns to, whether she leaves it or not; the words
// are replaced in every chapter all the same, as many as it says; and one Ctrl+Z on the open page takes them back.
// Usage: node replace-writing-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const page = await connect({ width: 1366, height: 768 });
await page.harness({ keep: true });
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
};
const until = async (expression, tries = 200) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (await page.run(expression)) return true;
    await sleep(40);
  }
  return false;
};
const DB = `window.__PV_HARNESS__.books.get(${JSON.stringify("sqlite:C:\\Users\\Eva\\Documents\\Pensieve\\My first project\\pensieve.db")})`;
const query = (sql) => page.run(`(${DB}.exec(${JSON.stringify(sql)})[0]?.values ?? [])`);
const PAGE = `(document.querySelector(".paper .ProseMirror")?.innerText.replace(/\\s+/g, " ").trim() ?? "")`;
const STATUS = `(document.querySelector(".find-panel .status")?.textContent.trim() ?? "")`;
const BAR = `(document.querySelector(".titlebar .save")?.textContent.replace(/\\s+/g, " ").trim() ?? "")`;
const tab = (name) => page.clickText(".titlebar [role=tab]", name);
const pressAll = `[...document.querySelectorAll(".find-panel .replace button")].find((el) => el.textContent.trim() === "All" && !el.disabled)`;

// A statement with these words waits at a gate until it is let through, as on a disk that stalls.
const GATES = `(() => {
  const inner = window.__TAURI_INTERNALS__.invoke;
  const gates = (window.__GATES__ = new Map());
  window.__TAURI_INTERNALS__.invoke = async (command, args, options) => {
    const words = [...gates.keys()].find((key) => !gates.get(key).waiting && String(args?.query ?? "").includes(key));
    if (words) {
      gates.get(words).waiting = true;
      await gates.get(words).passed;
    }
    return inner(command, args, options);
  };
  return true;
})()`;
const hold = (words) => page.run(`(() => { const gate = { waiting: false }; gate.passed = new Promise((open) => (gate.open = open)); window.__GATES__.set(${JSON.stringify(words)}, gate); return true; })()`);
const held = (words) => until(`window.__GATES__.get(${JSON.stringify(words)})?.waiting === true`);
const release = (words) => page.run(`(() => { const gate = window.__GATES__.get(${JSON.stringify(words)}); window.__GATES__.delete(${JSON.stringify(words)}); gate.open(); return true; })()`);
const VERSION = "INSERT INTO snapshots";
const SAVE = "INSERT INTO chapters";

const doc = (text) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const HERS = "Nova poved, čšž.";

/** Two chapters, the first open on the page, and find ready to replace "kamen" through the project. */
async function ready(first) {
  await page.open(`http://127.0.0.1:${port}/`, 900);
  await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", theme: "daylight", sidebarView: "chapters" })), true`);
  await page.open(`http://127.0.0.1:${port}/`, 600);
  await until(`!!document.querySelector(".home .continue")`);
  await sleep(400);
  const second = "Na poti leži kamen in čaka.";
  await page.run(`(() => {
    const ids = ${DB}.exec("SELECT id FROM chapters ORDER BY position")[0].values.flat();
    [["Prvo", ${JSON.stringify(first)}, ${JSON.stringify(doc(first))}], ["Drugo", ${JSON.stringify(second)}, ${JSON.stringify(doc(second))}]].forEach(([title, text, json], at) => ${DB}.run("UPDATE chapters SET title = ?, plain_text = ?, content_json = ? WHERE id = ?", [title, text, json, ids[at]]));
    return true;
  })()`);
  await page.open(`http://127.0.0.1:${port}/`, 600);
  await until(`!!document.querySelector(".home .continue")`);
  await page.click(".home .continue .go");
  await until(`${PAGE}.includes(${JSON.stringify(first)})`);
  await sleep(500);
  await page.key("h", "KeyH", 72, 2);
  await until(`!!document.querySelector(".find-panel .replace input")`);
  await page.clickText(".find-panel [role=radio]", "This project");
  for (const [field, words] of [[".find-panel .field input", "kamen"], [".find-panel .replace input", "skala"]]) {
    await page.run(`(document.querySelector(${JSON.stringify(field)}).focus(), true)`);
    await page.type(words);
  }
  await until(`!!${pressAll} && ${BAR} === "Saved"`);
  await sleep(300);
  await page.run(GATES);
}
const typeAtEnd = async () => {
  await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
  await page.type(` ${HERS}`);
};
const turn = async () => {
  await page.run(`[...document.querySelectorAll(".sidebar li button .name")].find((el) => el.textContent.trim() === "Drugo").closest("button").click(), true`);
  await until(`${PAGE}.includes("Na poti")`);
};
const leave = async () => {
  await tab("Outline");
  await until(`!document.querySelector(".paper .ProseMirror")`);
  await sleep(80);
};
const CASES = [
  { name: "she writes on, and leaves the page as her own save is still being written", first: "Bila je reka.", count: 1, leaves: "after" },
  { name: "the page has the words too, and she leaves it while the version is still being kept", first: "Bil je kamen.", count: 2, leaves: "during" },
  { name: "she turns to the chapter that has them, writes there, and leaves it meanwhile", first: "Bila je reka.", count: 1, turns: true, leaves: "during" },
  { name: "she turns to the chapter that has them, and stays there", first: "Bil je kamen.", count: 2, turns: true },
];
for (const { name, first, count, turns, leaves } of CASES) {
  await ready(first);
  await hold(VERSION);
  await page.run(`${pressAll}.click(), true`);
  await held(VERSION);
  if (turns) await turn();
  await typeAtEnd();
  if (leaves === "after") {
    await page.key("s", "KeyS", 83, 2);
    await hold(SAVE);
    await release(VERSION);
    await held(SAVE);
    await leave();
    await release(SAVE);
  } else {
    if (leaves) await leave();
    await release(VERSION);
  }
  await sleep(2600);
  await until(`${BAR} === "Saved"`);
  if (leaves) {
    await tab("Write");
    await until(`!!document.querySelector(".paper .ProseMirror p")`);
    await sleep(300);
  }
  const file = Object.fromEntries(await query("SELECT title, plain_text FROM chapters ORDER BY position"));
  const shown = await page.run(PAGE);
  const where = turns ? "Drugo" : "Prvo";
  check(`${name}: her words stay, on the page and in the file`, shown.includes(HERS) && file[where].includes(HERS), JSON.stringify({ shown: shown.slice(-60), file }));
  check("and the words are replaced in both chapters", Object.values(file).join(" ").split("skala").length - 1 === count && !Object.values(file).join(" ").includes("kamen"), JSON.stringify(file));
  // Find is gone with the page once she has left it; what it says is there while she stays.
  if (!leaves) check("as many as it says", (await page.run(STATUS)) === `Replaced: ${count}`, await page.run(STATUS));
}
// The last case is still open: one Ctrl+Z after what she wrote takes the page's own back, and her words stay.
await page.run(`(document.querySelector(".paper .ProseMirror").focus(), true)`);
await page.key("z", "KeyZ", 90, 2);
check("one Ctrl+Z takes the open page's back", await until(`${PAGE}.includes("Na poti leži kamen in čaka. ${HERS}")`, 25), await page.run(PAGE));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
