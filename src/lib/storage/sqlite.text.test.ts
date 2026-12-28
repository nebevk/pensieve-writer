/*
 * Where her text is kept (ARCH-14): sqlite.ts against a real SQLite, sql.js, standing in for the SQL plugin
 * (sqlStandIn.ts). Each test makes a project file of its own.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Chapter, Writing } from "$lib/model";
import { translate } from "$lib/i18n";
import type { BackupContent } from "./backupFile";
import type { Note } from "./organize";
import { writingText } from "./restore";
import { writeNoteWith } from "./noteRows";
import { standIn } from "./sqlStandIn";
import {
  addWriting,
  copyOpenProject,
  forgetPersonalWord,
  joinWordsAndPlaces,
  keepSnapshot,
  listPersonalWords,
  loadWriting,
  moveProjectFile,
  openProject,
  openShelf,
  readIdeaPlaces,
  readProjectText,
  readSnapshotChapters,
  readWholeProject,
  readWritingTexts,
  rememberPersonalWord,
  restoreFromBackup,
  saveIdeaPlaces,
  sqliteStorage,
  switchProjectFile,
  withDb,
  withProjectDb,
} from "./sqlite";

vi.mock("@tauri-apps/plugin-sql", async () => ({ default: (await import("./sqlStandIn")).standIn.plugin }));
vi.mock("@tauri-apps/api/core", async () => {
  const { standIn } = await import("./sqlStandIn");
  return { invoke: (command: string, args: Record<string, unknown> = {}) => standIn.invoke(command, args) };
});

const stored = new Map<string, string>();
vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});

afterEach(() => {
  standIn.failAt(null);
  vi.useRealTimers();
});

const LIBRARY = "C:\\Users\\Eva\\Documents\\Pensieve";
const PICTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let made = 0;

/** A new project, opened as Pensieve opens one: its file is made, with its first writing. */
async function openNew(title: string) {
  made += 1;
  const path = `${LIBRARY}\\${title} ${made}\\pensieve.db`;
  await switchProjectFile(path);
  return { path, ...(await openShelf("", { title, writingTitle: title, welcome: false })) };
}

function chapter(writing: Writing, id: string, title: string, text: string, position: number, picture = false): Chapter {
  const paragraph = { type: "paragraph", content: [{ type: "text", text }] };
  return {
    id,
    writingId: writing.id,
    title,
    position,
    contentJson: { type: "doc", content: picture ? [paragraph, { type: "image", attrs: { src: PICTURE } }] : [paragraph] },
    plainText: text,
    synopsis: "",
    status: "draft",
    language: "",
    wordGoal: 0,
    part: "",
    updatedAt: new Date().toISOString(),
  };
}

const withChapters = (writing: Writing, chapters: Chapter[]): Writing => ({ ...writing, chapters });
/** One page holding `text`, in the writing's first chapter. */
const withText = (writing: Writing, text: string): Writing =>
  withChapters(writing, [chapter(writing, writing.chapters[0].id, writing.chapters[0].title, text, 0)]);

/** What the file itself holds, chapter by chapter, read past sqlite.ts. */
const textIn = (path: string, writingId?: string) =>
  standIn
    .rows(path, `SELECT plain_text FROM chapters ${writingId ? `WHERE project_id = '${writingId}'` : ""} ORDER BY position`)
    .map(([text]) => text);

function note(id: string, text: string, updatedAt: string): Note {
  return {
    id,
    projectId: openProject(),
    title: id,
    contentJson: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
    plainText: text,
    category: "characters",
    tags: "",
    aliases: "",
    fields: [],
    todoState: null,
    chapterIds: [],
    createdAt: updatedAt,
    updatedAt,
  };
}

const kinds = async (writingId: string) => {
  const counts: Record<string, number> = {};
  for (const snapshot of await sqliteStorage.listSnapshots(writingId)) counts[snapshot.kind] = (counts[snapshot.kind] ?? 0) + 1;
  return counts;
};

