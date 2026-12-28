import type { PersonalWord } from "$lib/editor/personalWords.svelte";
import type { Shelf, Writing } from "$lib/model";
import { chooseBackupFile, listBackups, readBackupFile } from "$lib/storage/backup";
import type { BackupContent } from "$lib/storage/backupFile";
import { locale, t } from "$lib/ui.svelte";
import { errorMessage } from "./autosave";
import { keptCopiesFolder, listKeptCopies, removeKeptCopy } from "./kept";
import { backupRows, changedRows, onlyChosen, type BackupEntry, type BackupRow } from "./restoreGuide";

/** What Settings says of a backup picked to restore, before it is: its name, when it was made, and whether it comes in beside. */
export type BackupOffer = { title: string; savedAt: string; otherBook: boolean };

/** Where the restore guide is: closed, asking what she wants back, listing the project's backups, or showing one. */
export type GuideStep = "closed" | "what" | "backups" | "contents";

/** What Settings' backups and kept copies need from the page around them (+page.svelte), IMP-28. */
export type RestoresHost = {
  shelf: () => Shelf | null;
  writing: () => Writing | null;
  /** The open writing's words as they are on the page. */
  writingWords: () => number;
  /** Each writing's text in the project now, by id, what she has just written with it (writingText). */
  texts: () => Promise<Map<string, string>>;
  /** The open project's notes and to-dos, by id: a backup brings back only those it lacks. */
  noteIds: () => string[];
  taskIds: () => string[];
  /** The open project's own words for the spell checker: a backup adds those it lacks. */
  words: () => PersonalWord[];
  /** The backup folder chosen in Settings; empty for none. */
  backupFolder: () => string;
  /** Puts a backup, or a kept copy, back into the open project and opens what came back. */
  restore: (backup: BackupContent) => Promise<void>;
  /** A restore done: Settings closes, and the page shows what came back. */
  restored: () => void;
  /** Said in Settings, under its rows, or in a notice once they are closed. */
  say: (message: string) => void;
};

/**
 * Settings' way back to earlier work (owner, 14 December): a guide that asks what she wants back, and points to
 * Deleted or Earlier versions, or lists the project's backups by date, shows what one holds against the project now,
 * writing by writing, and restores the writings she ticks. A kept copy (ARCH-5) is shown and restored the same way.
 * Also the copies of writings deleted for good, counted and removed.
 */
export class Restores {
  step = $state<GuideStep>("closed");
  /** The open project's backups in the backup folder, newest first; null while they are read. */
  backups = $state.raw<BackupEntry[] | null>(null);
  /** The backup folder can't be read now (Google Drive isn't running, say), which isn't having no backups. */
  folderGone = $state(false);
  /** A backup picked, shown before it is restored. */
  pending = $state.raw<BackupContent | null>(null);
  /** The writings of the one shown that she ticked to restore. */
  chosen = $state<string[]>([]);
  /** A restore running: the guide's buttons wait. */
  busy = $state(false);
  /** How many copies of writings deleted for good Pensieve keeps in its own folder. */
  keptCount = $state(0);
  // The project's texts as the one shown was picked, which it is set against.
  #texts = new Map<string, string>();
  // Where the one shown was picked, for a rescue copy restored that way.
  #pendingPath = "";
  // Counts what was asked to be shown: one still being read when the guide closes, or another is picked, isn't.
  #asked = 0;
  #host: RestoresHost;

  constructor(host: RestoresHost) {
    this.#host = host;
  }

  /** The guide opens on its first question. */
  start() {
    this.pending = null;
    this.step = "what";
  }

  close() {
    this.#asked += 1;
    this.pending = null;
    this.step = "closed";
  }

  /** Back one step: from a backup shown to the list, from the list to the first question. */
  back() {
    if (this.step === "contents" && this.backups !== null) this.step = "backups";
    else this.step = "what";
    this.pending = null;
  }

  /** The project's backups in the backup folder, newest first. */
  async showBackups() {
    this.pending = null;
    this.backups = null;
    this.folderGone = false;
    this.step = "backups";
    const folder = this.#host.backupFolder();
    const shelf = this.#host.shelf();
    try {
      this.backups = folder && shelf ? await listBackups(folder, shelf.projectId) : [];
    } catch {
      this.backups = [];
      this.folderGone = true;
    }
  }

