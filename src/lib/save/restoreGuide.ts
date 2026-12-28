import { countWords } from "$lib/editor/counts";
import type { Shelf } from "$lib/model";
import type { BackupContent } from "$lib/storage/backupFile";
import { missingItems, writingText } from "$lib/storage/restore";

/** One backup of the open project in the backup folder, as backup.rs lists it. */
export type BackupEntry = { path: string; savedAt: string; bytes: number };

/** When a backup was saved, from the time in its name (2026-10-20T09-30-00.000Z), as an ISO time. */
export function savedFromName(saved: string): string {
  return saved.replace(/T(\d\d)-(\d\d)-(\d\d)/, "T$1:$2:$3");
}

/**
 * A writing in a backup, beside the project as it is now: what a restore would do to it.
 * `now` is its words in the project, or null when the project hasn't it (it comes back as a writing of its own).
 */
export type BackupRow = {
  id: string;
  title: string;
  then: number;
  now: number | null;
  /** Reads the same in the project now, word for word, not only as many words. */
  same: boolean;
  /** In the project's Deleted folder now: the restore puts it back on the shelf. */
  inDeleted: boolean;
};

/**
 * What a backup holds, writing by writing, against the project as it is now, and the notes and to-dos it would add.
 * `open` is the writing on the page with its words as they are there, newer than the shelf's last save. `texts` is
 * each writing's text in the project now (writingText); one that isn't there counts as different.
 */
export function backupRows(
  backup: BackupContent,
  shelf: Shelf | null,
  noteIds: string[],
  taskIds: string[],
  open: { id: string; words: number } | null = null,
  texts: Map<string, string> = new Map(),
): { rows: BackupRow[]; notes: number; tasks: number } {
  // A backup of another project comes in beside this one's writings, each as a writing of its own.
  const same = backup.format === 1 || backup.projectId === (shelf?.projectId ?? "");
  const outlines = new Map((same ? (shelf?.writings ?? []) : []).map((item) => [item.id, item]));
  const rows = backup.writings.map((writing) => {
    const outline = outlines.get(writing.id);
    const chapters = [...writing.chapters].sort((a, b) => a.position - b.position).map((chapter) => ({ title: chapter.title, part: chapter.part, plainText: chapter.plainText ?? "" }));
    return {
      id: writing.id,
      title: writing.title,
      then: writing.chapters.reduce((sum, chapter) => sum + countWords(chapter.plainText ?? ""), 0),
      now: !outline ? null : open?.id === writing.id ? open.words : outline.chapters.reduce((sum, chapter) => sum + chapter.words, 0),
      same: !!outline && texts.get(writing.id) === writingText(chapters),
      inDeleted: !!outline?.deletedAt && !writing.deletedAt,
    };
  });
  return { rows, notes: missingItems(backup.notes, noteIds).length, tasks: missingItems(backup.tasks, taskIds).length };
}

/**
 * The writings ticked to start with: those the restore would change (other words, not in the project, or in
 * Deleted); when none would, every one, so a restore she asked for still does something.
 */
export function changedRows(rows: BackupRow[]): string[] {
  const changed = rows.filter((row) => !row.same || row.inDeleted).map((row) => row.id);
  return changed.length > 0 ? changed : rows.map((row) => row.id);
}

/** The backup with only the writings she ticked; its notes and to-dos the project lacks come back either way. */
export function onlyChosen(backup: BackupContent, chosen: string[]): BackupContent {
  const keep = new Set(chosen);
  // With none ticked, the library's folders stay as they are too.
  return { ...backup, writings: backup.writings.filter((writing) => keep.has(writing.id)), folders: keep.size > 0 ? backup.folders : [] };
}
