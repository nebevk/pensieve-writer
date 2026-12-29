// The restore guide in Settings → Backup & export (owner, 14 December): it asks what she wants back and takes her
// to where it is kept. A deleted writing: the library with Deleted open, or, with none there, the copies of deleted writings named.
// A chapter as it was: Earlier versions. A backup: the project's backups, or why there are none. In English.
// Usage: node restore-guide-check.mjs [port]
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
const press = (selector, label) =>
  page.run(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => item.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);
const openGuide = async () => {
  await page.click(".titlebar .gear, .gear");
  await until(`!!document.querySelector(".window")`);
  await page.clickText(".window nav button, .window [role=tab]", "Backup & export");
  await until(`[...document.querySelectorAll(".window button")].some((el) => el.textContent.trim() === "Start…")`);
  await press(".window button", "Start…");
  return until(`!!document.querySelector(".window .guide .choice")`);
};
const choiceText = (index) => page.run(`document.querySelectorAll(".window .guide .choice")[${index}]?.innerText.trim() ?? ""`);
const rowSel = (kind, name) =>
  `[...document.querySelectorAll(".library button.tree-row.${kind}")].find((el) => el.querySelector(".name")?.textContent.trim() === ${JSON.stringify(name)})`;
const choose = async (label) => {
  await until(`!!document.querySelector(".tree-menu")`);
  return page.run(`(() => { const el = [...document.querySelectorAll(".tree-menu button")].find((b) => b.querySelector(".label")?.textContent.trim() === ${JSON.stringify(label)}); if (!el) return false; el.click(); return true; })()`);
};

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en", sidebarView: "library" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);

// Nothing in Deleted: the guide says where a writing deleted for good is instead, and offers no button.
check("Settings' Backup & export has the guide's first question", await openGuide());
const nothing = await choiceText(0);
check("with nothing in Deleted, it says so and names the copies of deleted writings", /Nothing is in Deleted now\./.test(nothing) && /Copies of deleted writings/.test(nothing) && !nothing.includes("Open Deleted"), nothing);

// No backup folder yet: the list says why it is empty, and Back returns to the question.
await press(".window .guide button", "Show the backups");
check("with no backup folder, the list says how to get one", await until(`(document.querySelector(".window .guide")?.innerText ?? "").includes("No backup folder is chosen yet")`));
await press(".window .guide button", "Back");
check("Back returns to the first question", await until(`document.querySelectorAll(".window .guide .choice").length === 3`));