describe("her text, saved and read back", () => {
  it("comes back as she wrote it, č, š and ž included, and each picture is kept once", async () => {
    const { path, writing } = await openNew("Zgodbe ob reki");
    const saved = withChapters(writing, [
      chapter(writing, "pog-1", "Čez reko", "Čez šumeče žito je priletel čmrlj.", 0, true),
      chapter(writing, "pog-2", "Žabe in štorklje", "Še enkrat ista slika, ista žaba.", 1, true),
    ]);
    await sqliteStorage.save(saved);

    // The file holds the picture once, by its id, and the words as they are.
    expect(standIn.rows(path, "SELECT COUNT(*) FROM pictures")).toEqual([[1]]);
    expect(standIn.rows(path, "SELECT content_json FROM chapters").every(([json]) => !String(json).includes("data:image"))).toBe(true);
    expect(textIn(path)).toEqual(["Čez šumeče žito je priletel čmrlj.", "Še enkrat ista slika, ista žaba."]);

    // Opened again, from the file: every word and the picture.
    await switchProjectFile(`${LIBRARY}\\Drugje\\pensieve.db`);
    await switchProjectFile(path);
    const read = await loadWriting(writing.id);
    expect(read.chapters.map((item) => [item.id, item.title, item.plainText])).toEqual([
      ["pog-1", "Čez reko", "Čez šumeče žito je priletel čmrlj."],
      ["pog-2", "Žabe in štorklje", "Še enkrat ista slika, ista žaba."],
    ]);
    expect(read.chapters.map((item) => item.contentJson)).toEqual(saved.chapters.map((item) => item.contentJson));
  });

  it("a save never touches another writing's chapters", async () => {
    const { path, writing: first } = await openNew("Dve besedili");
    const second = await addWriting({ title: "Pisma", folder: "", split: true, language: "sl" });
    await sqliteStorage.save(withChapters(first, [chapter(first, "a-1", "Ena", "Prvo besedilo.", 0), chapter(first, "a-2", "Dve", "Še malo prvega.", 1)]));
    await sqliteStorage.save(withText(second, "Drago pismo, čakam odgovor."));

    // A page that still held the other writing's chapter (a switch half done): nothing is saved.
    const stale = withChapters(first, [chapter(first, second.chapters[0].id, "Tuje", "Prepisano.", 0)]);
    await expect(sqliteStorage.save(stale)).rejects.toThrow(translate("en", "errChapterInOtherWriting"));
    expect(textIn(path, second.id)).toEqual(["Drago pismo, čakam odgovor."]);
    expect(textIn(path, first.id)).toEqual(["Prvo besedilo.", "Še malo prvega."]);

    // A chapter taken out goes from its own writing only.
    await sqliteStorage.save(withChapters(first, [chapter(first, "a-1", "Ena", "Prvo besedilo.", 0)]));
    expect(textIn(path, first.id)).toEqual(["Prvo besedilo."]);
    expect(textIn(path, second.id)).toEqual(["Drago pismo, čakam odgovor."]);
  });

  it("a save writes every chapter of the writing in one statement, all of them or none (ARCH-4)", async () => {
    const { writing } = await openNew("V enem kosu");
    standIn.executed.length = 0;
    await sqliteStorage.save(
      withChapters(writing, [chapter(writing, "a", "Ena", "Prva.", 0), chapter(writing, "b", "Dve", "Druga.", 1), chapter(writing, "c", "Tri", "Tretja.", 2)]),
    );
    expect(standIn.executed.filter((statement) => statement.startsWith("INSERT INTO chapters"))).toHaveLength(1);
  });

  it("a writing of more chapters than one statement takes is saved whole, in several", async () => {
    const { path, writing } = await openNew("Dolga knjiga");
    const many = Array.from({ length: 401 }, (_, index) => chapter(writing, `p${index}`, `Poglavje ${index}`, `Besedilo št. ${index}.`, index));
    standIn.executed.length = 0;
    await sqliteStorage.save(withChapters(writing, many));
    expect(standIn.executed.filter((statement) => statement.startsWith("INSERT INTO chapters"))).toHaveLength(2);
    const text = textIn(path);
    expect(text).toHaveLength(401);
    expect(text[0]).toBe("Besedilo št. 0.");
    expect(text[400]).toBe("Besedilo št. 400.");
  });

  it("a save cut short as she splits a chapter leaves the chapters as they were last saved, never half", async () => {
    const { path, writing } = await openNew("Deljeno poglavje");
    await sqliteStorage.save(withChapters(writing, [chapter(writing, "cel", "Celo", "Prvi del. Drugi del o šoli.", 0)]));

    // A heading typed in the middle: the new chapter takes the second half. The disk fills as the chapters are written.
    const split = withChapters(writing, [chapter(writing, "cel", "Celo", "Prvi del.", 0), chapter(writing, "nov", "Novo", "Drugi del o šoli.", 1)]);
    standIn.failAt("INSERT INTO chapters");
    await expect(sqliteStorage.save(split)).rejects.toThrow("disk is full");
    expect(textIn(path)).toEqual(["Prvi del. Drugi del o šoli."]);

    // The next save puts it right.
    await sqliteStorage.save(split);
    expect(textIn(path)).toEqual(["Prvi del.", "Drugi del o šoli."]);
  });

  it("a save cut short as chapters are joined, before the ones joined go, leaves their text twice, never lost", async () => {
    const { path, writing } = await openNew("Združeno poglavje");
    await sqliteStorage.save(withChapters(writing, [chapter(writing, "prvo", "Prvo", "Začetek.", 0), chapter(writing, "drugo", "Drugo", "Konec.", 1)]));
    standIn.failAt("DELETE FROM chapters WHERE project_id");
    await expect(sqliteStorage.save(withChapters(writing, [chapter(writing, "prvo", "Prvo", "Začetek. Konec.", 0)]))).rejects.toThrow("disk is full");
    expect(textIn(path)).toEqual(["Začetek. Konec.", "Konec."]);
  });
});

