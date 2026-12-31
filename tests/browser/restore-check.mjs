// The restore drill (IMP-7): a book with č, š, ž and a picture is written to the project's database, kept as
// an earlier version and as a Drive backup, written over, and put back from each; every time the page must
// read exactly as it did, the picture too, and still after Pensieve starts again. Then a look at how the
// file keeps the picture (IMP-6): once, however many saves and earlier versions there are.
// Usage: node restore-check.mjs [port]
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
const until = async (expression, tries = 80) => {
  for (let attempt = 0; attempt < tries; attempt += 1) {
    if (await page.run(expression)) return true;
    await sleep(150);
  }
  return false;
};

const PICTURE = "C:\\Users\\Eva\\Pictures\\reka.png";
const BACKUPS = "C:\\Users\\Eva\\Google Drive\\Pensieve";
// The page as she sees it: its words, and the picture's own data.
const seen = () =>
  page.run(`(() => {
    const editor = document.querySelector(".paper .ProseMirror");
    return editor ? { text: editor.innerText.replace(/\\s+$/, ""), pictures: [...editor.querySelectorAll("img")].map((img) => img.getAttribute("src")) } : null;
  })()`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// The project's file as SQLite holds it (sql.js here).
const fileQuery = (sql) =>
  page.run(`(() => { const key = [...window.__PV_HARNESS__.books.keys()].find((name) => name.includes("My first project")); const r = window.__PV_HARNESS__.books.get(key).exec(${JSON.stringify(sql)}); return r[0] ? r[0].values : []; })()`);
// How the file keeps pictures (IMP-6): rows of the pictures table, and what chapters and earlier versions hold.
const pictureCounts = async () => {
  const [row] = await fileQuery(`SELECT
    (SELECT COUNT(*) FROM pictures),
    (SELECT COUNT(*) FROM chapters WHERE content_json LIKE '%data:image%'),
    (SELECT COUNT(*) FROM chapters WHERE content_json LIKE '%pensieve-picture:%'),
    (SELECT COUNT(*) FROM snapshots WHERE payload LIKE '%data:image%'),
    (SELECT COUNT(*) FROM snapshots WHERE payload LIKE '%pensieve-picture:%')`);
  return { pictures: row[0], chaptersWithData: row[1], chaptersNaming: row[2], versionsWithData: row[3], versionsNaming: row[4] };
};
const toEnd = () =>
  page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
// Ctrl+S, then the window bar says it is saved.
const save = async () => {
  await page.key("s", "KeyS", 83, 2);
  return until(`/^Saved/.test(document.querySelector(".titlebar .save")?.textContent.trim() ?? "")`);
};
const answer = (...paths) => page.run(`(window.__PV_HARNESS__.dialogAnswers = ${JSON.stringify(paths)}, true)`);
// A button by its whole label, the first there: the backup's "Choose folder…" is above the Word copy's.
const press = (selector, label) =>
  page.run(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => item.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);
const openSettingsAt = async (section) => {
  await page.click(".titlebar .gear, .gear");
  await until(`!!document.querySelector(".window")`);
  await page.clickText(".window nav button, .window [role=tab]", section);
  await sleep(300);
};
const closeWindow = async () => {
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);
};
// With Ctrl+A, as she would: a selection made by a script just after the focus is one the editor, on a busy computer,
// hasn't seen yet, and puts its own cursor back over.
const wipe = async (words) => {
  await page.run(`document.querySelector(".paper .ProseMirror").focus(), true`);
  await page.key("a", "KeyA", 65, 2);
  await page.key("Delete", "Delete", 46);
  await page.type(words);
  await save();
};

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 500);
await until(`!!document.querySelector(".home .continue")`);
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);

// The book: her words with č, š, ž, and a picture from her Pictures folder.
await page.run(`(() => {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 320;
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#e8b04a"; pen.fillRect(0, 0, 480, 320);
  pen.fillStyle = "#2f5d8a"; pen.fillRect(40, 180, 400, 100);
  pen.fillStyle = "#b5483a"; pen.beginPath(); pen.arc(240, 120, 60, 0, Math.PI * 2); pen.fill();
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  window.__PV_HARNESS__.files.set(${JSON.stringify(PICTURE.toLowerCase())}, { path: ${JSON.stringify(PICTURE)}, base64 });
  return true;
})()`);
await toEnd();
await page.key("Enter", "Enter", 13);
await page.type("Čez reko je padal mrak, šepetal je žerjav.");
await page.key("Enter", "Enter", 13);
await page.type("Druga vrstica: č, š, ž in Č, Š, Ž.");
await page.key("Enter", "Enter", 13);
await answer(PICTURE);
await page.click('.ribbon button[aria-label="Image"]');
await until(`!!document.querySelector(".paper .ProseMirror img")?.complete`);
await toEnd();
await page.type("Pod sliko: konec poglavja.");
check("the book is written, with its picture, and saved", (await save()) && (await seen())?.pictures.length === 1, JSON.stringify((await seen())?.text.slice(-60)));

