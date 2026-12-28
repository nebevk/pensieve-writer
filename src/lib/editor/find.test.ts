import { describe, expect, it } from "vitest";
import type { DocumentJson } from "$lib/model";
import { linksTo } from "$lib/chapters/mentions";
import { replaceInChapterText } from "./find";
import { withCapitalsOf } from "./findPattern";

const ANY = { matchCase: false, wholeWord: false };
const text = (value: string, bold = false) => ({ type: "text", text: value, ...(bold ? { marks: [{ type: "bold" }] } : {}) });
const marked = (value: string, ...marks: object[]) => ({ type: "text", text: value, marks });
const comment = (id: string) => ({ type: "comment", attrs: { id, text: "Kdaj?", createdAt: "" } });
const link = (noteId: string) => ({ type: "noteLink", attrs: { noteId, title: "Kolpa" } });
const doc = (...lines: object[][]) => ({ type: "doc", content: lines.map((content) => ({ type: "paragraph", ...(content.length ? { content } : {}) })) }) as DocumentJson;

describe("What Replace puts in", () => {
  it("takes the capitals of the words it replaces, as in Word", () => {
    const put = (found: string, typed: string) => withCapitalsOf(found, typed, ANY);
    expect(["hiša", "Hiša", "HIŠA", "hIŠA"].map((found) => put(found, "koča"))).toEqual(["koča", "Koča", "KOČA", "koča"]);
    expect(["čas", "Čas", "ČAS"].map((found) => put(found, "žeja"))).toEqual(["žeja", "Žeja", "ŽEJA"]);
    expect(["đak", "Đak", "ĐAK"].map((found) => put(found, "šćit"))).toEqual(["šćit", "Šćit", "ŠĆIT"]);
    // A capital she typed stays; of several words the first takes it.
    expect(["hiša", "Hiša", "HIŠA"].map((found) => put(found, "Koča"))).toEqual(["Koča", "Koča", "KOČA"]);
    expect(["Stara Hiša", "STARA HIŠA", "stara Hiša"].map((found) => put(found, "nova koča"))).toEqual(["Nova koča", "NOVA KOČA", "nova koča"]);
  });

  it("looks past quotes, takes one letter for a first letter, and leaves numbers and nothing as they are", () => {
    expect(withCapitalsOf("„Hiša“", "„koča“", ANY)).toBe("„Koča“");
    expect(["V", "v"].map((found) => withCapitalsOf(found, "na", ANY))).toEqual(["Na", "na"]);
    expect(withCapitalsOf("A. B.", "Ana Bizjak", ANY)).toBe("Ana Bizjak");
    expect(withCapitalsOf("Dvajset let", "20 let", ANY)).toBe("20 let");
    expect(withCapitalsOf("3. Hiša", "tretja koča", ANY)).toBe("tretja koča");
    expect(withCapitalsOf("HIŠA", "", ANY)).toBe("");
  });

  it("goes in as typed with Aa, and when only the capitals change", () => {
    expect(withCapitalsOf("HIŠA", "koča", { matchCase: true, wholeWord: false })).toBe("koča");
    expect(["Gospod", "GOSPOD"].map((found) => withCapitalsOf(found, "gospod", ANY))).toEqual(["gospod", "gospod"]);
  });
});

