// A to-do on the board is deleted only after she says so a second time (owner, 14 December): Delete asks,
// Cancel keeps it, and Delete then takes it from the board and the file. In English.
// Usage: node todo-delete-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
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
const FIRST = "C:\\Users\\Eva\\Documents\\Pensieve\\My first project\\pensieve.db";
const DB = `window.__PV_HARNESS__.books.get(${JSON.stringify(`sqlite:${FIRST}`)})`;
const query = (sql) => page.run(`(() => { const r = ${DB}.exec(${JSON.stringify(sql)}); return r[0] ? r[0].values : []; })()`);
const slip = (title) => `[...document.querySelectorAll(".board .slip")].find((el) => el.querySelector(".title")?.textContent.trim() === ${JSON.stringify(title)})`;
const clickIn = (title, label) =>
  page.run(`(() => { const b = [...(${slip(title)})?.querySelectorAll("button") ?? []].find((el) => el.textContent.trim() === ${JSON.stringify(label)}); if (!b) return false; b.click(); return true; })()`);
const tasks = async () => JSON.stringify(await query("SELECT title FROM tasks ORDER BY title"));

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", homeLayout: "list" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 2500);
await until(`!!document.querySelector(".home .continue")`);
// Two to-dos, as if written before, with č, š and ž.
const projectId = (await query("SELECT project_id FROM shelf"))[0][0];
await page.run(`(() => {
  for (const [id, title] of [["t1", "Preveri letnico mlina, čaša"], ["t2", "Napiši konec, šola in žaba"]]) {
    ${DB}.run("INSERT INTO tasks (id, project_id, title, todo_state, updated_at, chapter_id, note_id) VALUES (?, ?, ?, 'todo', ?, '', '')", [id, ${JSON.stringify(projectId)}, title, new Date().toISOString()]);
  }
  return true;
})()`);
// Into the project and back, so Home reads the to-dos; then the board from Home's "All to-dos".
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(600);
await page.click(".titlebar .home-link, .titlebar .mark");
await until(`!!document.querySelector(".home .todos .link")`);
await sleep(400);
await page.click(".home .todos .link");
const onBoard = await until(`!!(${slip("Napiši konec, šola in žaba")})`);
check("the board shows both to-dos", onBoard, await page.run(`[...document.querySelectorAll(".board .slip .title")].map((el) => el.textContent.trim()).join(" | ")`));

const TITLE = "Napiši konec, šola in žaba";
await clickIn(TITLE, "Edit");
await until(`!!(${slip(TITLE)})?.querySelector("form.edit")`);
await clickIn(TITLE, "Delete");
await sleep(400);
const asked = await page.run(`(${slip(TITLE)})?.querySelector(".ask")?.textContent.trim() ?? ""`);
check("Delete asks first", asked === "Delete this to-do?", asked);
check("and nothing is deleted before she answers", (await tasks()).includes("Napiši konec"), await tasks());

await clickIn(TITLE, "Cancel");
await sleep(300);
check("Cancel keeps it, and the question goes", !(await page.run(`!!(${slip(TITLE)})?.querySelector(".ask")`)) && (await tasks()).includes("Napiši konec"), await tasks());

await clickIn(TITLE, "Delete");
await until(`!!(${slip(TITLE)})?.querySelector(".ask")`);
await clickIn(TITLE, "Delete");
const gone = await until(`!(${slip(TITLE)})`);
await sleep(400);
check("Delete, answered, takes it from the board and the file", gone && (await tasks()) === '[["Preveri letnico mlina, čaša"]]', await tasks());

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
