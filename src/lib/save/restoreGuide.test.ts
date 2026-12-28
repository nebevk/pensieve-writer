import { describe, expect, it } from "vitest";
import { createWriting, type Shelf, type WritingOutline } from "$lib/model";
import type { BackupContent, BackupWriting } from "$lib/storage/backupFile";
import type { Note } from "$lib/storage/organize";
import { writingText } from "$lib/storage/restore";
import { backupRows, changedRows, onlyChosen, savedFromName } from "./restoreGuide";

const saved = (title: string, text: string, deletedAt = ""): BackupWriting => {
  const writing = createWriting(title, "Prvo poglavje");
  writing.chapters[0].plainText = text;
  return { ...writing, folder: "", position: 0, deletedAt };
};
const outline = (writing: BackupWriting, words: number, deletedAt = ""): WritingOutline =>
  ({ id: writing.id, title: writing.title, deletedAt, chapters: [{ id: "c", title: "", part: "", position: 0, status: "draft", words, empty: false }] }) as unknown as WritingOutline;
/** The project's texts as storage reads them: each writing's as the backup has it, or other words. */
const texts = (...entries: [BackupWriting, string?][]) =>
  new Map(entries.map(([writing, other]) => [writing.id, writingText(writing.chapters.map((item) => ({ ...item, plainText: other ?? item.plainText })))]));
const backup = (projectId: string, writings: BackupWriting[], notes: Partial<Note>[] = []): BackupContent =>
  ({ format: 2, savedAt: "2026-12-14T09:30:00.000Z", projectId, title: "Zgodbe", folders: [], writings, notes, tasks: [], personalWords: [], ideaPlaces: [], rescue: false }) as BackupContent;

describe("the restore guide", () => {
  it("reads when a backup was saved from its name", () => {
    expect(savedFromName("2026-10-20T09-30-00.000Z")).toBe("2026-10-20T09:30:00.000Z");
    expect(Number.isNaN(Date.parse(savedFromName("2026-10-20T09-30-00.000Z")))).toBe(false);
  });

  it("sets each writing in a backup beside the project as it is now, and counts the notes it would add", () => {
    const reka = saved("Zgodba ob reki", "Čaša, šola in žaba ob reki.");
    const vrt = saved("Vrt", "Tri besede tu.");
    const stara = saved("Stara zgodba", "Ena dva.");
    const gone = saved("Izgubljena", "Nekaj besed.");
    const shelf = { projectId: "p1", title: "Zgodbe", folders: [], writings: [outline(reka, 2), outline(vrt, 3), outline(stara, 2, "2026-12-13T10:00:00.000Z")] } as Shelf;
    const { rows, notes } = backupRows(backup("p1", [reka, vrt, stara, gone], [{ id: "ana" }, { id: "bor" }]), shelf, ["ana"], [], null, texts([reka, "Ena dva."], [vrt], [stara]));
    expect(rows.map((row) => [row.title, row.then, row.now, row.inDeleted])).toEqual([
      ["Zgodba ob reki", 6, 2, false],
      ["Vrt", 3, 3, false],
      ["Stara zgodba", 2, 2, true],
      ["Izgubljena", 2, null, false],
    ]);
    expect(notes).toBe(1);
    expect(rows.map((row) => row.same)).toEqual([false, true, true, false]);
    // Ticked to start with: what the restore would change; the writing with the same words isn't.
    expect(changedRows(rows)).toEqual([reka.id, stara.id, gone.id]);
  });

  it("takes the open writing's words from the page, and a backup of another project as all new", () => {
    const reka = saved("Zgodba ob reki", "Ena dva tri.");
    const shelf = { projectId: "p1", title: "", folders: [], writings: [outline(reka, 1)] } as Shelf;
    expect(backupRows(backup("p1", [reka]), shelf, [], [], { id: reka.id, words: 3 }).rows[0].now).toBe(3);
    expect(backupRows(backup("p2", [reka]), shelf, [], []).rows[0].now).toBeNull();
  });

  it("ticks a writing rewritten in as many words, and one whose words now couldn't be read", () => {
    const reka = saved("Zgodba ob reki", "Ena dva tri.");
    const vrt = saved("Vrt", "Štiri pet.");
    const shelf = { projectId: "p1", title: "", folders: [], writings: [outline(reka, 3), outline(vrt, 2)] } as Shelf;
    const whole = backup("p1", [reka, vrt]);
    const { rows } = backupRows(whole, shelf, [], [], null, texts([reka, "Vse je drugače."], [vrt]));
    expect(rows.map((row) => [row.then, row.now, row.same])).toEqual([[3, 3, false], [2, 2, true]]);
    expect(changedRows(rows)).toEqual([reka.id]);
    expect(changedRows(backupRows(whole, shelf, [], [], null, texts([reka])).rows)).toEqual([vrt.id]);
  });

  it("ticks every writing when none would change, and restores only the ticked ones", () => {
    const reka = saved("Zgodba ob reki", "Ena dva tri.");
    const vrt = saved("Vrt", "Štiri.");
    const shelf = { projectId: "p1", title: "", folders: [], writings: [outline(reka, 3), outline(vrt, 1)] } as Shelf;
    const whole = backup("p1", [reka, vrt], [{ id: "ana" }]);
    expect(changedRows(backupRows(whole, shelf, [], [], null, texts([reka], [vrt])).rows)).toEqual([reka.id, vrt.id]);
    const withFolder = { ...whole, folders: ["Osnutki"] };
    const chosen = onlyChosen(withFolder, [vrt.id]);
    expect(chosen.writings.map((item) => item.title)).toEqual(["Vrt"]);
    expect(chosen.notes).toEqual(whole.notes);
    expect(chosen.folders).toEqual(["Osnutki"]);
    // With none ticked, notes and words alone come back: a folder she has renamed since doesn't.
    expect(onlyChosen(withFolder, []).folders).toEqual([]);
    expect(onlyChosen(withFolder, []).notes).toEqual(whole.notes);
  });
});
