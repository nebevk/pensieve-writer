import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PersonalWord } from "$lib/editor/personalWords.svelte";
import { createWriting, type Shelf, type Writing } from "$lib/model";
import type { BackupContent, BackupWriting } from "$lib/storage/backupFile";
import type { KeptCopy } from "./kept";

const RESCUE = "C:\\Users\\Eva\\AppData\\Roaming\\com.pensieve.app\\Rescue";
const DELETED = "C:\\Users\\Eva\\AppData\\Roaming\\com.pensieve.app\\Deleted writings";

// What the open dialog answers, the backup files by path, and the kept copies by kind.
let chosen: string | null = null;
const asked: string[] = [];
let files = new Map<string, BackupContent>();
let kept: Record<string, KeptCopy[]> = {};
let listFails = false;
let folderGone = false;
// The project's backups in the backup folder, as backup.rs lists them, by folder.
let listed: Record<string, { path: string; savedAt: string; bytes: number }[]> = {};
vi.mock("$lib/storage/backup", () => ({
  chooseBackupFile: async (folder = "", title = "Restore from a backup") => {
    asked.push(`${title} in ${folder || "anywhere"}`);
    return chosen;
  },
  listBackups: async (folder: string, projectId: string) => {
    if (folderGone) throw "The system cannot find the path specified. (os error 3)";
    return projectId === "moj-projekt" ? (listed[folder] ?? []) : [];
  },
  readBackupFile: async (path: string) => {
    const backup = files.get(path);
    if (!backup) throw "Choose a Pensieve backup (.json) file.";
    return backup;
  },
}));
vi.mock("./kept", () => ({
  keptCopiesFolder: async (kind: string) => (kind === "rescue" ? RESCUE : DELETED),
  listKeptCopies: async (kind: string) => {
    if (listFails) throw new Error("That folder isn't there any more");
    return kept[kind] ?? [];
  },
  removeKeptCopy: async (kind: string, name: string) => void (kept[kind] = (kept[kind] ?? []).filter((copy) => copy.name !== name)),
}));

const { Restores } = await import("./restores.svelte");

const writingOf = (title: string): BackupWriting => ({ ...createWriting(title, "Prvo"), folder: "", position: 0, deletedAt: "" });
const backup = (patch: Partial<BackupContent>): BackupContent => ({
  format: 2,
  savedAt: "2026-10-20T08:30:00.000Z",
  projectId: "moj-projekt",
  title: "Zgodbe ob reki",
  folders: [],
  writings: [writingOf("Čarovnica"), writingOf("Mlin")],
  notes: [],
  tasks: [],
  personalWords: [],
  ideaPlaces: [],
  rescue: false,
  ...patch,
});
const copy = (name: string): KeptCopy => ({ name, path: `${DELETED}\\${name}`, bytes: 10, modified: 1 });