describe("earlier versions", () => {
  it("are taken hourly and daily, and the oldest go past 48 hourly, 30 daily and 20 kept by hand a week old", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date(2026, 0, 5, 8, 0).getTime();
    const hour = 60 * 60 * 1000;
    vi.setSystemTime(start);
    const { writing } = await openNew("Dnevnik");
    expect(await kinds(writing.id)).toEqual({ hourly: 1, daily: 1 });

    // Saves within the hour take none.
    vi.setSystemTime(start + 20 * 60 * 1000);
    await sqliteStorage.save(withText(writing, "Še isto uro."));
    expect(await kinds(writing.id)).toEqual({ hourly: 1, daily: 1 });

    for (let hours = 1; hours <= 50; hours += 1) {
      vi.setSystemTime(start + hours * hour);
      await sqliteStorage.save(withText(writing, `Ura ${hours}: čšž.`));
    }
    const hourly = (await sqliteStorage.listSnapshots(writing.id)).filter((snapshot) => snapshot.kind === "hourly");
    expect(hourly).toHaveLength(48);
    // The newest are kept: the last holds what the last save wrote over.
    expect((await readSnapshotChapters(hourly[0].id))[0].plainText).toBe("Ura 49: čšž.");
    expect(hourly.at(-1)?.createdAt).toBe(new Date(start + 3 * hour).toISOString());

    for (let days = 3; days <= 40; days += 1) {
      vi.setSystemTime(start + days * 24 * hour);
      await sqliteStorage.save(withText(writing, `Dan ${days}.`));
    }
    const daily = (await sqliteStorage.listSnapshots(writing.id)).filter((snapshot) => snapshot.kind === "daily");
    expect(daily).toHaveLength(30);
    expect((await readSnapshotChapters(daily[0].id))[0].plainText).toBe("Dan 39.");

    for (let kept = 1; kept <= 22; kept += 1) {
      vi.setSystemTime(start + 41 * 24 * hour + kept * 1000);
      await keepSnapshot(withText(writing, `Shranjeno ${kept}.`));
    }
    // Within a week every one stays (ARCH-26): a busy hour never pushes out the one from before a chapter went.
    expect(await kinds(writing.id)).toEqual({ hourly: 48, daily: 30, manual: 22 });
    const oldest = (await sqliteStorage.listSnapshots(writing.id)).filter((item) => item.kind === "manual").at(-1);
    expect(oldest && (await readSnapshotChapters(oldest.id))[0].plainText).toBe("Shranjeno 1.");

    // A week on, the newest 20 stay.
    vi.setSystemTime(start + 49 * 24 * hour);
    await keepSnapshot(withText(writing, "Teden pozneje."));
    expect((await kinds(writing.id)).manual).toBe(20);
    const manual = (await sqliteStorage.listSnapshots(writing.id)).filter((item) => item.kind === "manual");
    expect((await readSnapshotChapters(manual[0].id))[0].plainText).toBe("Teden pozneje.");
    expect((await readSnapshotChapters(manual.at(-1)!.id))[0].plainText).toBe("Shranjeno 4.");
  });

  it("keep what a save writes over, not what it writes: an hour's work wiped by mistake is in one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date(2026, 11, 23, 18, 0).getTime();
    const minute = 60 * 1000;
    vi.setSystemTime(start);
    const { path, writing } = await openNew("Prepisano");
    vi.setSystemTime(start + 55 * minute);
    await sqliteStorage.save(withText(writing, "Petinpetdeset minut dela: čšž."));
    // Closed. The next evening she opens it, selects everything by mistake and types a letter.
    vi.setSystemTime(start + 24 * 60 * minute);
    await switchProjectFile(path);
    await openShelf(writing.id, { title: "", writingTitle: "", welcome: false });
    await sqliteStorage.save(withText(writing, "x"));

    const texts = async () => {
      const all: Record<string, string[]> = {};
      for (const item of await sqliteStorage.listSnapshots(writing.id)) (all[item.kind] ??= []).push((await readSnapshotChapters(item.id))[0].plainText);
      return all;
    };
    expect((await texts()).hourly[0]).toBe("Petinpetdeset minut dela: čšž.");
    expect((await texts()).daily[0]).toBe("Petinpetdeset minut dela: čšž.");
    expect(textIn(path)).toEqual(["x"]);

    // Writing on without a break is the same: the save an hour on keeps the text it writes over.
    vi.setSystemTime(start + 25 * 60 * minute - 5000);
    await sqliteStorage.save(withText(writing, "Še ena ura dela."));
    vi.setSystemTime(start + 25 * 60 * minute);
    await sqliteStorage.save(withText(writing, "y"));
    expect((await texts()).hourly[0]).toBe("Še ena ura dela.");
  });

  it("the first save after a project opens keeps the text it found, within the hour too, and only once", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date(2026, 11, 23, 18, 0).getTime();
    const minute = 60 * 1000;
    vi.setSystemTime(start);
    const { path, writing } = await openNew("Kmalu nazaj");
    vi.setSystemTime(start + 25 * minute);
    await sqliteStorage.save(withText(writing, "Kar je napisala pred zaprtjem."));
    expect(await kinds(writing.id)).toEqual({ hourly: 1, daily: 1 });
    // Closed and opened again: Ctrl+Z can't reach back past that.
    vi.setSystemTime(start + 40 * minute);
    await switchProjectFile(path);
    await openShelf(writing.id, { title: "", writingTitle: "", welcome: false });
    await sqliteStorage.save(withText(writing, "x"));
    const [newest] = await sqliteStorage.listSnapshots(writing.id);
    expect((await readSnapshotChapters(newest.id))[0].plainText).toBe("Kar je napisala pred zaprtjem.");
    await sqliteStorage.save(withText(writing, "xy"));
    expect(await kinds(writing.id)).toEqual({ hourly: 2, daily: 1 });

    // Opened again with nothing written since its newest version: no second copy of the same text.
    vi.setSystemTime(start + 41 * minute);
    await keepSnapshot(withText(writing, "xy"));
    vi.setSystemTime(start + 45 * minute);
    await switchProjectFile(path);
    await openShelf(writing.id, { title: "", writingTitle: "", welcome: false });
    await sqliteStorage.save(withText(writing, "xyz"));
    expect(await kinds(writing.id)).toEqual({ hourly: 2, daily: 1, manual: 1 });
  });

  it("a save that takes much new text away keeps it first, within the hour too (ARCH-32)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let at = new Date(2026, 11, 24, 18, 0).getTime();
    const later = (minutes: number) => vi.setSystemTime((at += minutes * 60 * 1000));
    vi.setSystemTime(at);
    const words = (name: string, count: number) => Array.from({ length: count }, (_, index) => `${name}${index}`).join(" ");
    const { path, writing } = await openNew("V eni uri");
    const save = async (text: string) => {
      later(0.1);
      await sqliteStorage.save(withText(writing, text));
    };
    const removed = async () => {
      const list = (await sqliteStorage.listSnapshots(writing.id)).filter((item) => item.kind === "removed");
      return Promise.all(list.map(async (item) => (await readSnapshotChapters(item.id))[0].plainText));
    };

    // Half an hour of ordinary writing and mending, and taking a sentence or two out: none.
    const first = `${words("čaj", 120)}\n${words("žar", 80)}`;
    await save(words("čaj", 60));
    await save(first);
    await save(first.replace("čaj50", "skodelica"));
    await save(first);
    expect(await removed()).toEqual([]);

    // Everything selected by mistake, and a letter typed: what was there is kept, once.
    await save("x");
    expect(await removed()).toEqual([first]);
    expect(textIn(path)).toEqual(["x"]);
    await save("xy");
    expect(await removed()).toHaveLength(1);

    // Put back and wiped again: a version has it already.
    await save(first);
    await save("");
    expect(await removed()).toHaveLength(1);

    // New text deleted bit by bit, a line at a time: one version, with all but the first lines that went.
    const lines = Array.from({ length: 30 }, (_, index) => words(`vrstica${index}-`, 12));
    await save(lines.join("\n"));
    for (let left = 29; left >= 0; left -= 1) await save(lines.slice(0, left).join("\n"));
    const kept = await removed();
    expect(kept).toHaveLength(2);
    expect(kept[0].split("\n").length).toBeGreaterThanOrEqual(26);

    // Cut in one place and pasted in another: nothing went.
    const moved = [words("sejem", 30), words("sova", 30), words("suša", 30), words("sneg", 30)];
    await save(moved.join("\n"));
    await save([moved[3], moved[0], moved[1], moved[2]].join("\n"));
    await save(moved.slice(1).join("\n"));
    await save(moved.join("\n"));
    await save([moved[0], moved[2], moved[3]].join("\n"));
    await save(moved.join("\n"));
    await save(`${moved.join("\n")} konec`);
    expect(await removed()).toHaveLength(2);
  });

  it("one that can't be kept never holds back her words, and is taken at the next save", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date(2026, 11, 23, 18, 0).getTime();
    vi.setSystemTime(start);
    const { path, writing } = await openNew("Poln disk");
    vi.setSystemTime(start + 2 * 60 * 60 * 1000);
    standIn.failAt("INSERT INTO snapshots");
    await expect(sqliteStorage.save(withText(writing, "Zadnje besede: čšž."))).rejects.toThrow("full");
    expect(textIn(path)).toEqual(["Zadnje besede: čšž."]);
    vi.setSystemTime(start + 2 * 60 * 60 * 1000 + 2000);
    await sqliteStorage.save(withText(writing, "Zadnje besede: čšž."));
    expect((await kinds(writing.id)).hourly).toBe(2);
  });

  it("with the clock set back, are still taken, the newest stays, and it is listed first (ARCH-27)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = new Date(2026, 10, 1, 8, 0).getTime();
    const hour = 60 * 60 * 1000;
    vi.setSystemTime(start);
    const { writing } = await openNew("Ura nazaj");
    for (let days = 1; days <= 31; days += 1) {
      vi.setSystemTime(start + days * 24 * hour);
      await sqliteStorage.save(withText(writing, `Dan ${days}.`));
    }
    for (let hours = 1; hours <= 20; hours += 1) {
      vi.setSystemTime(start + 31 * 24 * hour + hours * hour);
      await sqliteStorage.save(withText(writing, `Ura ${hours}.`));
    }
    expect(await kinds(writing.id)).toEqual({ hourly: 48, daily: 30 });

    // A flat battery: the laptop starts on 1 January 2015.
    const back = new Date(2015, 0, 1, 9, 0).getTime();
    vi.setSystemTime(back);
    await sqliteStorage.save(withText(writing, "Po menjavi ure: čšž."));
    // Within that hour and day, no more are taken.
    vi.setSystemTime(back + 20 * 60 * 1000);
    await sqliteStorage.save(withText(writing, "Še ista ura."));
    expect(await kinds(writing.id)).toEqual({ hourly: 48, daily: 30 });

    const list = await sqliteStorage.listSnapshots(writing.id);
    const first = list.filter((item) => item.kind === "hourly")[0];
    expect(first.createdAt).toBe(new Date(back).toISOString());
    expect((await readSnapshotChapters(first.id))[0].plainText).toBe("Ura 20.");
    expect(list.filter((item) => item.kind === "daily")[0].createdAt).toBe(new Date(back).toISOString());
    expect(list[0].createdAt).toBe(new Date(back).toISOString());
  });

  it("restoring one keeps the text as it is first, and brings back notes the project no longer has", async () => {
    const { path, writing } = await openNew("Vrnitev");
    await withProjectDb(openProject(), (db) => writeNoteWith(db, note("Špela", "Glavna junakinja.", "2026-10-01T10:00:00.000Z")));
    await keepSnapshot(withText(writing, "Prva različica: čšž."));
    const [kept] = await sqliteStorage.listSnapshots(writing.id).then((list) => list.filter((item) => item.kind === "manual"));

    await withDb((db) => db.execute("DELETE FROM notes"));
    await sqliteStorage.save(withText(writing, "Druga različica."));
    const restored = await sqliteStorage.restore(kept.id);

    expect(restored.chapters.map((item) => item.plainText)).toEqual(["Prva različica: čšž."]);
    expect(textIn(path)).toEqual(["Prva različica: čšž."]);
    const before = (await sqliteStorage.listSnapshots(writing.id)).find((item) => item.kind === "before-restore");
    expect(before && (await readSnapshotChapters(before.id))[0].plainText).toBe("Druga različica.");
    expect(standIn.rows(path, "SELECT plain_text FROM notes")).toEqual([["Glavna junakinja."]]);
  });

  it("a backup puts its writings back after keeping them as they were, and a rescue copy's newer notes win", async () => {
    const { path, shelf, writing } = await openNew("Iz varnostne kopije");
    await sqliteStorage.save(withText(writing, "Kar je zdaj."));
    await withProjectDb(openProject(), (db) => writeNoteWith(db, note("Miha", "Stari opis.", "2026-10-16T10:00:00.000Z")));
    const page = { ...withText(writing, "Kar je bilo v kopiji."), folder: "", position: 0 };
    // A writing the project no longer has, whose chapter id the open writing's chapter has taken since.
    const lost = { ...withText({ ...writing, id: "izgubljeno" }, "Besedilo, ki ga projekt nima več."), title: "Izgubljeno", folder: "Osnutki", position: 1 };
    const backup = (rescue: boolean, writings: BackupContent["writings"]): BackupContent => ({
      format: 2,
      savedAt: "2026-10-16T12:00:00.000Z",
      projectId: shelf.projectId,
      title: shelf.title,
      folders: rescue ? [] : ["Osnutki"],
      writings,
      notes: [note("Miha", "Novejši opis.", "2026-10-16T11:00:00.000Z")],
      tasks: [],
      personalWords: [],
      ideaPlaces: [],
      rescue,
    });

    expect(await restoreFromBackup(backup(false, [page, lost]))).toBe(writing.id);
    expect(textIn(path, writing.id)).toEqual(["Kar je bilo v kopiji."]);
    const before = (await sqliteStorage.listSnapshots(writing.id)).find((item) => item.kind === "before-restore");
    expect(before && (await readSnapshotChapters(before.id))[0].plainText).toBe("Kar je zdaj.");
    // The writing the project no longer had comes back as one of its own, its chapter under a new id.
    expect(textIn(path, "izgubljeno")).toEqual(["Besedilo, ki ga projekt nima več."]);
    expect(standIn.rows(path, "SELECT folders_json FROM shelf")).toEqual([['["Osnutki"]']]);
    // A backup's notes never write over hers…
    expect(standIn.rows(path, "SELECT plain_text FROM notes")).toEqual([["Stari opis."]]);
    // …but a rescue copy's (the open writing, with the notes and to-dos waiting) are the words that couldn't be saved.
    await restoreFromBackup(backup(true, [page]));
    expect(standIn.rows(path, "SELECT plain_text FROM notes")).toEqual([["Novejši opis."]]);
  });
});