describe("Replace in a saved chapter", () => {
  it("replaces in the text and its plain copy, in any case, č apart from c", () => {
    const next = replaceInChapterText({ contentJson: doc([text("Ana je šla. ANA in Cana.")], [text("Čas za Ano.")]), plainText: "Ana je šla. ANA in Cana.\n\nČas za Ano." }, "ana", "Hana", ANY);
    expect(next.count).toBe(3);
    expect(next.contentJson).toEqual(doc([text("Hana je šla. HANA in CHana.")], [text("Čas za Ano.")]));
    expect(next.plainText).toBe("Hana je šla. HANA in CHana.\n\nČas za Ano.");
  });

  it("finds a word partly in bold, and gives the new one the look of its first letter", () => {
    const next = replaceInChapterText({ contentJson: doc([text("Stara "), text("hi", true), text("ša ob reki.")]), plainText: "Stara hiša ob reki." }, "hiša", "koča", ANY);
    expect(next.contentJson).toEqual(doc([text("Stara "), text("koča", true), text(" ob reki.")]));
    expect(next.plainText).toBe("Stara koča ob reki.");
  });

  it("keeps the comments and links on the words, on the last of them alone too", () => {
    const line = [text("Stara "), marked("hiša", comment("a")), text(" ob "), marked("Kolpi", { type: "bold" }, comment("b"), link("n")), text(".")];
    const replaced = (query: string, typed: string) => replaceInChapterText({ contentJson: doc(line), plainText: "Stara hiša ob Kolpi." }, query, typed, ANY).contentJson;
    expect(replaced("hiša", "koča")).toEqual(doc([line[0], marked("koča", comment("a")), ...line.slice(2)]));
    expect(replaced("ob kolpi", "ob Krki")).toEqual(doc([line[0], line[1], text(" "), marked("ob Krki", comment("b"), link("n")), line[4]]));
    expect(replaced("hiša ob kolpi", "koča")).toEqual(doc([line[0], marked("koča", comment("a"), comment("b"), link("n")), line[4]]));
    // Replaced by nothing, the words take them along, as when she deletes them.
    expect(replaced("hiša", "")).toEqual(doc([text("Stara  ob "), ...line.slice(3)]));
  });

  it("keeps the first of two links, and a linked passage one passage", () => {
    const two = replaceInChapterText({ contentJson: doc([marked("Ana", link("a")), text(" in "), marked("Jan", link("b"))]), plainText: "Ana in Jan" }, "ana in jan", "Oba", ANY).contentJson;
    expect(two).toEqual(doc([marked("Oba", link("a"))]));
    const passage = replaceInChapterText({ contentJson: doc([marked("stara hiša ob Kolpi", link("n"))]), plainText: "stara hiša ob Kolpi" }, "hiša", "koča", ANY).contentJson;
    expect(linksTo(passage, "n")).toBe(1);
  });

  it("counts a linked passage once whatever order its marks come in", () => {
    const line = [marked("stara ", comment("a")), marked("hiša ob Kolpi", link("n"), comment("a"))];
    const next = replaceInChapterText({ contentJson: doc(line), plainText: "stara hiša ob Kolpi" }, "stara hiša", "koča", ANY).contentJson as DocumentJson & { content: { content: unknown[] }[] };
    expect(next.content[0].content).toHaveLength(1);
    expect(linksTo(next, "n")).toBe(1);
  });

  it("changes the plain copy only where the text changes, past a footnote too", () => {
    const line = [text("Stara"), { type: "footnote", attrs: { text: "Iz leta 1912." } }, text(" hiša, stara hiša.")];
    const next = replaceInChapterText({ contentJson: doc(line), plainText: "Stara hiša, stara hiša." }, "stara hiša", "koča", ANY);
    expect(next).toEqual({ contentJson: doc([line[0], line[1], text(" hiša, koča.")]), plainText: "Stara hiša, koča.", count: 1 });
  });

  it("gives a stem's capitals through all its endings", () => {
    const line = "Hiša, hiše, HIŠO, v Hiši.";
    expect(replaceInChapterText({ contentJson: doc([text(line)]), plainText: line }, "hiš", "koč", ANY).contentJson).toEqual(doc([text("Koča, koče, KOČO, v Koči.")]));
  });

  it("keeps Aa and ab, and takes the new words as they are, $ and all", () => {
    const chapter = { contentJson: doc([text("Reka, reka in rekač.")]), plainText: "Reka, reka in rekač." };
    expect(replaceInChapterText(chapter, "reka", "potok", { matchCase: true, wholeWord: true }).plainText).toBe("Reka, potok in rekač.");
    expect(replaceInChapterText(chapter, "reka", "$&$1", { matchCase: false, wholeWord: true }).plainText).toBe("$&$1, $&$1 in rekač.");
  });

  it("leaves a chapter without the words as it was, and a line emptied empty", () => {
    const chapter = { contentJson: doc([text("Brez.")]), plainText: "Brez." };
    expect(replaceInChapterText(chapter, "reka", "potok", ANY)).toEqual({ ...chapter, count: 0 });
    expect(replaceInChapterText({ contentJson: doc([text("reka")]), plainText: "reka" }, "reka", "", ANY).contentJson).toEqual({ type: "doc", content: [{ type: "paragraph", content: [] }] });
  });
});
