import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { history, undo } from "@tiptap/pm/history";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { CommentMark } from "./comments";
import { replaceInChapterText } from "./find";
import { findMatches, putIn } from "./findMarks";
import { findPattern } from "./findPattern";
import { LinkMark } from "./marks";
import { NoteLinkMark } from "./noteLinks";
import { TextLanguage } from "./textLanguage";

const schema = getSchema([StarterKit.configure({ link: false }), CommentMark, NoteLinkMark, LinkMark, TextLanguage]);
const ANY = { matchCase: false, wholeWord: false };
const page = (...lines: object[][]) => schema.nodeFromJSON({ type: "doc", content: lines.map((content) => ({ type: "paragraph", ...(content.length ? { content } : {}) })) });
const text = (value: string, bold = false) => ({ type: "text", text: value, ...(bold ? { marks: [{ type: "bold" }] } : {}) });
const found = (doc: ReturnType<typeof page>, query: string, options = ANY) => findMatches(doc, query, options).map((match) => doc.textBetween(match.from, match.to));

describe("Find on the page", () => {
  it("finds the words in any case, with č apart from c", () => {
    const doc = page([text("Reka je narasla. Ob reki je mlin.")], [text("REKA in čolni, ne colni.")]);
    expect(found(doc, "reka")).toEqual(["Reka", "REKA"]);
    expect(found(doc, "čoln")).toEqual(["čoln"]);
    expect(found(doc, "  reki ")).toEqual(["reki"]);
    expect(found(doc, "  ")).toEqual([]);
  });

  it("matches the capitals as typed with Aa, and whole words only with ab", () => {
    const doc = page([text("Reka, reka, rekač in Rekarjevi.")]);
    expect(found(doc, "Reka", { matchCase: true, wholeWord: false })).toEqual(["Reka", "Reka"]);
    expect(found(doc, "reka", { matchCase: false, wholeWord: true })).toEqual(["Reka", "reka"]);
    expect(found(doc, "Reka", { matchCase: true, wholeWord: true })).toEqual(["Reka"]);
  });

  it("finds words partly in bold, and treats marks in the words as letters", () => {
    const doc = page([text("Stara "), text("hi", true), text("ša ob reki.")]);
    expect(found(doc, "hiša")).toEqual(["hiša"]);
    expect(found(doc, "a ob r")).toEqual(["a ob r"]);
  });

  it("takes the words as they are, signs and all", () => {
    const doc = page([text("Je to (res) 1+1? Da. [[Mlin]]")]);
    expect(found(doc, "(res)")).toEqual(["(res)"]);
    expect(found(doc, "1+1?")).toEqual(["1+1?"]);
    expect(found(doc, "[[mlin]]")).toEqual(["[[Mlin]]"]);
    expect(findPattern("a.b", ANY)?.test("axb")).toBe(false);
    // Typed plain, quotes, dots and spaces find the ones on the page.
    expect(findPattern('"Kam greš?" je', ANY)?.test("„Kam greš?“ je")).toBe(true);
    expect(findPattern("don't", ANY)?.test("don’t")).toBe(true);
    expect(findPattern("don’t", ANY)?.test("don't")).toBe(true);
    expect(findPattern("potem...", ANY)?.test("Potem…")).toBe(true);
    expect(findPattern("potem…", ANY)?.test("Potem...")).toBe(true);
    expect(findPattern("čez reko", ANY)?.test("Čez\u00a0 reko")).toBe(true);
    expect(findPattern("čez reko", ANY)?.test("čez\nreko")).toBe(false);
    expect(findPattern("reka", { matchCase: false, wholeWord: true })?.test("„Reka“")).toBe(true);
  });
});

describe("Replace on the page", () => {
  const marked = (value: string, ...marks: object[]) => ({ type: "text", text: value, marks });
  const comment = (id: string) => ({ type: "comment", attrs: { id, text: "Kdaj?", createdAt: "" } });
  const note = { type: "noteLink", attrs: { noteId: "n", title: "Kolpa" } };
  const web = { type: "link", attrs: { href: "https://kolpa.si" } };
  const english = { type: "textLanguage", attrs: { lang: "en" } };

  /** A line with every match replaced on the page: a saved chapter's must be the same, and one Undo has the old one back. */
  function replaced(line: object[], query: string, typed: string, options = ANY) {
    const doc = page(line);
    let state = EditorState.create({ doc, plugins: [history()] });
    const tr = state.tr;
    for (const match of findMatches(doc, query, options).reverse()) putIn(tr, match, typed, options);
    state = state.apply(tr);
    const now = state.doc;
    const saved = replaceInChapterText({ contentJson: doc.toJSON(), plainText: doc.textContent }, query, typed, options);
    expect(schema.nodeFromJSON(saved.contentJson).toJSON()).toEqual(now.toJSON());
    expect(saved.plainText).toBe(now.textContent);
    undo(state, (back) => (state = state.apply(back)));
    expect(state.doc.toJSON()).toEqual(doc.toJSON());
    return now.toJSON().content[0].content;
  }

  it("gives the new words the capitals of the old, or goes in as typed with Aa", () => {
    expect(replaced([text("Hiša stoji. HIŠA gori. Stara hiša.")], "hiša", "koča")).toEqual([text("Koča stoji. KOČA gori. Stara koča.")]);
    expect(replaced([text("Hiša in HIŠA.")], "Hiša", "koča", { matchCase: true, wholeWord: false })).toEqual([text("koča in HIŠA.")]);
  });

  it("keeps a comment, a note link and a web link on the words, whole or in part", () => {
    for (const mark of [comment("a"), note, web]) {
      expect(replaced([text("Ob "), marked("Kolpi", mark), text(" je mlin.")], "kolpi", "Krki")).toEqual([text("Ob "), marked("Krki", mark), text(" je mlin.")]);
      expect(replaced([marked("Stari mlin", mark), text(" stoji.")], "mlin", "most")).toEqual([marked("Stari most", mark), text(" stoji.")]);
      expect(replaced([text("Mlin "), marked("ob Kolpi", mark), text(".")], "mlin ob kolpi", "most")).toEqual([marked("Most", mark), text(".")]);
    }
  });

  it("keeps every comment, and of the looks the first letter's", () => {
    const line = [text("Stara "), marked("hi", english), marked("ša ob", comment("a")), marked(" reki", { type: "bold" }, comment("b")), text(".")];
    expect(replaced(line, "hiša ob reki", "koča")).toEqual([text("Stara "), marked("koča", comment("a"), comment("b"), english), text(".")]);
  });

  it("takes a comment away with its words when nothing replaces them", () => {
    expect(replaced([text("Stara "), marked("hiša", comment("a")), text(" stoji.")], "hiša", "")).toEqual([text("Stara  stoji.")]);
  });

  it("leaves the cursor after the new words and none selected, so typing on takes nothing away", () => {
    const doc = page([text("Stara hiša.")]);
    const tr = EditorState.create({ doc, selection: TextSelection.create(doc, 7, 11) }).tr;
    expect(putIn(tr, { from: 7, to: 11 }, "gostilna", ANY)).toBe(15);
    expect([tr.selection.from, tr.selection.to]).toEqual([15, 15]);
  });
});