describe("a backup's words and places (ARCH-31)", () => {
  const words = async () => (await listPersonalWords()).map((item) => `${item.language} ${item.word}`);
  const places = async () => Object.fromEntries([...(await readIdeaPlaces())].map(([id, { x, y }]) => [id, [x, y]]));
  const writeIdea = (id: string) => withProjectDb(openProject(), (db) => writeNoteWith(db, note(id, "Čaša, šal in žaba.", "2026-12-20T10:00:00.000Z")));
  /** The open project as a backup of it holds it. */
  async function backupNow(): Promise<BackupContent> {
    const { shelf, ...rest } = await readWholeProject();
    return { format: 2, savedAt: "2026-12-20T12:00:00.000Z", projectId: shelf.projectId, title: shelf.title, folders: shelf.folders, ...rest, rescue: false };
  }
  /** As the page brings one back: her text, then the words and places. */
  const bringBack = async (backup: BackupContent) => {
    await restoreFromBackup(backup);
    await joinWordsAndPlaces(backup);
  };
  /** A project with two words and three ideas placed, backed up. */
  async function backedUp() {
    const project = await openNew("Roman");
    await rememberPersonalWord("sl", "Žerjavček");
    await rememberPersonalWord("en", "Pensieve");
    const [hisa, mlin, reka] = ["hisa", "mlin", "reka"].map((name) => `${name}-${made}`);
    for (const id of [hisa, mlin, reka]) await writeIdea(id);
    await saveIdeaPlaces([[hisa, { x: 40, y: 60 }], [mlin, { x: 300, y: 60 }], [reka, { x: 300, y: 400 }]]);
    return { ...project, hisa, mlin, reka, backup: await backupNow() };
  }

  it("are read with the project; a file whose map was never touched has no places, and gets no table for them", async () => {
    const { path } = await openNew("Brez zemljevida");
    expect(await backupNow()).toMatchObject({ personalWords: [], ideaPlaces: [] });
    expect(standIn.rows(path, "SELECT name FROM sqlite_master WHERE name = 'idea_places'")).toEqual([]);
    const { backup, hisa, mlin, reka } = await backedUp();
    expect(backup.personalWords).toEqual([{ language: "en", word: "Pensieve" }, { language: "sl", word: "Žerjavček" }]);
    expect(backup.ideaPlaces).toEqual([{ noteId: hisa, x: 40, y: 60 }, { noteId: mlin, x: 300, y: 60 }, { noteId: reka, x: 300, y: 400 }]);
  });

  it("so nothing a project's file holds is left out unnoticed: only the earlier versions, on purpose", async () => {
    const { path } = await backedUp();
    // A table this doesn't know: read it in readWholeProject and bring it back, or name it here with why a backup goes without.
    const known = ["projects", "chapters", "notes", "note_chapters", "tasks", "shelf", "pictures", "personal_words", "idea_places", "snapshots", "schema_version"];
    const tables = standIn.rows(path, "SELECT name FROM sqlite_master WHERE type = 'table'").flat();
    expect(tables.filter((name) => !known.includes(String(name)))).toEqual([]);
  });

  it("come with it into a new project, as on another computer, also with only some of its writings", async () => {
    const { backup, hisa, mlin, reka } = await backedUp();
    await openNew("Nov računalnik");
    await bringBack({ ...backup, writings: [] });
    expect(await words()).toEqual(["en Pensieve", "sl Žerjavček"]);
    expect(await places()).toEqual({ [hisa]: [40, 60], [mlin]: [300, 60], [reka]: [300, 400] });
    // Once more changes nothing.
    await bringBack(backup);
    expect([await words(), await places()]).toEqual([["en Pensieve", "sl Žerjavček"], { [hisa]: [40, 60], [mlin]: [300, 60], [reka]: [300, 400] }]);
  });

  it("join the project's own: a word added since stays, an idea moved since stays there, one deleted since lies where she had it last", async () => {
    const { path, backup, hisa, mlin, reka } = await backedUp();
    await forgetPersonalWord("en", "Pensieve");
    await rememberPersonalWord("sl", "Čarovnica");
    await saveIdeaPlaces([[hisa, { x: 700, y: 20 }], [mlin, { x: 90, y: 210 }]]);
    await withDb((db) => db.execute("DELETE FROM notes WHERE id = $1", [mlin]).then(() => undefined));
    await withDb((db) => db.execute("DELETE FROM idea_places WHERE note_id = $1", [reka]).then(() => undefined));
    await bringBack(backup);
    expect(await words()).toEqual(["en Pensieve", "sl Čarovnica", "sl Žerjavček"]);
    expect(await places()).toEqual({ [hisa]: [700, 20], [mlin]: [90, 210], [reka]: [300, 400] });
    expect(standIn.rows(path, "SELECT COUNT(*) FROM notes")).toEqual([[3]]);
  });

  it("of another project's, the ideas lie under hers, set out as they were", async () => {
    const { backup, hisa, mlin, reka } = await backedUp();
    await openNew("Drugi roman");
    await writeIdea("njena");
    await saveIdeaPlaces([["njena", { x: 40, y: 500 }]]);
    await bringBack(backup);
    expect(await places()).toEqual({ njena: [40, 500], [hisa]: [40, 688], [mlin]: [300, 688], [reka]: [300, 1028] });
  });

  it("that can't be written leave her text and notes back, and the other of the two", async () => {
    const { backup, writing, hisa, mlin, reka } = await backedUp();
    for (const table of ["personal_words", "idea_places"]) {
      const { path } = await openNew("Poln disk");
      await restoreFromBackup(backup);
      standIn.failAt(`INSERT INTO ${table}`);
      await expect(joinWordsAndPlaces(backup)).rejects.toThrow("database or disk is full");
      expect(textIn(path, writing.id)).toHaveLength(1);
      expect(standIn.rows(path, "SELECT COUNT(*) FROM notes")).toEqual([[3]]);
      expect(await words()).toEqual(table === "personal_words" ? [] : ["en Pensieve", "sl Žerjavček"]);
      expect(await places()).toEqual(table === "personal_words" ? { [hisa]: [40, 60], [mlin]: [300, 60], [reka]: [300, 400] } : {});
    }
  });
});

