// What Pensieve tells her (IMP-102, ST-12). Leaving a page she changed nothing on says nothing and saves nothing, and
// what she typed is saved however she leaves. Everything that isn't about saving is a slip at the top of the window, in
// every view and over any window: an idea kept from Home, a backup that failed (once for each project), something that
// didn't work. One said while she is in another window waits for her, and none takes the keyboard. "Not saved" is said
// only when it is so. Where they stand is notices-place-check.mjs's.
// Usage: node notices-check.mjs [port]
import { sleep } from "./cdp.mjs";
import { BAR, HEADER, dbOf, openPensieve } from "./notices-page.mjs";
import { clickFound } from "./tree-unfold.mjs";

const port = Number(process.argv[2] ?? 4176);
const { page, check, until, start, inWrite, write, home, tab, toEnd, notices, says, clear, quickIdea, choose, done } = await openPensieve(port);
// The window bar's save words, each as it was said.
await page.send("Page.addScriptToEvaluateOnNewDocument", {
  source: `(() => {
    const words = (window.__WORDS__ = []);
    let last = null;
    const look = () => {
      const now = document.querySelector(".titlebar .save")?.textContent.replace(/\\s+/g, " ").trim() ?? "";
      if (now !== last) words.push((last = now));
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, characterData: true });
  })();`,
});
const DB = dbOf("My first project");
const query = (sql) => page.run(`(${DB}.exec(${JSON.stringify(sql)})[0]?.values ?? [])`);
const stored = async (words) => (await query("SELECT plain_text FROM chapters")).flat().join("\n").includes(words);

/** What the window bar said and what went to the file while `act` ran, and until a save would have come. */
const during = async (act, wait = 2800) => {
  const before = await page.run(`({ words: window.__WORDS__.length, calls: window.__PV_HARNESS__.calls.length })`);
  const kept = (await query("SELECT count(*) FROM snapshots"))[0][0];
  const updated = (await query("SELECT max(updated_at) FROM projects"))[0][0];
  await act();
  await sleep(wait);
  const after = await page.run(`({
    words: window.__WORDS__.slice(${before.words}).filter(Boolean),
    writes: window.__PV_HARNESS__.calls.slice(${before.calls}).filter((call) => call.startsWith("plugin:sql|execute") && !/PRAGMA|BEGIN|COMMIT|SET opened_at/.test(call)).map((call) => call.replace("plugin:sql|execute ", "").slice(0, 40)),
  })`);
  return { ...after, versions: (await query("SELECT count(*) FROM snapshots"))[0][0] - kept, touched: (await query("SELECT max(updated_at) FROM projects"))[0][0] !== updated };
};
const quietly = (seen) => !seen.words.some((word) => word !== "Saved") && seen.writes.length === 0 && seen.versions === 0 && !seen.touched;

// ---- A page closed as it opened.
await start();
const region = await page.run(`(() => { const el = document.querySelector(".notices"); return el ? { role: el.getAttribute("role"), text: el.textContent.trim() } : null; })()`);
check("the place for notices is there before anything is said, for a screen reader", region?.role === "status" && region.text === "", JSON.stringify(region));
await write();
const left = await during(() => tab("Outline"));
check("leaving Write with nothing changed says nothing and saves nothing", quietly(left), JSON.stringify(left));
const about = await during(async () => {
  await tab("Write");
  await inWrite();
  await page.mouse(".paper .ProseMirror p", "");
  for (const [key, code] of [["ArrowDown", 40], ["End", 35], ["ArrowUp", 38], ["Home", 36]]) await page.key(key, key, code);
  await page.key("a", "KeyA", 65, 2);
  await home();
});
check("nor does looking about, everything selected, then Home", quietly(about), JSON.stringify(about));
await write();
const typed = await during(async () => {
  await toEnd();
  await page.type(" Čaša na mizi.");
  await tab("Outline");
});
check("words typed just before leaving are saved, once", (await stored("Čaša na mizi.")) && typed.writes.filter((call) => call.includes("INTO projects")).length === 1, JSON.stringify(typed));
await tab("Write");
await inWrite();
await sleep(1000);
await toEnd();
await page.type(" Prva.");
await page.key("s", "KeyS", 83, 2);
await page.type(" Žaba druga.");
await tab("Outline");
check("words typed as a save runs, and left at once, are saved too", await until(`(${DB}.exec("SELECT plain_text FROM chapters")[0]?.values ?? []).flat().join().includes("Prva. Žaba druga.")`, 40));
await until(`${BAR} === "Saved"`);
await sleep(400);
const seen = await during(async () => { await tab("Write"); await inWrite(); await sleep(600); await tab("Notes"); });
check("and once saved, they aren't saved again as she comes and goes", quietly(seen), JSON.stringify(seen));
await tab("Write");
await inWrite();
await sleep(600);
await toEnd();
await page.type(" Luna.");
await until(`${BAR} !== "Saved"`, 20);
await until(`${BAR} === "Saved"`);
await sleep(400);
const open = await during(() => tab("Outline"));
check("nor is a page that was saved while it was open, as she leaves it", quietly(open), JSON.stringify(open));
await tab("Write");
await inWrite();
await page.click(".sidebar .add");
await sleep(3000);
const turned = await during(() => page.run(`[...document.querySelectorAll(".sidebar li button .name")][0]?.closest("button").click(), true`));
check("turning to another chapter says nothing and saves nothing", quietly(turned), JSON.stringify(turned));

