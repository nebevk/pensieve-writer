// Where what Pensieve tells her stands (IMP-102, ST-12): at the top of the window in every view, at both of the sizes
// Eva's window has, in Slovenian, whose sentences are longer. No slip covers the save words, why saving fails, her page,
// find, or the field of a window; a project that isn't where it was stays said on Home until she opens one.
// Usage: node notices-place-check.mjs [port]
import { sleep } from "./cdp.mjs";
import { BAR, HEADER, dbOf, openPensieve } from "./notices-page.mjs";

const port = Number(process.argv[2] ?? 4176);
const { page, check, until, start, write, home, tab, toEnd, notices, says, clear, quickIdea, choose, done } = await openPensieve(port);
const DB = dbOf("Moj prvi projekt");

const MISSING = "D:\\Rokopisi\\Izgubljeni rokopis";
await start({ uiLanguage: "sl", sidebarView: "library", columnRem: 52, projectPath: MISSING + "\\pensieve.db", knownProjects: [{ path: MISSING + "\\pensieve.db", title: "Izgubljeni rokopis" }] });
check("a project that isn't where it was is said on Home at the start", await says("Tega projekta ni več tam, kjer je bil: " + MISSING), JSON.stringify(await notices()));
await page.key("F", "KeyF", 70, 2 | 8);
await until(`!!document.querySelector(".window input")`);
await clear("over a window opened there, it stands above what is in it", { "the search's field": ".window label.field", "the window's own ✕": ".window > header button" });
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
// Pressed there, that project is said to be missing again, and it stays said.
check("that project's card is on Home", await page.run(`(() => { const el = [...document.querySelectorAll(".home button")].find((item) => item.textContent.includes("Izgubljeni rokopis")); el?.click(); return !!el; })()`));
await sleep(600);
const began = Date.now();
await write();
check("in Write it isn't in the way of the tabs", (await notices()).length === 0, JSON.stringify(await notices()));

const LINES = ".paper .ProseMirror > *";
// A file it doesn't take, dropped on the page: a sentence of two lines at 125 %.
await page.run(`(() => { const data = new DataTransfer(); data.items.add(new File(["x"], "načrt.pdf")); document.querySelector(".paper").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data })); return true; })()`);
await says("Pensieve prinese Wordove dokumente");
await clear("a long notice in Write leaves the save words free, and the way to Home", { "the save words": ".titlebar .save", SL: ".titlebar .lang", Home: ".titlebar .mark", "the window's buttons": ".titlebar .controls" });
await page.mouse(".notice .close");
await until(`!document.querySelector(".notice")`, 10);
await quickIdea("Čaj ob oknu");
await says("Shranjeno med ideje");
await clear("a notice in Write lies on none of her lines, the save words or the bar under the page", { "a line": LINES, "the save words": ".titlebar .save", "the bar under the page": ".statusbar", "the window's buttons": ".titlebar .controls" });
await page.click(".gear");
await until(`!!document.querySelector(".window nav")`);
await sleep(300);
const onTop = await page.run(`(() => { const slip = document.querySelector(".notice"); if (!slip) return "no notice"; const r = slip.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(".notice") === slip ? "" : "under the window"; })()`);
check("it shows over Settings too", onTop === "", onTop);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);

// Zen, its text made wider than it starts, with find open to replace.
await page.clickText(".statusbar button", "Zen");
await until(`!!document.querySelector(".zen-tools")`);
await quickIdea("Žerjav nad reko");
await says("Shranjeno med ideje");
await page.key("h", "KeyH", 72, 2);
await until(`!!document.querySelector(".find-panel")`);
await clear("in Zen it lies beside her text, and not on find", { "a line": LINES, find: ".find-panel" });
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".find-panel")`, 20);
if (await page.run(`!!document.querySelector(".zen-tools")`)) await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".zen-tools")`);

// Saving fails, and with it what she asks for: both are said, and neither hides the other.
await until(`${BAR} === "Shranjeno"`);
await page.run(`(window.__PV_HARNESS__.failSaves = true)`);
await toEnd();
await page.type(" Reka narašča.");
await until(`${BAR}.includes("Shranjevanje ni uspelo")`);
const WHY = "To ni uspelo. Pensieve ne doseže datoteke tega projekta.";
await page.key("N", "KeyN", 78, 2 | 8);
await until(`!!document.querySelector(".window textarea")`);
await page.type("Šum");
await page.key("Enter", "Enter", 13);
await says(WHY);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
await clear("while saving fails, the window bar can still be read beside a notice", { "why it isn't saved": ".titlebar .save .error", "the save words": ".titlebar .save" });
await tab("Oris");
await sleep(400);
await page.key("N", "KeyN", 78, 2 | 8);
await until(`!!document.querySelector(".window textarea")`);
await page.key("Enter", "Enter", 13);
await sleep(300);
await page.key("Escape", "Escape", 27);
await until(`!document.querySelector(".window")`);
await says(WHY);
await clear("in Outline too", { "why it isn't saved": ".titlebar .save .error", "the save words": ".titlebar .save" });
await home();
// One that goes by itself would be gone by now (notices.svelte.ts).
const readIn = 4000 + 70 * ("Tega projekta ni več tam, kjer je bil: " + MISSING).length;
while (Date.now() - began < readIn + 500) await sleep(200);
check("back on Home, the project that was missing is still said", await says("Tega projekta ni več tam", 10), JSON.stringify(await notices()));
await clear("on Home too", { "why it isn't saved": ".home-header .error", "the header": HEADER });
const unread = await page.run(`[...document.querySelectorAll(".home .error")].map((el) => el.textContent.trim())`);
check("the notes that can't be read there say why in her language", unread.length > 0 && unread.every((text) => text.startsWith("Pensieve ne doseže datoteke tega projekta.")), JSON.stringify(unread));
await page.run(`(window.__PV_HARNESS__.failSaves = false, true)`);
check("and the words go in once the file is back", await until(`(${DB}.exec("SELECT plain_text FROM chapters")[0]?.values ?? []).flat().join().includes("Reka narašča.")`, 80));

// Printing the Book leaves them out; and opening a project ends what waited for it.
await page.send("Emulation.setEmulatedMedia", { media: "print" });
check("a notice isn't printed", (await page.run(`getComputedStyle(document.querySelector(".notices")).display`)) === "none");
await page.send("Emulation.setEmulatedMedia", { media: "" });
await write();
await page.click(".sidebar-head .add");
await choose("Nov projekt");
await until(`!!document.activeElement?.matches(".window .field input")`);
await page.type("Zgodbe ob reki");
await page.key("Enter", "Enter", 13);
await until(`(document.querySelector(".titlebar .project")?.textContent ?? "").trim() === "Zgodbe ob reki"`);
await sleep(500);
await home();
check("once she opens a project, the missing one is said no more", !(await notices()).some((text) => text.startsWith("Tega projekta ni")), JSON.stringify(await notices()));

done();