describe("a writing the open project doesn't have", () => {
  it("is never saved into it, nor kept among its earlier versions", async () => {
    const first = await openNew("Od tu");
    const second = await openNew("Drugam");
    const stray = withText(first.writing, "Besedilo iz prvega projekta.");
    await expect(sqliteStorage.save(stray)).rejects.toThrow(translate("en", "errWritingMissing"));
    await expect(keepSnapshot(stray)).rejects.toThrow(translate("en", "errWritingMissing"));
    expect(textIn(second.path, first.writing.id)).toEqual([]);
    expect(await kinds(first.writing.id)).toEqual({});
    await sqliteStorage.save(withText(second.writing, "Svoje shrani."));
    expect(textIn(second.path)).toEqual(["Svoje shrani."]);
  });
});

describe("reading another project (ARCH-29)", () => {
  it("while she opens that same project never closes it: her words still save", async () => {
    const b = await openNew("Iskani");
    await sqliteStorage.save(withText(b.writing, "Besedilo iskanega."));
    await openNew("Odprti");
    // "All projects" reads it as she opens it; both orders of asking.
    const reading = readProjectText(b.path);
    const opening = switchProjectFile(b.path);
    const again = readProjectText(b.path);
    expect((await reading).writings[0].chapters[0].text).toBe("Besedilo iskanega.");
    await opening;
    await openShelf(b.writing.id, { title: "", writingTitle: "", welcome: false });
    expect((await again).writings[0].chapters[0].text).toBe("Besedilo iskanega.");
    await sqliteStorage.save(withText(b.writing, "Zapisano po odprtju: čšž."));
    expect(textIn(b.path)).toEqual(["Zapisano po odprtju: čšž."]);
  });

  it("two readings of one project don't close it on each other", async () => {
    const b = await openNew("Dvakrat brani");
    await openNew("Odprti drugi");
    const [one, two] = await Promise.all([readProjectText(b.path), readProjectText(b.path)]);
    expect(one.writings).toHaveLength(1);
    expect(two.writings).toHaveLength(1);
  });

  it("a file closed under Pensieve opens again at the next save, without a restart", async () => {
    const { path, writing } = await openNew("Zaprta datoteka");
    const other = await standIn.plugin.load(`sqlite:${path}`);
    await other.close(`sqlite:${path}`);
    await expect(sqliteStorage.save(withText(writing, "Prvi poskus."))).rejects.toThrow("closed pool");
    await sqliteStorage.save(withText(writing, "Drugi poskus: čšž."));
    expect(textIn(path)).toEqual(["Drugi poskus: čšž."]);
  });
});

