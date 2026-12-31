import { describe, expect, it } from "vitest";
import type { Writing } from "$lib/model";
import { chapterTitle, firstChapters, firstWritingIn, newWritingChapters } from "./welcome";

describe("the first writing, its language chosen after it was made (IMP-121)", () => {
  const made = (language: "en" | "sl", title: string): Writing => ({
    id: "w",
    title,
    language,
    split: true,
    wordGoal: 0,
    createdAt: "2026-12-29T10:00:00.000Z",
    updatedAt: "2026-12-29T10:00:00.000Z",
    chapters: firstChapters("w", true, title, language),
  });

  it("is told in the other language, its chapters the same ones", () => {
    const before = made("sl", "Brez naslova");
    const after = firstWritingIn(before, "en");
    expect(after).toMatchObject({ id: "w", title: "Untitled", language: "en" });
    expect(after?.chapters.map((chapter) => chapter.title)).toEqual(["Welcome", "Chapter 1"]);
    expect(after?.chapters.map((chapter) => chapter.id)).toEqual(before.chapters.map((chapter) => chapter.id));
    expect(after?.chapters[0].plainText).toContain("Delete this page");
    expect(JSON.stringify(after?.chapters[0].contentJson)).toContain("Delete this page");
    // And back again, as it was.
    const back = after && firstWritingIn(after, "sl");
    expect(back?.chapters.map((chapter) => chapter.plainText)).toEqual(before.chapters.map((chapter) => chapter.plainText));
  });

  it("stays as it is once anything in it is hers, or when it speaks that language already", () => {
    const first = made("sl", "Brez naslova");
    const [welcome, next] = first.chapters;
    expect(firstWritingIn(first, "sl")).toBeNull();
    expect(firstWritingIn({ ...first, title: "Svetilnik" }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome, { ...next, plainText: "Žarek" }] }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome, { ...next, title: "Uvod" }] }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome, { ...next, synopsis: "Kako se začne" }] }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome, { ...next, part: "Prvi del" }] }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [{ ...welcome, plainText: `${welcome.plainText} Moje.` }, next] }, "en")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome] }, "en")).toBeNull();
  });

  it("stays as it is with only a footnote on the empty page, or a comment on the welcome page", () => {
    const first = made("en", "Untitled");
    const [welcome, next] = first.chapters;
    const footnote = { type: "doc", content: [{ type: "paragraph", content: [{ type: "footnote", attrs: { text: "Žarek" } }] }] };
    const comment = JSON.parse(JSON.stringify(welcome.contentJson).replace('"type":"text"', '"type":"text","marks":[{"type":"comment","attrs":{"id":"c"}}]'));
    expect(firstWritingIn(first, "sl")).not.toBeNull();
    expect(firstWritingIn({ ...first, chapters: [welcome, { ...next, contentJson: footnote }] }, "sl")).toBeNull();
    expect(firstWritingIn({ ...first, chapters: [{ ...welcome, contentJson: comment }, next] }, "sl")).toBeNull();
  });
});

describe("a new writing's first chapters", () => {
  it("opens the first writing in chapters on the welcome page, with an empty chapter after it", () => {
    const [welcome, next, ...rest] = firstChapters("writing", true, "Untitled");
    expect(rest).toHaveLength(0);
    expect(welcome).toMatchObject({ title: "Welcome", position: 0, writingId: "writing" });
    expect(welcome.plainText).toContain("Delete this page");
    expect(next).toMatchObject({ title: "Chapter 1", position: 1, plainText: "" });
    expect(welcome.id).not.toBe(next.id);
  });

  it("opens a one-page writing on the welcome page alone, under its title", () => {
    const page = firstChapters("writing", false, "Why I write");
    expect(page).toHaveLength(1);
    expect(page[0].title).toBe("Why I write");
    expect(page[0].plainText).toContain("Erase these lines");
  });

  it("starts any other writing with one empty chapter, or one empty page under its title", () => {
    expect(newWritingChapters("w", true, "Svetilnik", "sl").map((chapter) => chapter.title)).toEqual(["Poglavje 1"]);
    expect(newWritingChapters("w", false, "Why I write").map((chapter) => [chapter.title, chapter.plainText])).toEqual([["Why I write", ""]]);
  });

  it("calls a chapter a chapter, in either language", () => {
    expect(chapterTitle("en", 3)).toBe("Chapter 3");
    expect(chapterTitle("sl", 3)).toBe("Poglavje 3");
  });
});