// A chapter as it was: Settings closes and Earlier versions opens.
await press(".window .guide button", "Open Earlier versions");
check("Open Earlier versions closes Settings and opens them", await until(`!document.querySelector(".window .guide") && !!document.querySelector(".history")`));
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".history")`);

// A writing in Deleted: the guide opens the library on it.
await page.click(".sidebar-head .add");
await choose("New writing");
await until(`!!document.activeElement?.closest(".tree-input")`);
await page.type("Stara zgodba");
await page.key("Enter", "Enter", 13);
await until(`(document.querySelector(".titlebar .project")?.textContent ?? "").includes("Stara zgodba")`);
await sleep(500);
await page.run(`(() => { const el = ${rowSel("writing", "Stara zgodba")}; const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 10 })); return true; })()`);
await choose("Delete");
await until(`!!document.querySelector(".tree-menu .question")`);
await choose("Delete");
await until(`!!(${rowSel("deleted", "Deleted")})`);
await sleep(400);
// Deleted folds itself away, as she might have left it.
await page.run(`(() => { const el = ${rowSel("deleted", "Deleted")}; if (el?.getAttribute("aria-expanded") === "true") el.click(); return true; })()`);
await sleep(200);
await openGuide();
check("with a writing in Deleted, the guide says where it waits", (await choiceText(0)).includes("Deleted writings wait in Deleted"), await choiceText(0));
await page.shoot(`${shots}restore-guide-what.png`);
await press(".window .guide button", "Open Deleted");
check(
  "Open Deleted closes Settings and shows the writing in the Deleted folder, open",
  await until(`!document.querySelector(".window") && !!(${rowSel("writing", "Stara zgodba")}) && (${rowSel("deleted", "Deleted")})?.getAttribute("aria-expanded") === "true"`),
);

// The same number of words, other words: the backup says so and is ticked, never "the same as now".
const pageOf = (text) => page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`).then(() => page.type(text));
const save = async () => {
  await page.key("s", "KeyS", 83, 2);
  await until(`/^Saved/.test(document.querySelector(".titlebar .save")?.textContent.trim() ?? "")`);
};
const backupRow = async () => {
  await press(".window .guide button", "Show the backups");
  await until(`document.querySelectorAll(".window .guide .backup").length === 2`);
  await page.run(`document.querySelector(".window .guide .backup").click(), true`);
  await until(`!!document.querySelector(".window .guide .writings input")`);
  return page.run(`[...document.querySelectorAll(".window .guide .writings label")].map((row) => ({ title: row.querySelector(".title").textContent.trim(), change: row.querySelector(".change").textContent.trim(), ticked: row.querySelector("input").checked }))`);
};
await pageOf(" Prvi žerjav");
await save();
await page.click(".titlebar .gear, .gear");
await until(`!!document.querySelector(".window")`);
await page.clickText(".window nav button, .window [role=tab]", "Backup & export");
await sleep(300);
await page.run(`(window.__PV_HARNESS__.dialogAnswers = ["C:\\\\Users\\\\Eva\\\\Google Drive\\\\Pensieve"], true)`);
await press(".window button", "Choose folder…");
await until(`[...document.querySelectorAll(".window .path")].some((el) => el.textContent.includes("Google Drive"))`);
await until(`(window.__PV_HARNESS__.backups ?? []).length === 1`);
const BACKUPS_ROW = `([...document.querySelectorAll(".window .row")].find((row) => row.querySelector(".what > span")?.textContent.trim() === "Backups")?.innerText ?? "")`;
check("the backups' row says when this project's last one was made", await until(`${BACKUPS_ROW}.includes("The last copy of this project was made just now.")`), await page.run(BACKUPS_ROW));
await press(".window button", "Back up now");
check("Back up now makes another, though nothing changed", await until(`(window.__PV_HARNESS__.backups ?? []).length === 2`));
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
await openGuide();
const unchanged = await backupRow();
check("a backup like the project now says each writing is the same", unchanged.length > 0 && unchanged.every((row) => /the same as now$/.test(row.change)), JSON.stringify(unchanged));
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
await page.selectWords("Prvi");
await page.type("Drugi");
await save();
check("the guide starts over each time Settings opens, never on an old comparison", await openGuide());
const changed = await backupRow();
check(
  "with as many words but other ones, it says the text is different, and only that writing is ticked",
  changed[0]?.ticked && /as many as now, but the text is different$/.test(changed[0].change) && !changed[1]?.ticked,
  JSON.stringify(changed),
);

await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);

// Google Drive isn't running: the folder can't be read. That isn't a folder without backups, and the row says when
// the last one worked; the guide says the same.
await page.run(`(window.__PV_HARNESS__.folderGone = true)`);
await openGuide();
check(
  "a folder that can't be read says so, and when a backup last worked, not that there are none",
  await until(`${BACKUPS_ROW}.includes("This folder can't be opened now") && ${BACKUPS_ROW}.includes("The last backup that worked was just now.")`, 40) &&
    !(await page.run(`/No backups in this folder|no copy here/.test(${BACKUPS_ROW})`)),
  await page.run(BACKUPS_ROW),
);
await press(".window .guide button", "Show the backups");
check(
  "and so does the guide",
  await until(`(document.querySelector(".window .guide")?.innerText ?? "").includes("This folder can't be opened now")`, 40),
  await page.run(`document.querySelector(".window .guide")?.innerText ?? ""`),
);
await press(".window button", "Back up now");
check(
  "a backup into it fails, and the row still says what to look at",
  await until(`!!document.querySelector(".window .said")`, 40) && (await page.run(`document.querySelectorAll(".window .problem").length`)) === 1 && (await page.run(`${BACKUPS_ROW}.includes("check that its program is running")`)),
  await page.run(BACKUPS_ROW),
);
await page.run(`(window.__PV_HARNESS__.folderGone = false, true)`);
await press(".window button", "Back up now");
check("Drive running again, the next one puts it right", await until(`document.querySelectorAll(".window .problem").length === 0 && ${BACKUPS_ROW}.includes("In this folder: 3 backups")`, 40), await page.run(BACKUPS_ROW));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
