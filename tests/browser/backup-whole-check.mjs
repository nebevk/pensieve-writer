// A backup holds the whole project (ARCH-31): her own words for the spell checker and where her ideas lie on the map
// too. Both are backed up with a project, and come back into a new one, as on another computer: the word is in the
// project, listed in Settings and taught to Windows again, and each idea lies where it lay. The notes that came back
// show beside the page at once. When the words can't be written, her text is back all the same, and it says so. In her
// own project a word taken out since comes back by itself too, with no writing ticked.
// Usage: node backup-whole-check.mjs [port]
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
const DRIVE = "C:\\Users\\Eva\\Google Drive\\Pensieve";
const fileOf = (project) => `C:\\Users\\Eva\\Documents\\Pensieve\\${project}\\pensieve.db`;
const query = (project, sql) =>
  page.run(`(() => { const d = window.__PV_HARNESS__.books.get(${JSON.stringify(`sqlite:${fileOf(project)}`)}); try { const r = d.exec(${JSON.stringify(sql)}); return r[0] ? r[0].values : []; } catch (error) { return String(error.message ?? error); } })()`);
const wordsIn = (project) => `window.__PV_HARNESS__.books.get(${JSON.stringify(`sqlite:${fileOf(project)}`)}).exec("SELECT count(*) FROM personal_words")[0].values[0][0]`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const answer = (...paths) => page.run(`(window.__PV_HARNESS__.dialogAnswers = ${JSON.stringify(paths)}, true)`);
const press = (label) =>
  page.run(`(() => { const el = [...document.querySelectorAll(".window button")].find((item) => item.textContent.trim() === ${JSON.stringify(label)}); el?.click(); return !!el; })()`);
const openSettingsAt = async (section) => {
  await page.click(".gear");
  await until(`!!document.querySelector(".window nav")`);
  await page.clickText(".window nav button", section);
  await sleep(300);
};
const closeWindow = async () => {
  await page.key("Escape", "Escape", 27);
  await until(`!document.querySelector(".window")`);
};
const listed = () => page.run(`[...document.querySelectorAll(".window ul.words li")].map((li) => li.firstChild.textContent.trim() + ":" + li.querySelector(".tongue").textContent)`);

// The map's cards, where they lie on it.
const mapCards = () =>
  page.run(`Object.fromEntries([...document.querySelectorAll(".ideas-view .map-card")].map((el) => [el.querySelector(".title").textContent.trim(), [parseFloat(el.style.left), parseFloat(el.style.top)]]).sort())`);