describe("Settings' backups and kept copies (IMP-28)", () => {
  let events: string[];
  let writing: Writing | null;
  let shelf: Shelf | null;
  let restoreFails: string | null;
  let restores: InstanceType<typeof Restores>;
  let folder: string;
  let words: PersonalWord[];

  beforeEach(() => {
    chosen = null;
    asked.length = 0;
    files = new Map();
    listed = {};
    folder = "";
    words = [];
    kept = { deleted: [copy("Čarovnica 2026-10-15.json"), copy("Mlin 2026-10-16.json")], rescue: [{ ...copy("Reka.json"), path: `${RESCUE}\\Reka.json` }] };
    listFails = false;
    folderGone = false;
    events = [];
    restoreFails = null;
    writing = createWriting("Odprto", "Prvo");
    shelf = { projectId: "moj-projekt", title: "Zgodbe ob reki", folders: [], writings: [] } as unknown as Shelf;
    restores = new Restores({
      shelf: () => shelf,
      writing: () => writing,
      writingWords: () => 0,
      texts: async () => new Map(),
      noteIds: () => [],
      taskIds: () => [],
      words: () => words,
      backupFolder: () => folder,
      restore: async (picked) => {
        if (restoreFails) throw new Error(restoreFails);
        events.push(`restore ${picked.title}: ${picked.writings.map((item) => item.title).join(", ")}`);
      },
      restored: () => events.push("restored"),
      say: (message) => events.push(`say: ${message}`),
    });
  });

  it("a backup picked is shown first: its project's name, when, and whether it is this project's", async () => {
    chosen = "D:\\Drive\\pensieve-moj-2026.json";
    files.set(chosen, backup({}));
    folder = "D:\\Drive";
    await restores.pick();
    // The picker opens where the backups are.
    expect(asked).toEqual(["Restore from a backup in D:\\Drive"]);
    expect(restores.step).toBe("contents");
    expect(restores.offer()).toMatchObject({ title: "Zgodbe ob reki", otherBook: false });
    expect(restores.offer()?.savedAt).not.toBe("");
    // Another project's comes in beside; one writing is named as itself.
    files.set(chosen, backup({ projectId: "drug", writings: [writingOf("Žerjav")] }));
    await restores.pick();
    expect(restores.offer()).toMatchObject({ title: "Žerjav", otherBook: true });
    writing = null;
    expect(restores.offer()).toBeNull();
  });

  it("counts the backup's own words the project hasn't, in the same language (ARCH-31)", async () => {
    words = [{ language: "sl", word: "Čarovnica" }, { language: "en", word: "Mlin" }];
    chosen = "D:\\Drive\\pensieve-moj-2026.json";
    files.set(chosen, backup({ personalWords: [{ language: "sl", word: "Čarovnica" }, { language: "sl", word: "Mlin" }, { language: "sl", word: "Žerjavček" }] }));
    await restores.pick();
    expect(restores.summary()).toMatchObject({ notes: 0, tasks: 0, words: 2 });
  });

  it("a backup still being read when the guide closes doesn't open it again", async () => {
    const path = "D:\\Drive\\pensieve-moj-2026.json";
    files.set(path, backup({}));
    const reading = restores.choose({ path, savedAt: "", bytes: 1 });
    restores.close();
    await reading;
    expect([restores.step, restores.pending]).toEqual(["closed", null]);
    await restores.choose({ path, savedAt: "", bytes: 1 });
    expect(restores.step).toBe("contents");
  });

  it("nothing is asked when the dialog closes, and a file that isn't a backup is said", async () => {
    await restores.pick();
    expect(restores.pending).toBeNull();
    chosen = "D:\\zapiski.json";
    await restores.pick();
    expect(events).toEqual(["say: Choose a Pensieve backup (.json) file."]);
  });

  it("put back, Settings closes; a rescue copy picked in its folder isn't offered again, one picked elsewhere stays", async () => {
    chosen = `${RESCUE}\\Reka.json`;
    files.set(chosen, backup({ rescue: true }));
    await restores.pick();
    await restores.restore();
    expect(events).toEqual(["restore Zgodbe ob reki: Čarovnica, Mlin", "restored"]);
    expect([restores.pending, kept.rescue, restores.step]).toEqual([null, [], "closed"]);
    kept.rescue = [{ ...copy("Reka.json"), path: `${RESCUE}\\Reka.json` }];
    chosen = "D:\\Drive\\Reka.json";
    files.set(chosen, backup({ rescue: true }));
    await restores.pick();
    await restores.restore();
    expect(kept.rescue).toHaveLength(1);
  });

  it("one that can't be put back is said, and Settings stays", async () => {
    chosen = "D:\\Drive\\pensieve-moj-2026.json";
    files.set(chosen, backup({}));
    await restores.pick();
    restoreFails = "The project file was not found";
    await restores.restore();
    expect(events).toEqual(["say: The project file was not found"]);
  });

  it("a kept copy is picked in its own folder and asked about as a backup is", async () => {
    chosen = `${DELETED}\\Mlin 2026-10-16.json`;
    files.set(chosen, backup({ writings: [writingOf("Mlin")] }));
    await restores.bringBackKept();
    expect(asked).toEqual([`Choose the copy to bring back in ${DELETED}`]);
    expect(restores.offer()?.title).toBe("Mlin");
  });

  it("the guide lists the project's backups, shows one, and restores only the writings ticked (owner, 14 December)", async () => {
    restores.start();
    expect(restores.step).toBe("what");
    // No backup folder: nothing to list.
    await restores.showBackups();
    expect([restores.step, restores.backups]).toEqual(["backups", []]);
    folder = "D:\\Drive";
    const older = { path: "D:\\Drive\\pensieve-mojproje-2026-10-19T08-00-00.000Z.json", savedAt: "2026-10-19T08:00:00.000Z", bytes: 900 };
    const newer = { path: "D:\\Drive\\pensieve-mojproje-2026-10-20T08-30-00.000Z.json", savedAt: "2026-10-20T08:30:00.000Z", bytes: 1000 };
    listed[folder] = [newer, older];
    await restores.showBackups();
    expect(restores.backups).toEqual([newer, older]);
    // Shown before anything happens: both writings, ticked, as the project hasn't them.
    files.set(newer.path, backup({}));
    await restores.choose(newer);
    expect(restores.step).toBe("contents");
    expect(restores.summary()?.rows.map((row) => [row.title, row.now])).toEqual([["Čarovnica", null], ["Mlin", null]]);
    expect(restores.chosen).toHaveLength(2);
    restores.toggle(restores.chosen[0]);
    await restores.restore();
    expect(events).toEqual(["restore Zgodbe ob reki: Mlin", "restored"]);
    // Back goes a step at a time: a backup shown, to the list; the list, to the first question.
    files.set(older.path, backup({}));
    await restores.choose(older);
    restores.back();
    expect([restores.step, restores.pending]).toEqual(["backups", null]);
    restores.back();
    expect(restores.step).toBe("what");
    restores.close();
    expect(restores.step).toBe("closed");
  });

  it("a backup folder that can't be read isn't one without backups", async () => {
    folder = "G:\\Moj Drive";
    folderGone = true;
    await restores.showBackups();
    expect([restores.step, restores.backups, restores.folderGone]).toEqual(["backups", [], true]);
    folderGone = false;
    await restores.showBackups();
    expect([restores.backups, restores.folderGone, events]).toEqual([[], false, []]);
  });

  it("counts the kept copies, removes them all after asking, and says so", async () => {
    await restores.refreshKept();
    expect(restores.keptCount).toBe(2);
    await restores.removeKept();
    expect([restores.keptCount, kept.deleted, events]).toEqual([0, [], ["say: The copies of deleted writings are removed."]]);
    listFails = true;
    kept.deleted = [copy("Ena.json")];
    await restores.refreshKept();
    expect(restores.keptCount).toBe(0);
  });
});