  async #show(path: string | null) {
    if (!path) return;
    const asked = ++this.#asked;
    try {
      const backup = await readBackupFile(path);
      // Without them every writing counts as changed, so none is said to be the same that may not be.
      const texts = await this.#host.texts().catch(() => new Map<string, string>());
      if (asked !== this.#asked) return;
      this.#texts = texts;
      this.pending = backup;
      this.#pendingPath = path;
      this.chosen = changedRows(this.summary()?.rows ?? []);
      this.step = "contents";
    } catch (error) {
      this.#host.say(errorMessage(error));
    }
  }

  /** One of the listed backups, shown before anything happens. */
  choose(entry: BackupEntry): Promise<void> {
    return this.#show(entry.path);
  }

  /** A backup file from anywhere (another computer, another project), picked where the backups are. */
  async pick(): Promise<void> {
    try {
      await this.#show(await chooseBackupFile(this.#host.backupFolder()));
    } catch (error) {
      this.#host.say(errorMessage(error));
    }
  }

  /** Settings' Bring one back: a kept copy, picked in their folder, shown as a backup is. */
  async bringBackKept(): Promise<void> {
    this.backups = null;
    try {
      await this.#show(await chooseBackupFile(await keptCopiesFolder("deleted"), t("dialogKeptCopy")));
    } catch (error) {
      this.#host.say(errorMessage(error));
    }
  }

  /** The one shown, writing by writing against the project now, and the notes, to-dos and own words it would add. */
  summary(): { rows: BackupRow[]; notes: number; tasks: number; words: number } | null {
    const backup = this.pending;
    if (!backup) return null;
    const writing = this.#host.writing();
    const rows = backupRows(backup, this.#host.shelf(), this.#host.noteIds(), this.#host.taskIds(), writing ? { id: writing.id, words: this.#host.writingWords() } : null, this.#texts);
    const have = new Set(this.#host.words().map((item) => `${item.language} ${item.word}`));
    return { ...rows, words: backup.personalWords.filter((item) => !have.has(`${item.language} ${item.word}`)).length };
  }

  toggle(id: string) {
    this.chosen = this.chosen.includes(id) ? this.chosen.filter((item) => item !== id) : [...this.chosen, id];
  }

  /** The writings ticked, put back; a rescue copy from Pensieve's own folder isn't offered again after. */
  async restore() {
    const backup = this.pending;
    const path = this.#pendingPath;
    if (!backup || this.busy) return;
    this.busy = true;
    try {
      await this.#host.restore(onlyChosen(backup, this.chosen));
      if (backup.rescue && path) {
        const folder = (await keptCopiesFolder("rescue").catch(() => "")).toLowerCase();
        const name = path.split(/[\\/]/).pop() ?? "";
        if (folder && path.toLowerCase().startsWith(folder)) await removeKeptCopy("rescue", name).catch(() => undefined);
      }
      this.close();
      this.#host.restored();
    } catch (error) {
      this.#host.say(errorMessage(error));
    } finally {
      this.busy = false;
    }
  }

  /** What the guide says of the one shown, or null when none is, or no writing is open. */
  offer(): BackupOffer | null {
    const backup = this.pending;
    if (!backup || !this.#host.writing()) return null;
    const shelf = this.#host.shelf();
    const saved = new Date(backup.savedAt);
    const ids = new Set(shelf?.writings.map((item) => item.id) ?? []);
    return {
      // One writing (a copy of a writing deleted for good, say) is named as itself; a whole project by its name.
      title: (backup.format === 2 && backup.writings.length > 1 ? backup.title : backup.writings[0]?.title) || backup.title || t("untitled"),
      savedAt: Number.isNaN(saved.getTime()) ? t("unknownDate") : saved.toLocaleString(locale(), { dateStyle: "full", timeStyle: "short" }),
      // A backup of this project, or of a writing it has, puts things back; any other comes in beside them.
      otherBook: backup.format === 2 ? backup.projectId !== (shelf?.projectId ?? "") : !backup.writings.some((item) => ids.has(item.id)),
    };
  }

  /** Counts the copies of writings deleted for good; rescue copies go only once brought back. */
  async refreshKept() {
    try {
      this.keptCount = (await listKeptCopies("deleted")).length;
    } catch {
      this.keptCount = 0;
    }
  }

  /** Settings' Remove them: the copies of writings deleted for good go. */
  async removeKept() {
    try {
      for (const copy of await listKeptCopies("deleted")) await removeKeptCopy("deleted", copy.name);
      this.#host.say(t("keptRemoved"));
    } catch (error) {
      this.#host.say(errorMessage(error));
    }
    await this.refreshKept();
  }
}