const showMap = async () => {
  await page.clickText(".titlebar [role=tab]", "Ideas");
  await until(`!!document.querySelector(".ideas-view .switch")`);
  await page.clickText(".ideas-view .switch button", "Map");
  await until(`document.querySelectorAll(".ideas-view .map-card").length > 0`, 20);
  await sleep(400);
  return mapCards();
};
const mouse = (type, x, y, extra = {}) => page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
async function dragIdea(title, dx, dy) {
  const from = await page.run(`(() => { const card = [...document.querySelectorAll(".ideas-view .map-card")].find((el) => el.querySelector(".title").textContent.trim() === ${JSON.stringify(title)}); const r = card.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await mouse("mouseMoved", from.x, from.y, { button: "none" });
  await mouse("mousePressed", from.x, from.y, { buttons: 1 });
  for (let step = 1; step <= 10; step += 1) {
    await mouse("mouseMoved", from.x + (dx * step) / 10, from.y + (dy * step) / 10, { buttons: 1 });
    await sleep(16);
  }
  await mouse("mouseReleased", from.x + dx, from.y + dy, { buttons: 0 });
  await sleep(400);
}
const newProject = async (name) => {
  await page.click(".titlebar .mark");
  await until(`!!document.querySelector(".home .head button.new")`);
  await page.clickText(".home .head button.new", "New project");
  await until(`!!document.activeElement?.matches(".window .field input")`);
  await page.type(name);
  await page.key("Enter", "Enter", 13);
  await until(`(document.querySelector(".titlebar .project")?.textContent ?? "").trim() === ${JSON.stringify(name)}`);
  await until(`!!document.querySelector(".paper .ProseMirror")`);
  await sleep(600);
};
/** The restore guide with this backup file picked from elsewhere, as on another computer. */
const showBackup = async (path) => {
  await openSettingsAt("Backup & export");
  await press("Start…");
  await until(`!!document.querySelector(".window .guide .choice")`);
  await press("Show the backups");
  await until(`[...document.querySelectorAll(".window .guide button")].some((el) => el.textContent.trim() === "A backup file from elsewhere…")`);
  await answer(path);
  await press("A backup file from elsewhere…");
  await until(`!!document.querySelector(".window .guide .writings input")`);
  return page.run(`document.querySelector(".window .guide")?.innerText ?? ""`);
};
const PAGE = `(document.querySelector(".paper .ProseMirror")?.innerText ?? "")`;
const TEXT = "Čez reko je padal mrak, šepetal je žerjav.";

await page.open(`http://127.0.0.1:${port}/`, 1500);
await page.run(`window.__PV_HARNESS__.forget(), localStorage.setItem("pensieve-prefs", JSON.stringify({ uiLanguage: "en" })), true`);
await page.open(`http://127.0.0.1:${port}/`, 2500);
await until(`!!document.querySelector(".home .continue")`);
await page.clickText(".home button", "Continue writing");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await sleep(800);

// Her project: a line on the page, two ideas placed on the map, and a word of her own.
await page.run(`(() => { const editor = document.querySelector(".paper .ProseMirror"); editor.focus(); const range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(range); return true; })()`);
await page.type(` ${TEXT}`);
await sleep(300);
await page.clickText(".titlebar [role=tab]", "Ideas");
await until(`!!document.querySelector(".ideas-view .new")`);
for (const name of ["Stara hiša", "Čarovnica"]) {
  await page.clickText(".ideas-view .new", "New idea");
  await until(`document.activeElement?.matches(".ideas-view aside.idea input.title")`);
  await page.type(name);
  await sleep(300);
}
await showMap();
await dragIdea("Stara hiša", 60, 260);
const hers = await mapCards();
check("two ideas lie on the map, one where she dragged it", Object.keys(hers).length === 2 && hers["Stara hiša"][1] > hers["Čarovnica"][1] + 200, JSON.stringify(hers));
await openSettingsAt("This writing");
await page.run(`(() => {
  const form = document.querySelector(".window form.actions");
  const select = form.querySelector("select");
  select.value = "sl";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  const input = form.querySelector("input");
  input.value = "Žerjavček";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  form.requestSubmit();
  return true;
})()`);
await until(`document.querySelectorAll(".window ul.words li").length === 1`);

// Its backup, made as the folder is chosen.
await page.clickText(".window nav button", "Backup & export");
await sleep(300);
await answer(DRIVE);
await press("Choose folder…");
check("the project is backed up", await until(`(window.__PV_HARNESS__.backups ?? []).length === 1`));
const backup = await page.run(`window.__PV_HARNESS__.backups[0]`);
const held = JSON.parse(await page.run(`new TextDecoder().decode(Uint8Array.from(atob(window.__PV_HARNESS__.files.get(${JSON.stringify(backup.toLowerCase())}).base64), (c) => c.charCodeAt(0)))`));
check("with her own word in it", same(held.personalWords, [{ language: "sl", word: "Žerjavček" }]), JSON.stringify(held.personalWords ?? Object.keys(held)));
check("and where each idea lies", held.ideaPlaces?.length === 2 && held.ideaPlaces.some((place) => place.y === Math.round(hers["Stara hiša"][1])), JSON.stringify(held.ideaPlaces ?? null));
await closeWindow();

// The word taken out since, in the same project: with no writing ticked the guide brings it back, and nothing else.
const FIRST = "My first project";
const texts = () => query(FIRST, "SELECT id, plain_text FROM chapters ORDER BY id");
await openSettingsAt("This writing");
await page.run(`document.querySelector(".window ul.words li button").click(), true`);
await until(`document.querySelectorAll(".window ul.words li").length === 0`);
await closeWindow();
const button = () => page.run(`(() => { const el = document.querySelector(".window .guide button.primary"); return el ? { label: el.textContent.trim(), off: el.disabled } : null; })()`);
const untick = async () => {
  await page.run(`document.querySelectorAll(".window .guide .writings input:checked").forEach((el) => el.click()), true`);
  await sleep(200);
};
// She is on the second chapter, and stays there.
await page.clickText(".titlebar [role=tab]", "Write");
await until(`!!document.querySelector(".paper .ProseMirror")`);
await page.clickText(".sidebar-head [role=tab]", "Chapters");
await until(`document.querySelectorAll(".sidebar li button .name").length === 2`);
await page.run(`[...document.querySelectorAll(".sidebar li button .name")].at(-1).closest("button").click(), true`);
const HEAD = `(document.querySelector(".paper .ProseMirror > *")?.textContent.trim() ?? "")`;
await until(`${HEAD} === "Chapter 1"`);
const KEPT = "Each writing is kept first as it is now";
check("the guide says each writing is kept first", (await showBackup(backup)).includes(KEPT));
await untick();
check("with no writing ticked, the guide still offers the word", same(await button(), { label: "Bring back the dictionary words", off: false }), JSON.stringify(await button()));
check("and says nothing of writings kept", !(await page.run(`document.querySelector(".window .guide")?.innerText ?? ""`)).includes(KEPT));
const textsBefore = await texts();
await press("Bring back the dictionary words");
await until(`!document.querySelector(".window")`);
check("and brings it back", await until(`(${wordsIn(FIRST)}) === 1`, 20));
check("her text left as it is", same(await texts(), textsBefore), JSON.stringify(await texts()).slice(-200));
check("and she is on the chapter she was on", await until(`${HEAD} === "Chapter 1"`, 10), await page.run(HEAD));
await showBackup(backup);
await untick();
check("with nothing to bring back, the button is off", (await button())?.off === true, JSON.stringify(await button()));
await closeWindow();

// Another computer: a new project, and the backup file brought into it.
await newProject("Nov računalnik");
const guide = await showBackup(backup);
check("the guide says her word comes back too, before anything changes", guide.includes("1 word comes back to the personal dictionary too."), guide.replace(/\s+/g, " ").slice(-260));
const callsBefore = await page.run(`window.__PV_HARNESS__.calls.length`);
await press("Restore 1 writing");
check("her text is back", await until(`${PAGE}.includes(${JSON.stringify(TEXT)}) && !document.querySelector(".window")`), await page.run(`${PAGE}.slice(-80)`));
await sleep(600);
check("her word is in the project", same(await query("Nov računalnik", "SELECT language, word FROM personal_words"), [["sl", "Žerjavček"]]), JSON.stringify(await query("Nov računalnik", "SELECT language, word FROM personal_words")));
await page.click('.ribbon button[title="Notes panel"]');
await until(`document.querySelectorAll("aside.panel .row .name").length > 1`, 20);
const beside = await page.run(`[...document.querySelectorAll("aside.panel .row .name")].map((el) => el.textContent.trim()).sort()`);
check("the ideas that came back are in the list beside the page at once", ["Stara hiša", "Čarovnica"].every((name) => beside.includes(name)), JSON.stringify(beside));
check("and taught to Windows again at once", (await page.run(`window.__PV_HARNESS__.calls.slice(${callsBefore}).filter((call) => call === "add_personal_word").length`)) === 1);
await openSettingsAt("This writing");
check("Settings lists it", same(await listed(), ["Žerjavček:SL"]), JSON.stringify(await listed()));
await closeWindow();
const there = await showMap();
check("each idea lies where it lay", same(there, hers), JSON.stringify({ there, hers }));

// The words can't be written (a full disk, say): her text and ideas come back all the same, and it says what didn't.
await newProject("Poln disk");
await showBackup(backup);
await page.run(`(window.__PV_HARNESS__.failQuery = "INTO personal_words", true)`);
await press("Restore 1 writing");
check("with the words refused, her text is back all the same", await until(`${PAGE}.includes(${JSON.stringify(TEXT)}) && !document.querySelector(".window")`), await page.run(`${PAGE}.slice(-80)`));
check("and it says what isn't", await until(`(document.querySelector(".write-notice")?.textContent ?? "").includes("words of the personal dictionary")`, 20), await page.run(`document.querySelector(".write-notice")?.textContent.trim() ?? "nothing"`));
await page.run(`(window.__PV_HARNESS__.failQuery = "", true)`);
check("the ideas lie where they lay there too", same(await showMap(), hers), JSON.stringify(await mapCards()));

check("no errors on the page", page.problems.length === 0, page.problems.slice(0, 3).join(" | "));
console.log(results.every(Boolean) ? "\nALL PASSED" : `\n${results.filter((ok) => !ok).length} FAILED`);
page.close();