describe("the project's texts, for the restore guide", () => {
  it("are each writing's titles, parts and words as saved, told apart when only the words differ", async () => {
    const { writing } = await openNew("Primerjava");
    await sqliteStorage.save(withText(writing, "Ena dva tri."));
    const before = (await readWritingTexts()).get(writing.id);
    await sqliteStorage.save(withText(writing, "Tri dva ena."));
    const after = (await readWritingTexts()).get(writing.id);
    expect(before).toBeTruthy();
    expect(after).not.toBe(before);
    expect(after).toBe(writingText((await loadWriting(writing.id)).chapters));
  });
});

describe("switching and moving projects", () => {
  it("a save asked for before a switch lands in the project it was written in", async () => {
    const first = await openNew("Prvi");
    const projectId = openProject();
    const second = `${LIBRARY}\\Drugi\\pensieve.db`;
    const saving = sqliteStorage.save(withText(first.writing, "Zadnje besede v prvem: čšž."));
    const switching = switchProjectFile(second);
    await Promise.all([saving, switching]);
    expect(textIn(first.path)).toEqual(["Zadnje besede v prvem: čšž."]);
    expect(textIn(second)).toEqual([]);

    // A note still waiting from the project she left is refused, never written into this one.
    await openShelf("", { title: "Drugi", writingTitle: "Drugi", welcome: false });
    await expect(withProjectDb(projectId, (db) => writeNoteWith(db, note("Ana", "Iz prvega.", "2026-10-16T10:00:00.000Z")))).rejects.toThrow(
      translate("en", "errOtherProject"),
    );
    expect(standIn.rows(second, "SELECT COUNT(*) FROM notes")).toEqual([[0]]);
  });

  it("a switch that fails, her own file out of reach too, leaves her notes saving there once it is back", async () => {
    const second = await openNew("Druga hiša");
    const other = openProject();
    const { path, writing } = await openNew("Mlin");
    const projectId = openProject();
    const at = (time: string) => `2026-12-28T${time}:00.000Z`;
    await withProjectDb(projectId, (db) => writeNoteWith(db, note("Ana", "Hči mlinarja.", at("10:00"))));
    await keepSnapshot(writing);
    const [kept] = (await sqliteStorage.listSnapshots(writing.id)).filter((item) => item.kind === "manual");
    // The disk is away: the project she clicked won't open, nor hers again, which the page goes back to (session.svelte.ts).
    const away = vi.spyOn(standIn.plugin, "load").mockRejectedValue(new Error("unable to open database file"));
    await expect(switchProjectFile(second.path)).rejects.toThrow("unable to open");
    await expect(switchProjectFile(path)).rejects.toThrow("unable to open");
    away.mockRestore();

    // It is back: the next save opens her file, and her notes go into it again.
    await sqliteStorage.save(withText(writing, "Spet tu, čšž."));
    expect(openProject()).toBe(projectId);
    await withProjectDb(projectId, (db) => writeNoteWith(db, { ...note("Ana", "Hči mlinarja iz Loga.", at("10:05")), projectId }));
    expect(standIn.rows(path, "SELECT plain_text FROM notes")).toEqual([["Hči mlinarja iz Loga."]]);
    // So do the notes an earlier version brings back, which were left out without a word.
    await withDb((db) => db.execute("DELETE FROM notes"));
    await sqliteStorage.restore(kept.id);
    expect(standIn.rows(path, "SELECT plain_text FROM notes")).toEqual([["Hči mlinarja."]]);

    // One of the project she clicked is refused here still, and one of hers there.
    const foreign = async (id: string) => {
      const write = withProjectDb(id, (db) => writeNoteWith(db, { ...note("Tuja", "Od drugod.", at("10:10")), projectId: id }));
      await expect(write).rejects.toThrow(translate("en", "errOtherProject"));
    };
    await foreign(other);
    await switchProjectFile(second.path);
    await foreign(projectId);
    expect(standIn.rows(second.path, "SELECT COUNT(*) FROM notes")).toEqual([[0]]);
  });

  it("a move that fails, or a moved file that won't open, leaves her saving where she was", async () => {
    const { path, writing } = await openNew("Selitev");
    const moved = `${LIBRARY}\\Preimenovana\\pensieve.db`;
    const rename = (from: string, to: string) => {
      const file = standIn.files.get(from);
      if (!file) throw new Error(`no file ${from}`);
      standIn.files.set(to, file);
      standIn.files.delete(from);
    };
    const move = async () => {
      rename(path, moved);
      return moved;
    };
    const back = async () => rename(moved, path);

    // Windows refuses the rename.
    await expect(moveProjectFile(() => Promise.reject(new Error("Access is denied.")), back)).rejects.toThrow("Access is denied.");
    await sqliteStorage.save(withText(writing, "Ostala sem tu."));
    expect(textIn(path)).toEqual(["Ostala sem tu."]);

    // Renamed, but it won't open there: moved back, and it opens where it was.
    standIn.failAt(`load ${moved}`);
    await expect(moveProjectFile(move, back)).rejects.toThrow("unable to open");
    expect(standIn.files.has(moved)).toBe(false);
    await sqliteStorage.save(withText(writing, "Še vedno tu: čšž."));
    expect(textIn(path)).toEqual(["Še vedno tu: čšž."]);

    // It moves: a save asked for meanwhile lands in the file where it went, which it says, for the page to
    // remember; storage itself writes nothing to the settings (ARCH-12).
    const moving = moveProjectFile(move, back);
    const saving = sqliteStorage.save(withText(writing, "Na novem mestu."));
    expect(await moving).toBe(moved);
    await saving;
    expect(textIn(moved)).toEqual(["Na novem mestu."]);
    expect(stored.has("pensieve-prefs")).toBe(false);
  });

  it("a copy into the library takes the words typed a moment before, and one that fails leaves her saving", async () => {
    const { path, writing } = await openNew("Zunaj knjižnice");
    const folder = `${LIBRARY}\\Zunaj knjižnice`;

    // The disk fills as SQLite writes the copy.
    standIn.failAt("VACUUM INTO");
    await expect(copyOpenProject(folder)).rejects.toThrow("disk is full");
    expect(standIn.files.has(`${folder}\\pensieve.db`)).toBe(false);
    await sqliteStorage.save(withText(writing, "Shranjeno kljub vsemu."));
    expect(textIn(path)).toEqual(["Shranjeno kljub vsemu."]);

    const saving = sqliteStorage.save(withText(writing, "Besede tik pred selitvijo: čšž."));
    const copying = copyOpenProject(folder);
    await saving;
    expect(await copying).toBe(`${folder}\\pensieve.db`);
    expect(textIn(`${folder}\\pensieve.db`)).toEqual(["Besede tik pred selitvijo: čšž."]);
    expect(standIn.files.has(`${folder}\\pensieve.db.writing`)).toBe(false);
  });
});

