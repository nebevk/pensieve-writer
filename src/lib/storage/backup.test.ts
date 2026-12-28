import { beforeEach, describe, expect, it, vi } from "vitest";

// The Rust side: the backups in the folder, or a folder out of reach.
let inFolder: { path: string; saved: string; bytes: number }[] = [];
let gone = false;
const written: string[] = [];
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args: Record<string, string>) => {
    if (command === "write_backup") {
      if (gone) throw "Choose a folder that exists. Put it inside Google Drive if you want it synced.";
      written.push(args.filename);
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
vi.mock("./sqlite", () => ({
  readWholeProject: async () => ({ shelf: { projectId: "moj-projekt", title: "Zgodbe ob reki", folders: [] }, writings: [], notes: [], tasks: [] }),
}));

const { backupUsage, writeBackup } = await import("./backup");
const FOLDER = "G:\\Moj Drive\\Pensieve";

beforeEach(() => {
  inFolder = [];
  gone = false;
  written.length = 0;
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

  it("fails when the folder can't be reached: a project that changed would fail as well", async () => {
    const { signature } = await writeBackup(FOLDER);
    gone = true;
    await expect(writeBackup(FOLDER, () => signature)).rejects.toBe("Choose a folder that exists. Put it inside Google Drive if you want it synced.");
  });
});

it("tells when each project's newest backup was saved, and fails for a folder that can't be read", async () => {
  expect(await backupUsage(FOLDER)).toEqual([{ key: "mojproje", title: "Zgodbe ob reki", count: 1, bytes: 10, newestAt: "2026-10-20T09:30:00.000Z" }]);
  gone = true;
  await expect(backupUsage(FOLDER)).rejects.toContain("os error 3");
});
