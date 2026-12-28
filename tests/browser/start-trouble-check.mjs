// A start whose project won't open (ARCH-1): Home says so and why, with her projects to open instead, Try again,
// Open another project and New project; never a throwaway page whose words have no file to go to. Try again opens
// the project once its file can be read; another project opens and saves into its own file.
// Usage: node start-trouble-check.mjs [port]
import { connect, sleep } from "./cdp.mjs";

const port = Number(process.argv[2] ?? 4176);
const shots = new URL("./shots/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const page = await connect({ width: 1366, height: 768 });
await page.harness({ keep: true });
// Files that won't open from the first moment of a start, as failOpen does later on.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `window.__PV_HARNESS__.failOpen = localStorage.getItem("pv-fail-open") ?? "";`,
});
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
const FIRST = "My first project";
const failing = (name) => page.run(`(localStorage.setItem("pv-fail-open", ${JSON.stringify(name)}), window.__PV_HARNESS__.failOpen = ${JSON.stringify(name)}, true)`);
const trouble = () => page.run(`(() => { const el = document.querySelector(".start-trouble"); return el ? { text: el.innerText, projects: [...el.querySelectorAll("li button")].map((button) => button.textContent.trim()) } : null; })()`);
const restart = async () => {
  await page.run(`window.__PV_HARNESS__.keepAll(), true`);
  await page.open(`http://127.0.0.1:${port}/`, 1500);
};
// The words of every chapter in the files whose path has these words.
const words = (name) =>
  page.run(`[...window.__PV_HARNESS__.books.entries()].filter(([key]) => key.includes(${JSON.stringify(name)})).flatMap(([, db]) => db.exec("SELECT plain_text FROM chapters")[0]?.values.flat() ?? []).join("\\n")`);
const writings = (name) =>
  page.run(`[...window.__PV_HARNESS__.books.entries()].filter(([key]) => key.includes(${JSON.stringify(name)})).flatMap(([, db]) => db.exec("SELECT title FROM projects")[0]?.values.flat() ?? [])`);

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "sl", theme: "daylight", sidebarView: "library" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 1500);
await until(`!!document.querySelector(".home .continue")`);

// A second project to open instead.
await page.clickText(".home button", "Nov projekt");
await until(`!!document.querySelector(".window input")`);
await page.run(`(() => { const input = document.querySelector(".window input:not([type=radio]):not([type=checkbox])"); input.focus(); input.select(); return true; })()`);
await page.type("Drugi projekt");
await page.key("Enter", "Enter", 13);
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(600);
const first = await page.run(`JSON.parse(localStorage.getItem("pensieve-prefs")).knownProjects.map((book) => book.title)`);
const FAILING = first.find((title) => title !== "Drugi projekt") ?? FIRST;
// Back in the first one, which is then the one the next start opens.
await page.run(`(() => { const row = [...document.querySelectorAll(".library button.tree-row.project")].find((el) => el.querySelector(".name")?.textContent.trim() === ${JSON.stringify(FAILING)}); row?.click(); return !!row; })()`);
await until(`JSON.parse(localStorage.getItem("pensieve-prefs")).lastOpened.path.includes(${JSON.stringify(FAILING)})`);
await sleep(400);
const before = { first: await words(FAILING), writings: await writings(FAILING) };

await failing(FAILING);
await restart();
check("a project that won't open is said on Home", await until(`!!document.querySelector(".home .start-trouble")`), JSON.stringify(await trouble()));
const shown = await trouble();
check(
  "with why, her projects to open instead, and the ways on",
  shown?.text.includes("Projekta ni bilo mogoče odpreti") && shown.text.includes("Poskusi znova") && shown.text.includes("Odpri drug projekt") && shown.text.includes("Nov projekt") && shown.projects.includes("Drugi projekt"),
  JSON.stringify(shown),
);
check("no page to write on, whose words would go nowhere", !(await page.run(`!!document.querySelector(".ProseMirror, .home .continue")`)));
await page.shoot(`${shots}start-trouble.png`);
await page.click(".gear");
await page.key("/", "Digit7", 55, 2 | 8);
await page.key("N", "KeyN", 78, 2 | 8);
await sleep(400);
check("Settings, the shortcuts and Quick idea stay shut, with no project to belong to", !(await page.run(`!!document.querySelector(".window")`)));
await page.clickText(".start-trouble button", "Poskusi znova");
await sleep(600);
check("Try again while it still won't open says so again", !!(await trouble()));
await failing("");
await page.clickText(".start-trouble button", "Poskusi znova");
check("Try again opens it once its file can be read", (await until(`!!document.querySelector(".home .continue")`)) && !(await trouble()));
check("Settings stay shut then too: nothing asked for before opens by itself", !(await page.run(`!!document.querySelector(".window")`)));
check("the project is as it was, with no writing added", (await words(FAILING)) === before.first && JSON.stringify(await writings(FAILING)) === JSON.stringify(before.writings), JSON.stringify(await writings(FAILING)));

// The first one won't open again: the second opens from the list, and what she types goes into its own file.
await failing(FAILING);
await restart();
await until(`!!document.querySelector(".home .start-trouble")`);
await page.clickText(".start-trouble li button", "Drugi projekt");
check("another project opens from the list, in Write", (await until(`!!document.querySelector(".paper .ProseMirror")`)) && !(await trouble()));
await sleep(700);
await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
await page.type("Žerjav nad Čatežem.");
await page.key("s", "KeyS", 83, 2);
await sleep(600);
check("what she writes there is saved in it", (await words("Drugi projekt")).includes("Žerjav nad Čatežem."), await words("Drugi projekt"));
check("and it says it is saved", await until(`/^Shranjeno/.test(document.querySelector(".titlebar .save")?.textContent.trim() ?? "")`), await page.run(`document.querySelector(".titlebar .save")?.textContent.trim()`));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