describe("a file from an older Pensieve", () => {
  const doc = (text: string) => JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  /** A file as version 3 left it: one book, no shelf, no pictures table, no words counted. */
  const VERSION_3 = [
    "CREATE TABLE schema_version (id INTEGER PRIMARY KEY CHECK (id = 1), version INTEGER NOT NULL)",
    "INSERT INTO schema_version (id, version) VALUES (1, 3)",
    `CREATE TABLE projects (id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'novel', word_goal INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE chapters (id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, position INTEGER NOT NULL,
      content_json TEXT NOT NULL, plain_text TEXT NOT NULL, synopsis TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'draft',
      language TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL, word_goal INTEGER NOT NULL DEFAULT 0, part TEXT NOT NULL DEFAULT '')`,
    "CREATE TABLE snapshots (id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL, created_at TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'hourly', payload TEXT NOT NULL)",
    `CREATE TABLE notes (id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, content_json TEXT NOT NULL,
      plain_text TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'ideas', tags TEXT NOT NULL DEFAULT '', todo_state TEXT,
      fields_json TEXT NOT NULL DEFAULT '[]', aliases TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
    "CREATE TABLE note_chapters (note_id TEXT NOT NULL, chapter_id TEXT NOT NULL, PRIMARY KEY (note_id, chapter_id))",
    `CREATE TABLE tasks (id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL, title TEXT NOT NULL, todo_state TEXT NOT NULL,
      updated_at TEXT NOT NULL, chapter_id TEXT NOT NULL DEFAULT '', note_id TEXT NOT NULL DEFAULT '')`,
    "INSERT INTO projects (id, title, language, created_at, updated_at) VALUES ('knjiga', 'Moja knjiga', 'sl', '2025-03-01T09:00:00.000Z', '2026-09-30T18:00:00.000Z')",
    `INSERT INTO chapters (id, project_id, title, position, content_json, plain_text, updated_at)
      VALUES ('p1', 'knjiga', 'Začetek', 0, '${doc("Ko je Špela odprla okno, je zadišalo po žitu.")}', 'Ko je Špela odprla okno, je zadišalo po žitu.', '2026-09-30T18:00:00.000Z')`,
    `INSERT INTO chapters (id, project_id, title, position, content_json, plain_text, updated_at)
      VALUES ('p2', 'knjiga', 'Konec', 1, '${doc("Čez tri dni se je vrnila.")}', 'Čez tri dni se je vrnila.', '2026-09-30T18:00:00.000Z')`,
  ];

  it("opens as a project with its book as the first writing, after a copy of it is kept as it was", async () => {
    const path = `${LIBRARY}\\Moja knjiga\\pensieve.db`;
    await standIn.make(path, VERSION_3);
    await switchProjectFile(path);
    const { shelf, writing } = await openShelf("", { title: "Nov projekt", writingTitle: "Nov", welcome: false });

    expect(standIn.rows(`${path}.before-projects`, "SELECT version FROM schema_version")).toEqual([[3]]);
    expect(textIn(`${path}.before-projects`)).toEqual(["Ko je Špela odprla okno, je zadišalo po žitu.", "Čez tri dni se je vrnila."]);

    expect(standIn.rows(path, "SELECT version FROM schema_version")).toEqual([[4]]);
    expect([shelf.projectId, shelf.title, writing.id, writing.language]).toEqual(["knjiga", "Moja knjiga", "knjiga", "sl"]);
    expect(writing.chapters.map((item) => item.plainText)).toEqual(["Ko je Špela odprla okno, je zadišalo po žitu.", "Čez tri dni se je vrnila."]);
    expect(shelf.writings[0].chapters.map((item) => item.words)).toEqual([9, 6]);

    await sqliteStorage.save(withChapters(writing, [...writing.chapters, chapter(writing, "p3", "Dodatek", "Nova stran v stari knjigi.", 2)]));
    expect(textIn(path)).toHaveLength(3);
  });

  it("a file from a newer Pensieve isn't opened", async () => {
    const path = `${LIBRARY}\\Iz prihodnosti\\pensieve.db`;
    await standIn.make(path, [...VERSION_3.slice(0, 1), "INSERT INTO schema_version (id, version) VALUES (1, 5)", ...VERSION_3.slice(2)]);
    await expect(switchProjectFile(path)).rejects.toThrow(translate("en", "errSchemaVersion", { version: "5", expected: "4" }));
  });
});