// ---- An idea kept from Home says so there; its ✕ closes it, and takes the keyboard from nowhere.
await home();
await quickIdea("Čarovnica pri mlinu");
check("an idea kept from Home is said on Home", await says("Saved among the ideas of"), JSON.stringify(await notices()));
await clear("under its header, over nothing on it", { "the header": HEADER, "the first lines": ".home .date, .home .head h2, .home .head button" });
await page.mouse(".notice .close");
check("its ✕ closes it", await until(`!document.querySelector(".notice")`, 10));
await write();
await toEnd();
await quickIdea("Žena v rdečem");
await says("Saved among the ideas of");
await toEnd();
await page.mouse(".notice .close");
await until(`!document.querySelector(".notice")`, 10);
const has = (selector) => page.run(`!!document.activeElement?.closest(${JSON.stringify(selector)})`);
check("on the page, ✕ leaves the keyboard where it was", await has(".paper .ProseMirror"), await page.run(`document.activeElement?.className ?? ""`));

// One said while she is in another window is there when she is back, for its whole time. A press on it takes the
// keyboard from nothing: not the page, nor a window, which Escape still closes.
await page.run(`(window.__PV_HARNESS__.emit("tauri://blur"), true)`);
await quickIdea("Most čez Savo");
await says("Saved among the ideas of");
await sleep(9000);
check("one said while she is away is still there when she is back", (await notices()).length === 1, JSON.stringify(await notices()));
await page.run(`(window.__PV_HARNESS__.emit("tauri://focus"), true)`);
await toEnd();
await page.mouse(".notice span");
check("a press on its words leaves the keyboard on the page", await has(".paper .ProseMirror"), await page.run(`document.activeElement?.className ?? ""`));
await page.key("N", "KeyN", 78, 2 | 8);
await until(`!!document.activeElement?.matches(".window textarea")`);
await page.mouse(".notice span");
check("and over a window, in the window", await has(".window textarea"), await page.run(`document.activeElement?.className ?? ""`));
await page.key("Escape", "Escape", 27);
check("which Escape still closes", await until(`!document.querySelector(".window")`, 10));
check("it goes by itself", await until(`!document.querySelector(".notice")`, 80));

// ---- Something she asked for that didn't happen: said so, and the window bar goes on saying Saved.
const rowSel = (kind, name) => `[...document.querySelectorAll(".library button.tree-row.${kind}")].find((el) => el.querySelector(".name")?.textContent.trim() === ${JSON.stringify(name)})`;
const DRIVE = "C:\\Users\\Eva\\Google Drive\\Pensieve";
await start({ sidebarView: "library", backupFolder: DRIVE, lastBackupAt: new Date().toISOString() });
await page.run(`(() => {
  const now = new Date().toISOString();
  ${DB}.run("INSERT INTO projects (id, title, language, kind, word_goal, position, folder, deleted_at, created_at, updated_at) VALUES ('druga', 'Druga zgodba', 'sl', 'novel', 0, 9, '', '', ?, ?)", [now, now]);
  ${DB}.run("INSERT INTO chapters (id, project_id, title, position, content_json, plain_text, updated_at) VALUES ('druga-c', 'druga', 'Prvo', 0, ?, 'Šepet.', ?)", [JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Šepet." }] }] }), now]);
  return true;
})()`);
await page.open(`http://127.0.0.1:${port}/`, 800);
await until(`!!document.querySelector(".home .continue")`);
await write();
// Every notice said from here on, in turn.
await page.run(`(() => {
  const said = (window.__SAID__ = []);
  new MutationObserver((changes) => {
    for (const change of changes) for (const node of change.addedNodes) if (node.matches?.(".notice")) said.push(node.textContent.trim());
  }).observe(document.querySelector(".notices"), { childList: true });
  return true;
})()`);
await page.run(`(window.__PV_HARNESS__.failQuery = "SET deleted_at", true)`);
await page.run(`(() => { const el = ${rowSel("writing", "Druga zgodba")}; const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 10 })); return true; })()`);
await choose("Delete");
await until(`!!document.querySelector(".tree-menu .question")`);
await choose("Delete");
check("what didn't work says so, and why", await says("That didn't work. Pensieve can't reach this project's file."), JSON.stringify(await notices()));
check("and the window bar still says Saved, as her text is", (await page.run(BAR)) === "Saved", await page.run(BAR));
await page.run(`(window.__PV_HARNESS__.failQuery = "", true)`);

// ---- A backup that fails as she leaves a project: said whole, once, and never as "Not saved".
const GONE = "Backup failed. Choose a folder that exists. To have it synced, choose one in Google Drive, OneDrive or Dropbox.";
await page.run(`(window.__PV_HARNESS__.folderGone = true)`);
await page.click(".sidebar-head .add");
await choose("New project");
await until(`!!document.activeElement?.matches(".window .field input")`);
await page.type("Nova zgodba");
await page.key("Enter", "Enter", 13);
await until(`(document.querySelector(".titlebar .project")?.textContent ?? "").trim() === "Nova zgodba"`);
check("a backup that failed as she left is said whole", await says(GONE), JSON.stringify(await notices()));
await sleep(600);
check("and the window bar says Saved", (await page.run(BAR)) === "Saved", await page.run(BAR));
// The other project's failure is news as well: what she wrote there is in no backup. Then neither again.
for (const name of ["My first project", "Nova zgodba", "My first project"]) {
  await clickFound(page, rowSel("project", name));
  await until(`(document.querySelector(".titlebar .project")?.textContent ?? "").trim() === ${JSON.stringify(name)}`);
  await sleep(800);
}
const told = await page.run(`window.__SAID__.filter((text) => text.startsWith("Backup failed")).length`);
check("one that goes on failing is said once for each project", told === 2, String(told));
await home();
check("while Home goes on saying so", await until(`(document.querySelector(".home-header .backup.failed")?.textContent ?? "").trim() !== ""`, 20), await page.run(`document.querySelector(".home-header .backup")?.textContent.trim() ?? ""`));

done();
