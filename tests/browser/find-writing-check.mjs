// Find left open while she writes (ED-8): it marks the words on the page and never takes her cursor to one, or what she
// typed next went in over it. So when she turns to another chapter and writes on, when a heading makes a chapter as she
// writes, and when she goes from the field straight to the page; with the keyboard in the field it goes to the first
// match, as ever. Usage: node find-writing-check.mjs [port]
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
const CTRL = 2;
const DB = `window.__PV_HARNESS__.books.get(${JSON.stringify("sqlite:C:\\Users\\Eva\\Documents\\Pensieve\\My first project\\pensieve.db")})`;
const PAGE = `(document.querySelector(".paper .ProseMirror")?.innerText.replace(/\\s+/g, " ").trim() ?? "")`;
const COUNTER = `(document.querySelector(".find-panel .counter")?.textContent.trim() ?? "")`;
const MARKED = `[...document.querySelectorAll(".paper .pv-find")].map((el) => el.textContent).join()`;
const CURRENT = `[...document.querySelectorAll(".paper .pv-find-current")].map((el) => el.textContent).join()`;
const ON_PAGE = `!!document.activeElement?.closest(".paper .ProseMirror")`;
/** Letter by letter, as she types. */
const write = async (words) => {
  for (const letter of words) {
    await page.type(letter);
    await sleep(45);
  }
};
const enter = () => page.key("Enter", "Enter", 13);
const turn = (name) => page.mouse(".sidebar li button .name", name);

/** Two chapters with these lines, the first open on the page, and find open on "kamen". */
async function ready(first, second) {
  await page.open(`http://127.0.0.1:${port}/`, 900);
  await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", theme: "daylight", sidebarView: "chapters" })), true`);
  await page.open(`http://127.0.0.1:${port}/`, 600);
  await until(`!!document.querySelector(".home .continue")`);
  await sleep(400);
  const rows = [["Prvo", first], ["Drugo", second]].map(([title, lines]) => [title, lines.join("\n"), JSON.stringify({ type: "doc", content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) })]);
  await page.run(`(() => {
    const ids = ${DB}.exec("SELECT id FROM chapters ORDER BY position")[0].values.flat();
    ${JSON.stringify(rows)}.forEach(([title, text, json], at) => ${DB}.run("UPDATE chapters SET title = ?, plain_text = ?, content_json = ? WHERE id = ?", [title, text, json, ids[at]]));
    return true;
  })()`);
  await page.open(`http://127.0.0.1:${port}/`, 600);
  await until(`!!document.querySelector(".home .continue")`);
  await page.click(".home .continue .go");
  await until(`${PAGE}.includes(${JSON.stringify(first[0])})`);
  await sleep(500);
  await page.key("f", "KeyF", 70, CTRL);
  await until(`!!document.activeElement?.closest(".find-panel .field")`);
  await page.type("kamen");
}

// She turns to another chapter: the page takes the keyboard at its end, as always, and she writes on.
await ready(["Bil je kamen."], ["Na poti leži kamen in čaka."]);
check("typed in the field, find goes to the first match", (await until(`${CURRENT} === "kamen"`, 40)) && (await page.run(COUNTER)) === "1 of 1", await page.run(COUNTER));
await turn("Drugo");
await until(`${PAGE}.includes("Na poti") && ${ON_PAGE}`);
await until(`${MARKED} === "kamen"`, 40);
check("on the chapter she turns to the words are marked and counted, her cursor left alone", (await page.run(COUNTER)) === "1 match" && (await page.run(CURRENT)) === "" && (await page.run(`getSelection().toString()`)) === "", await page.run(COUNTER));
await write(" Nova poved, čšž.");
check("what she writes goes in where the cursor was, and the word found stays", (await page.run(PAGE)) === "Drugo Na poti leži kamen in čaka. Nova poved, čšž.", await page.run(PAGE));
await sleep(900);
await page.run(`document.querySelector('.find-panel button[aria-label="Next (Enter)"]').click(), true`);
check("find's arrow goes to it when she asks", (await until(`${CURRENT} === "kamen"`, 20)) && (await page.run(COUNTER)) === "1 of 1", await page.run(COUNTER));

// A heading in the middle of a page makes a chapter, and the page turns to it while she writes on.
await ready(["Bila je reka.", "Na poti leži kamen in čaka."], ["Konec."]);
await until(`${CURRENT} === "kamen"`, 40);
await page.mouse(".paper .ProseMirror p", "Bila je reka.");
await sleep(100);
await enter();
await write("## Novo");
await enter();
await write("Tukaj pišem naprej brez premora.");
await sleep(400);
check("a heading makes a chapter as she writes on: her words stay together, and the word found stays", (await page.run(PAGE)) === "Novo Tukaj pišem naprej brez premora. Na poti leži kamen in čaka.", await page.run(PAGE));

// From the field straight to the page, before find has looked.
await ready(["Bil je kamen."], ["Konec."]);
await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
await until(`${MARKED} === "kamen"`, 40);
await write(" Bila je reka.");
check("from the field straight to the page: the word found stays too", (await page.run(PAGE)) === "Prvo Bil je kamen. Bila je reka.", await page.run(PAGE));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
