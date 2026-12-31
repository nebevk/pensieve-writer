import { createChapter, type Chapter, type DocumentJson, type Writing } from "$lib/model";
import { translate, type UiLanguage } from "$lib/i18n";

export function welcomePlain(canDelete = true, language: UiLanguage = "en"): string {
  return [
    translate(language, "welcomeFirst"),
    translate(language, "welcomeChapters"),
    translate(language, "welcomeZen"),
    translate(language, canDelete ? "welcomeDelete" : "welcomeErase"),
  ].join("\n");
}

export function welcomeDocument(canDelete = true, language: UiLanguage = "en"): DocumentJson {
  return {
    type: "doc",
    content: welcomePlain(canDelete, language)
      .split("\n")
      .map((text) => ({
        type: "paragraph",
        content: [{ type: "text", text }],
      })),
  };
}

/** Whether a chapter is the welcome page a new book starts with, going by its title in either language. */
export function isWelcomePage(chapter: Pick<Chapter, "title">): boolean {
  const title = chapter.title.trim();
  return (["en", "sl"] as const).some((language) => translate(language, "welcomeTitle") === title);
}

/** The welcome page's title; a one-page writing's page carries the writing's own title. */
export function openingTitle(split: boolean, title: string, language: UiLanguage = "en"): string {
  if (!split) return title || translate(language, "articleTitle");
  return translate(language, "welcomeTitle");
}

/** The title a new chapter starts with, in the writing's language: "Chapter 3", "Poglavje 3". */
export function chapterTitle(language: UiLanguage, n: number): string {
  return translate(language, "defaultChapter", { n });
}

/**
 * What the first writing of a new library starts with: the welcome page, in the interface language,
 * then an empty chapter (a one-page writing is the welcome page alone).
 */
export function firstChapters(writingId: string, split: boolean, title: string, language: UiLanguage = "en"): Chapter[] {
  const now = new Date().toISOString();
  const welcome: Chapter = {
    ...createChapter(writingId, openingTitle(split, title, language), 0, now),
    contentJson: welcomeDocument(split, language),
    plainText: welcomePlain(split, language),
  };
  return split ? [welcome, createChapter(writingId, chapterTitle(language, 1), 1, now)] : [welcome];
}

/**
 * The first writing of a new library in the language chosen, when it was made in the other one, before she could
 * choose (IMP-121): its title, its pages and its spelling. Null when these aren't, to the last mark, as they
 * were made (a footnote or a comment has no words on the page): nothing of hers is ever changed.
 */
export function firstWritingIn(writing: Writing, language: UiLanguage): Writing | null {
  const before: UiLanguage = language === "sl" ? "en" : "sl";
  const made = firstChapters(writing.id, true, translate(before, "untitled"), before);
  const chapters = [...writing.chapters].sort((a, b) => a.position - b.position);
  const untouched =
    writing.split &&
    writing.language === before &&
    writing.title === translate(before, "untitled") &&
    chapters.length === made.length &&
    chapters.every(
      (chapter, index) =>
        chapter.title === made[index].title &&
        !chapter.synopsis &&
        !chapter.part &&
        chapter.plainText === made[index].plainText &&
        JSON.stringify(chapter.contentJson) === JSON.stringify(made[index].contentJson),
    );
  if (!untouched) return null;
  const title = translate(language, "untitled");
  const told = firstChapters(writing.id, true, title, language);
  return {
    ...writing,
    title,
    language,
    chapters: chapters.map((chapter, index) => ({ ...chapter, title: told[index].title, contentJson: told[index].contentJson, plainText: told[index].plainText })),
  };
}

/** What a new writing starts with: one empty chapter, or one empty page titled with the writing's title. */
export function newWritingChapters(writingId: string, split: boolean, title: string, language: UiLanguage = "en"): Chapter[] {
  return [createChapter(writingId, split ? chapterTitle(language, 1) : title, 0)];
}
