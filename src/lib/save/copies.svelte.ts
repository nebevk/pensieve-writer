import { ALREADY_EXISTS, CHANGED_ELSEWHERE, MUST_BE_NEW, inFolder, writeFileTo } from "$lib/export/files";
import { wordFileFor, wordLook } from "$lib/export/wordAssets";
import { waitedLess } from "$lib/clock";
import { isInside } from "$lib/chapters/library";
import type { Shelf, Writing } from "$lib/model";
import type { Prefs } from "$lib/prefs";
import { errorMessage } from "$lib/save/autosave";
import { chooseBackupFolder, writeBackup } from "$lib/storage/backup";
import { backupSignature } from "$lib/storage/backupFile";
import { t } from "$lib/ui.svelte";

/** What her copies outside Pensieve need from the page around it (+page.svelte). */
export type CopiesHost = {
  writing: () => Writing | null;
  shelf: () => Shelf | null;
  prefs: () => Prefs;
  setPrefs: (patch: Partial<Prefs>) => void;
  /** Whether a project is opening, when nothing is written. */
  switching: () => boolean;
  /** Saves what she has written, the notes too. */
  flush: () => Promise<void>;
  libraryRoot: () => string;
  /** Says something in Settings, under the copies, or in a notice once they are closed. */
  say: (message: string) => void;
  /** An automatic backup failed: a whole sentence, for a notice. */
  fail: (message: string) => void;
  /** What `fail` said is no longer so: that backup works again. */
  mended: (message: string) => void;
};