// Three hours later (the clock moved on), one more word: that save keeps the book it writes over as an earlier version.
const later = (hours) =>
  page.run(`(() => {
    const Real = (window.RealDate ??= Date);
    const shift = ${hours} * 60 * 60 * 1000;
    window.Date = class extends Real {
      constructor(...args) { if (args.length === 0) super(Real.now() + shift); else super(...args); }
      static now() { return Real.now() + shift; }
    };
    return true;
  })()`);
await later(3);
await toEnd();
await page.type(" Še ena beseda.");
await save();
const kept = await seen();
check("the book as kept: words with č, š, ž and the picture", /Čez reko je padal mrak, šepetal je žerjav\./.test(kept.text) && /č, š, ž in Č, Š, Ž/.test(kept.text) && kept.pictures.length === 1 && kept.pictures[0].startsWith("data:image/"), JSON.stringify({ text: kept.text.slice(-80), picture: kept.pictures[0]?.slice(0, 30) }));
let counts = await pictureCounts();
const [[storedPicture]] = await fileQuery("SELECT data FROM pictures");
check(
  "the file keeps the picture once: the chapter and its earlier versions only name it",
  counts.pictures === 1 && storedPicture === kept.pictures[0] && counts.chaptersWithData === 0 && counts.chaptersNaming === 1 && counts.versionsWithData === 0 && counts.versionsNaming >= 1,
  JSON.stringify(counts),
);

// Hours later it is written over: the version that very save keeps has the last word too, though it was typed after
// the version before it (ARCH-2). Then put back from it.
await later(6);
await wipe("Vse je izginilo.");
check("written over: the words and the picture are gone", !(await seen()).text.includes("žerjav") && (await seen()).pictures.length === 0);
await page.clickText("button", "Earlier versions");
await until(`!!document.querySelector(".history button[aria-pressed]")`);
// The newest is the one the save that wiped the page kept.
await page.run(`document.querySelector(".history button[aria-pressed]").click(), true`);
await until(`(document.querySelector(".history .text")?.textContent ?? "").includes("žerjav")`);
check("the earlier version shows the chapter as it was", (await page.run(`document.querySelector(".history .text")?.textContent ?? ""`)).includes("Še ena beseda."));
await page.clickText(".window footer button, .history button", "Restore this chapter");
await until(`!document.querySelector(".history") && (document.querySelector(".paper .ProseMirror")?.innerText ?? "").includes("žerjav")`);
await sleep(600);
const fromVersion = await seen();
check("restored from the earlier version: every word and the picture, exactly", same(fromVersion, kept), JSON.stringify({ text: fromVersion.text === kept.text, pictures: same(fromVersion.pictures, kept.pictures) }));
await save();

