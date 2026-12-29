import { beforeEach, describe, expect, it, vi } from "vitest";

// The Rust side: the backups in the folder, or a folder out of reach.
let inFolder: { path: string; saved: string; bytes: number }[] = [];
let gone = false;
const written: string[] = [];
/** What the last file written holds. */
let contents = "";
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args: Record<string, string>) => {
    if (command === "write_backup") {
      if (gone) throw "Choose a folder that exists. To have it synced, choose one in Google Drive, OneDrive or Dropbox.";
      written.push(args.filename);
      contents = args.contents;
      inFolder.unshift({ path: `${args.folder}\\${args.filename}`, saved: args.filename.replace(/^pensieve-[^-]+-|\.json$/g, ""), bytes: args.contents.length });
      return inFolder[0].path;
    }
    if (gone) throw "The system cannot find the path specified. (os error 3)";
    if (command === "list_backups") return inFolder;
    if (command === "backup_usage") return [{ key: "mojproje", title: "Zgodbe ob reki", count: 1, bytes: 10, newest: "2026-10-20T09-30-00.000Z" }];
    return null;
  },
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));
// Her own words, and where the ideas lie on the map.
let personalWords: { language: string; word: string }[] = [];
let ideaPlaces: { noteId: string; x: number; y: number }[] = [];
vi.mock("./sqlite", () => ({
  readWholeProject: async () => ({ shelf: { projectId: "moj-projekt", title: "Zgodbe ob reki", folders: [] }, writings: [], notes: [], tasks: [], personalWords, ideaPlaces }),
}));

const { backupUsage, writeBackup } = await import("./backup");
const FOLDER = "G:\\Moj Drive\\Pensieve";

beforeEach(() => {
  inFolder = [];
  gone = false;
  written.length = 0;
  personalWords = [];
  ideaPlaces = [{ noteId: "hisa", x: 40, y: 60 }];
});

describe("the backup of a project unchanged since its last", () => {
  it("is passed over while the folder has one, and written again when it hasn't", async () => {
    const first = await writeBackup(FOLDER);
    expect(first.path).toContain(FOLDER);
    expect((await writeBackup(FOLDER, () => first.signature)).path).toBeNull();
    expect(written).toHaveLength(1);
    inFolder = [];
    expect((await writeBackup(FOLDER, () => first.signature)).path).not.toBeNull();
    expect(written).toHaveLength(2);
  });

  it("isn't passed over once she adds a word or moves an idea, and holds both (ARCH-31)", async () => {
    let last = await writeBackup(FOLDER);
    personalWords = [{ language: "sl", word: "Žerjavček" }];
    last = await writeBackup(FOLDER, () => last.signature);
    expect(last.path).not.toBeNull();
    ideaPlaces = [{ noteId: "hisa", x: 41, y: 60 }];
    last = await writeBackup(FOLDER, () => last.signature);
    expect(last.path).not.toBeNull();
    expect(JSON.parse(contents)).toMatchObject({ format: 2, personalWords, ideaPlaces });
    expect((await writeBackup(FOLDER, () => last.signature)).path).toBeNull();
    // The project's name comes before them: the list of what the backups take reads only the file's beginning (backup.rs).
    expect(contents.indexOf('"title"')).toBeLessThan(contents.indexOf('"personalWords"'));
  });

  it("fails when the folder can't be reached: a project that changed would fail as well", async () => {
    const { signature } = await writeBackup(FOLDER);
    gone = true;
    await expect(writeBackup(FOLDER, () => signature)).rejects.toBe("Choose a folder that exists. To have it synced, choose one in Google Drive, OneDrive or Dropbox.");
  });
});

it("tells when each project's newest backup was saved, and fails for a folder that can't be read", async () => {
  expect(await backupUsage(FOLDER)).toEqual([{ key: "mojproje", title: "Zgodbe ob reki", count: 1, bytes: 10, newestAt: "2026-10-20T09:30:00.000Z" }]);
  gone = true;
  await expect(backupUsage(FOLDER)).rejects.toContain("os error 3");
});