/** A name Windows takes for a file: the title without the characters it refuses. */
export function safeName(title: string): string {
  return title.trim().replace(/[<>:"/\\|?*]/g, "") || "pensieve";
}

/**
 * Where a writing's Word copy goes (IMP-83): "<name>.docx" in the folder, unless another writing's copy has
 * that name already (two projects of the same name, say), in any case, as Windows doesn't tell them apart:
 * then "<name> (2).docx", and on. A copy from before copies knew their writing is taken by the first that
 * writes it.
 */
export function copyPathFor(folder: string, name: string, writingId: string, copies: Record<string, { writing?: string }>): string {
  const owners = new Map(Object.entries(copies).map(([path, copy]) => [path.toLowerCase(), copy.writing]));
  for (let number = 1; ; number += 1) {
    const path = inFolder(folder, `${number === 1 ? name : `${name} (${number})`}.docx`);
    const owner = owners.get(path.toLowerCase());
    if (!owner || owner === writingId) return path;
  }
}

/**
 * The backup in a folder of her choosing, such as one Google Drive keeps (SV-1): every hour while she
 * writes, when Pensieve closes, and when she asks. Never the live project in that folder.
 */
export class DriveBackup {
  #host: CopiesHost;
  #running: Promise<void> | null = null;
  // When an automatic backup last failed. The next try waits a quarter of an hour, not a minute (owner,
  // 15 October): each try reads and packs the whole project, for a folder that is likely still missing.
  #failedAt = -Infinity;
  // Why each project's last backup failed, as she was told: one that goes on failing is said once, until that
  // project's own works again. Another's failure is news: what she wrote there is in no backup.
  #told = new Map<string, string>();

  constructor(host: CopiesHost) {
    this.#host = host;
  }

  /** A backup now, unless one is under way; `announce` says so in Settings, else only a failure shows. */
  run(announce: boolean): Promise<void> {
    const host = this.#host;
    if (!host.writing() || !host.prefs().backupFolder || host.switching()) return Promise.resolve();
    if (this.#running) return this.#running;
    const folder = host.prefs().backupFolder;
    const project = host.shelf()?.projectId ?? "";
    this.#running = (async () => {
      try {
        await host.flush();
        if (!host.writing()) return;
        // Automatic backups skip identical copies, so idle hours, or switching back and forth, don't push older
        // versions out of the folder: each project's last one is remembered on its own (ARCH-18).
        const result = await writeBackup(folder, (id) => (announce ? "" : (host.prefs().backupSignatures[id] ?? "")));
        host.setPrefs({
          lastBackupAt: new Date().toISOString(),
          lastBackupError: "",
          backupSignatures: { ...host.prefs().backupSignatures, [result.projectId]: result.signature },
        });
        const told = this.#told.get(project);
        this.#told.delete(project);
        // Said while she was in another window, it waits for her still. Another project's, for the same reason, is still so.
        if (told && ![...this.#told.values()].includes(told)) host.mended(t("backupFailedMessage", { message: told }));
        if (announce) host.say(result.path ? t("savedTo", { path: result.path }) : t("saved"));
      } catch (error) {
        const message = errorMessage(error);
        host.setPrefs({ lastBackupError: message });
        const failed = t("backupFailedMessage", { message });
        if (announce) host.say(failed);
        else if (message !== this.#told.get(project)) host.fail(failed);
        this.#told.set(project, message);
        throw error;
      } finally {
        this.#running = null;
      }
    })();
    return this.#running;
  }

  /** Settings' Back up now. */
  async now() {
    try {
      await this.run(true);
    } catch {
      // The message is already on screen.
    }
  }

  /** Every minute, a backup once the last is an hour old, or a quarter of an hour after one failed. Gives how to stop. */
  start(): () => void {
    const timer = window.setInterval(() => {
      const prefs = this.#host.prefs();
      if (!prefs.backupFolder || !this.#host.writing()) return;
      // A last backup the clock puts in the future (set back, ARCH-27) is due now, not in years.
      if (waitedLess(Date.parse(prefs.lastBackupAt), 60 * 60 * 1000)) return;
      if (waitedLess(this.#failedAt, 15 * 60 * 1000)) return;
      this.run(false).catch(() => {
        // Said already, and Home and Settings go on showing it.
        this.#failedAt = Date.now();
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }

  async pickFolder() {
    const host = this.#host;
    try {
      const folder = await chooseBackupFolder(t("dialogBackupFolder"));
      if (!folder) return;
      const root = host.libraryRoot();
      if (root && (isInside(folder, root) || isInside(root, folder))) {
        host.say(t("libraryBackupApart"));
        return;
      }
      // One under way still goes into the folder before; what it notes when it's done isn't the new one's.
      await this.#running?.catch(() => undefined);
      host.setPrefs({ backupFolder: folder, lastBackupAt: "", lastBackupError: "", backupSignatures: {} });
      this.#failedAt = -Infinity;
      this.#told.clear();
    } catch (error) {
      host.say(errorMessage(error));
      return;
    }
    // Its first backup at once: what the folder before has isn't in this one (ARCH-28).
    await this.now();
  }
}

/**
 * The Word copy (SV-6): "<title>.docx" in a folder of her choosing, kept up to date. It is written only when
 * the writing or its look changed, and never over a copy changed in Word or a file Pensieve didn't make.
 */
export class WordCopy {
  /** A copy changed in Word, or a file that isn't Pensieve's, left alone until she says to write it again. */
  held = "";
  #host: CopiesHost;
  // Copies are written one after another: a request is never lost to one for another writing.
  #queue: Promise<void> = Promise.resolve();

  constructor(host: CopiesHost) {
    this.#host = host;
  }

  /** The copy's name: the writing's title, after its project's when they differ, as writings of different projects may share a title. */
  name(book: Pick<Writing, "title">): string {
    const projectTitle = this.#host.shelf()?.title.trim() ?? "";
    return projectTitle && projectTitle !== book.title.trim() ? `${projectTitle} - ${book.title}` : book.title;
  }

  /** The copy's file name, as Settings shows it: the name, or "name (2)" when another writing's copy has it. */
  fileName(book: Pick<Writing, "id" | "title">): string {
    const name = safeName(this.name(book));
    const folder = this.#host.prefs().wordCopyFolder;
    if (!folder) return name;
    const path = copyPathFor(folder, name, book.id, this.#host.prefs().wordCopies);
    return (path.split(/[\\/]/).pop() ?? name).replace(/\.docx$/, "");
  }

  /** Writes the open writing's copy, or `of`'s, a writing just left, as it was then; `force` writes over what is held. */
  update(force = false, of: Writing | null = null): Promise<void> {
    const host = this.#host;
    if (!(of ?? host.writing()) || !host.prefs().wordCopyFolder || host.switching()) return Promise.resolve();
    const folder = host.prefs().wordCopyFolder;
    // A writing just left keeps the name it had then, in the project it was in.
    const leftName = of ? this.name(of) : "";
    const run = this.#queue.then(async () => {
      let path = "";
      try {
        // Stopped, moved to another folder, or another project opening since it was asked for: nothing to write.
        if (host.switching() || host.prefs().wordCopyFolder !== folder) return;
        // A writing just left is written as it was when it closed; the open one after its last words are saved.
        if (!of) await host.flush();
        const book = of ?? host.writing();
        if (!book) return;
        const prefs = host.prefs();
        path = copyPathFor(folder, safeName(leftName || this.name(book)), book.id, prefs.wordCopies);
        if (!force && path === this.held) return;
        const signature = `${backupSignature(book.id, book)}|${JSON.stringify(wordLook(prefs))}`;
        const known = prefs.wordCopies[path];
        if (!force && known?.signature === signature && !prefs.wordCopyError) return;
        const written = await writeFileTo(path, await wordFileFor(book, prefs), force ? "" : (known?.stamp ?? MUST_BE_NEW));
        this.held = "";
        host.setPrefs({
          wordCopies: { ...host.prefs().wordCopies, [path]: { stamp: written.stamp, signature, writing: book.id } },
          wordCopyAt: new Date().toISOString(),
          wordCopyError: "",
        });
      } catch (error) {
        const message = errorMessage(error);
        const name = path.split(/[\\/]/).pop() || t("theWordCopy");
        if (message === CHANGED_ELSEWHERE || message === ALREADY_EXISTS) this.held = path;
        const wordCopyError =
          message === CHANGED_ELSEWHERE ? t("wordCopyChanged", { name }) : message === ALREADY_EXISTS ? t("wordCopyForeign", { name }) : message;
        host.setPrefs({ wordCopyError });
      }
    });
    this.#queue = run.catch(() => undefined);
    return run;
  }

  async pickFolder() {
    try {
      const folder = await chooseBackupFolder(t("dialogWordCopyFolder"));
      if (!folder) return;
      this.held = "";
      this.#host.setPrefs({ wordCopyFolder: folder, wordCopyError: "" });
      await this.update();
    } catch (error) {
      this.#host.say(errorMessage(error));
    }
  }
}