// A Drive backup, the book written over again, and put back from the backup.
await openSettingsAt("Backup & export");
await answer(BACKUPS);
await press(".window button", "Choose folder…");
await until(`[...document.querySelectorAll(".window .path")].some((el) => el.textContent.includes("Google Drive"))`);
// What Pensieve's backups take in the folder (SV-15), under it; each project's when there are several.
const usage = () => page.run(`[...document.querySelectorAll(".window .usage-total, .window .usage li")].map((el) => el.textContent.trim())`);
check("a new folder gets its first backup at once (ARCH-28)", await until(`(window.__PV_HARNESS__.backups ?? []).length === 1`));
const backupPath = await page.run(`window.__PV_HARNESS__.backups[0]`);
const backupText = await page.run(`new TextDecoder().decode(Uint8Array.from(atob(window.__PV_HARNESS__.files.get(window.__PV_HARNESS__.backups[0].toLowerCase()).base64), (c) => c.charCodeAt(0)))`);
check("it is the book, written to the Drive folder, its picture inside", backupPath?.startsWith(`${BACKUPS}\\pensieve-`) && backupText.includes("šepetal je žerjav") && backupText.includes(kept.pictures[0]), backupPath);
check(
  "then the folder says how many backups Pensieve keeps there, and their size",
  await until(`/^In this folder: 1 backup, [\\d.,]+ (KB|MB)\\. Pensieve keeps the newest 20 of each project\\.$/.test(document.querySelector(".window .usage-total")?.textContent.trim() ?? "")`),
  JSON.stringify(await usage()),
);
await page.run(`(() => {
  const path = ${JSON.stringify(`${BACKUPS}\\pensieve-zz99yy88-2026-10-19T08-00-00.000Z.json`)};
  const bytes = new TextEncoder().encode(JSON.stringify({ kind: "pensieve-backup", format: 2, project: { id: "zz99yy88", title: "Vrt in čaša" } }));
  window.__PV_HARNESS__.files.set(path.toLowerCase(), { path, base64: btoa(String.fromCharCode(...bytes)) });
  return true;
})()`);
await closeWindow();
await openSettingsAt("Backup & export");
await until(`document.querySelectorAll(".window .usage li").length === 2`);
const listed = await usage();
check(
  "with another project's backup there too, each project is listed by name, the one backed up last first",
  /^In this folder: 2 backups, /.test(listed[0] ?? "") && /^.+: 1 backup, [\d.,]+ (KB|MB)$/.test(listed[1] ?? "") && listed[2] === "Vrt in čaša: 1 backup, 1 KB",
  JSON.stringify(listed),
);
const row = await page.run(`(() => { const r = document.querySelector(".window .usage").closest(".row").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
await page.shoot(`${shots}backup-meter.png`, row);
await closeWindow();
await wipe("Spet vse izginilo.");
await openSettingsAt("Backup & export");
// The restore guide (owner, 14 December): what she wants back first, then the project's backups by date, then
// what the one picked holds against the project now, before anything changes.
await press(".window button", "Start…");
await until(`!!document.querySelector(".window .guide .choice")`);
const ways = await page.run(`[...document.querySelectorAll(".window .guide .choice .name")].map((el) => el.textContent.trim())`);
check("the guide asks what she wants back: a deleted writing, a chapter as it was, or a backup", same(ways, ["A writing I deleted", "A chapter as it was earlier", "The project as it was in a backup"]), JSON.stringify(ways));
await press(".window .guide button", "Show the backups");
const listedBackups = () => page.run(`[...document.querySelectorAll(".window .guide .backup")].map((el) => el.textContent.trim())`);
check("it lists the project's backups by day and time, without a file picker", await until(`document.querySelectorAll(".window .guide .backup").length === 1`), JSON.stringify(await listedBackups()));
await page.shoot(`${shots}restore-guide-list.png`);
await page.run(`document.querySelector(".window .guide .backup").click(), true`);
await until(`!!document.querySelector(".window .guide .writings input")`);
const shown = await page.run(`[...document.querySelectorAll(".window .guide .writings label")].map((el) => ({ title: el.querySelector(".title").textContent.trim(), change: el.querySelector(".change").textContent.trim(), ticked: el.querySelector("input").checked }))`);
check(
  "the backup shows its writing with its words then and now, ticked as it would change",
  shown.length === 1 && shown[0].ticked && /^[\d,]+ words then, [\d,]+ words now$/.test(shown[0].change),
  JSON.stringify(shown),
);
check("and nothing changed yet", !(await seen()).text.includes("žerjav"));
await page.shoot(`${shots}restore-guide-contents.png`);
await press(".window .guide button", "Restore 1 writing");
await until(`(document.querySelector(".paper .ProseMirror")?.innerText ?? "").includes("žerjav")`);
check("restored, Settings close and the keyboard is on the page", await until(`!document.querySelector(".window") && !!document.activeElement?.closest(".paper .ProseMirror")`, 20), await page.run(`document.activeElement?.outerHTML.slice(0, 80)`));
await closeWindow();
await sleep(600);
const fromBackup = await seen();
check("restored from the backup: every word and the picture, exactly", same(fromBackup, kept), JSON.stringify({ text: fromBackup.text === kept.text, pictures: same(fromBackup.pictures, kept.pictures) }));
await save();

// Pensieve starts again: the same book.
await page.run(`window.__PV_HARNESS__.keepAll(), true`);
await page.open(`http://127.0.0.1:${port}/`, 1000);
await until(`!!document.querySelector(".home .continue")`);
await page.clickText(".home button", "Continue writing");
await until(`(document.querySelector(".paper .ProseMirror")?.innerText ?? "").includes("žerjav")`);
await sleep(800);
const again = await seen();
check("after starting again, still every word and the picture", same(again, kept), JSON.stringify({ text: again.text === kept.text, pictures: same(again.pictures, kept.pictures) }));
counts = await pictureCounts();
// The "Before restore" versions are of the page written over, without the picture.
check(
  "after two restores and a restart, still one picture in the file, no version holding its data",
  counts.pictures === 1 && counts.chaptersWithData === 0 && counts.chaptersNaming === 1 && counts.versionsWithData === 0 && counts.versionsNaming >= 1,
  JSON.stringify(counts),
);

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
