import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { AlignmentType, Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import { createChapter, type DocumentJson } from "$lib/model";
import { contentXml, makeOdt } from "../../../tests/browser/fixtures/odt.mjs";
import { blocksToHtml, blocksToMarkdown, blocksToPlain, chaptersToMarkdown, documentToBlocks } from "./document";
import { readOdtFile } from "./odtImport";
import { markdownToChapters, plainTextToChapters } from "./textImport";
import { wordFile, type WordLook } from "./word";
import { readWordFile } from "./wordImport";

const look: WordLook = { font: "Literata", sizePt: 13, pageWidth: "book", runningHead: true };
const text = (value: string) => ({ type: "text", text: value });
const para = (...content: object[]) => ({ type: "paragraph", content });
const item = (words: string, ...inside: object[]) => ({ type: "listItem", content: [para(text(words)), ...inside] });
const numbered = (start: number, ...items: object[]) => ({ type: "orderedList", ...(start === 1 ? {} : { attrs: { start } }), content: items });
const bullets = (...items: object[]) => ({ type: "bulletList", content: items });
const doc = (...content: object[]) => ({ type: "doc", content }) as DocumentJson;
const buffer = (bytes: Uint8Array) => bytes.slice().buffer as ArrayBuffer;

const LISTS = [
  numbered(12, item("junija"), item("julija", numbered(3, item("zjutraj"), item("zvečer"))), item("avgusta")),
  // Another list right under it starts at its own number.
  numbered(1, item("ena"), item("dve")),
  para(text("vmes")),
  bullets(item("prvič", numbered(1, item("a"), item("b"))), item("drugič", numbered(1, item("c")))),
  para(text("12. junija je prišel.")),
];

describe("The number a list starts at (IMP-94)", () => {
  it("is in the Book, HTML, plain text and Markdown", () => {
    const blocks = documentToBlocks(doc(...LISTS));
    expect(blocksToHtml(blocks)).toBe(
      '<ol start="12"><li>junija</li><li>julija<ol start="3"><li>zjutraj</li><li>zvečer</li></ol></li><li>avgusta</li></ol><ol><li>ena</li><li>dve</li></ol><p>vmes</p><ul><li>prvič<ol><li>a</li><li>b</li></ol></li><li>drugič<ol><li>c</li></ol></li></ul><p>12. junija je prišel.</p>',
    );
    expect(blocksToPlain(blocks)).toBe("12. junija\n13. julija\n  3. zjutraj\n  4. zvečer\n14. avgusta\n1. ena\n2. dve\n\nvmes\n\n- prvič\n  1. a\n  2. b\n- drugič\n  1. c\n\n12. junija je prišel.");
    expect(blocksToMarkdown(blocks)).toBe("12. junija\n13. julija\n\n    3. zjutraj\n    4. zvečer\n14. avgusta\n1. ena\n2. dve\n\nvmes\n\n- prvič\n    1. a\n    2. b\n- drugič\n    1. c\n\n12\\. junija je prišel.");
  });

  it("a list inside an item is one in other programs' Markdown too: apart from its words unless it starts at 1, and in as far as its number is wide", () => {
    const markdown = (...content: object[]) => blocksToMarkdown(documentToBlocks(doc(...content)));
    const bare = { type: "listItem", content: [para()] };
    expect(markdown(numbered(99, item("a"), item("b", bullets(item("c"))), item("d", numbered(4, item("e")))))).toBe("99. a\n100. b\n     - c\n101. d\n\n     4. e");
    expect(markdown(numbered(1, item("a", numbered(1, bare, item("b"))), { type: "listItem", content: [para(), numbered(4, item("c"))] }))).toBe("1. a\n\n    1. \n    2. b\n2. \n    4. c");
  });

  it("goes to Markdown and back, and a date at a line's start stays text", () => {
    const chapter = {
      ...createChapter("w", "Prvo", 0),
      contentJson: doc(
        ...LISTS,
        // Lists of another kind right under each other stay apart.
        bullets(item("kruh")),
        numbered(1, item("mleko")),
        para(text("Takrat"), { type: "hardBreak" }, text("1. januarja."), { type: "hardBreak" }, text("2.")),
        { type: "blockquote", content: [para(text("3. maja"))] },
        bullets(item("4. avgusta"), item("5) maja")),
      ),
    };
    const markdown = chaptersToMarkdown("Pod lipo", [chapter]);
    const back = markdownToChapters(markdown, "x");
    expect(back.chapters[0].contentJson).toEqual(chapter.contentJson);
    expect(markdownToChapters("Prišel je\n12. junija zvečer.", "x").chapters[0].contentJson.content).toEqual([para(text("Prišel je"), { type: "hardBreak" }, text("12. junija zvečer."))]);
    expect(markdownToChapters("Kupi:\n1. kruh\n1. mleko", "x").chapters[0].contentJson.content).toEqual([para(text("Kupi:")), numbered(1, item("kruh"), item("mleko"))]);
    // Every item written as 1. is one list, as in other programs.
    expect(markdownToChapters("1. ena\n1. dve\n1. tri", "x").chapters[0].contentJson.content).toEqual([numbered(1, item("ena"), item("dve"), item("tri"))]);
    expect(plainTextToChapters("12. junija je prišel.\n\nNaprej.", "x").chapters[0].contentJson.content).toEqual([para(text("12. junija je prišel.")), para(text("Naprej."))]);
  });

  it("goes to Word and back", async () => {
    const chapter = { ...createChapter("p", "Seznami", 0), contentJson: doc(...LISTS) };
    const bytes = await wordFile({ title: "Reka", split: true, language: "sl", chapters: [chapter] }, look);
    const zip = await JSZip.loadAsync(bytes);
    const numbering = await zip.file("word/numbering.xml")!.async("string");
    expect(numbering).toContain('<w:startOverride w:val="12"/>');
    // Each numbered list inside another has a numbering of its own, or Word would go on counting from the one before.
    // Coming back doesn't show it: lists that share one are told apart on the way in, for files from before 0.5.9.
    const body = await zip.file("word/document.xml")!.async("string");
    const inside = [...body.matchAll(/<w:ilvl w:val="1"\/><w:numId w:val="(\d+)"\/>/g)].map(([, id]) => id);
    const numberings = inside.map((id) => new RegExp(`<w:num w:numId="${id}"[^>]*><w:abstractNumId w:val="(\\d+)"`).exec(numbering)?.[1]);
    expect(numberings).toHaveLength(5);
    expect(new Set(numberings).size).toBe(3);
    const back = await readWordFile(buffer(bytes));
    expect(back.chapters[0].contentJson).toEqual(chapter.contentJson);
  });

  it("holds in a file back from an editor, with a text box or the end of a paragraph deleted with changes tracked", async () => {
    const list = numbered(12, item("junija"), item("julija"));
    const chapter = { ...createChapter("p", "Seznami", 0), contentJson: doc(list, para(text("Naprej."))) };
    const bytes = await wordFile({ title: "Reka", split: true, language: "sl", chapters: [chapter] }, look);
    const boxed = "<w:txbxContent><w:p><w:r><w:t>V okvirju.</w:t></w:r></w:p></w:txbxContent>";
    const added = [
      `<w:p><w:r><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="wps"><w:drawing>${boxed}</w:drawing></mc:Choice><mc:Fallback><w:pict><v:textbox xmlns:v="urn:schemas-microsoft-com:vml">${boxed}</v:textbox></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>`,
      '<w:p><w:pPr><w:rPr><w:del w:id="1" w:author="Urednik" w:date="2026-12-28T10:00:00Z"/></w:rPr></w:pPr><w:r><w:t xml:space="preserve">Dva </w:t></w:r></w:p><w:p><w:r><w:t>v enem.</w:t></w:r></w:p>',
    ];
    for (const more of added) {
      const zip = await JSZip.loadAsync(bytes);
      const xml = await zip.file("word/document.xml")!.async("string");
      const end = xml.lastIndexOf("<w:sectPr");
      zip.file("word/document.xml", xml.slice(0, end) + more + xml.slice(end));
      const back = await readWordFile(await zip.generateAsync({ type: "arraybuffer" }));
      expect(back.chapters[0].contentJson.content?.[0]).toEqual(list);
      expect(JSON.stringify(back.chapters[0].contentJson)).toMatch(/V okvirju\.|Dva .*v enem\./);
    }
  });

  it("is 1 where the page holds one no file can", async () => {
    for (const start of [-3, 1.5, 1234567890123]) {
      const strange = doc(numbered(start, item("ena"), item("dve")));
      expect(blocksToMarkdown(documentToBlocks(strange))).toBe("1. ena\n2. dve");
      const bytes = await wordFile({ title: "Reka", split: true, language: "sl", chapters: [{ ...createChapter("p", "Seznami", 0), contentJson: strange }] }, look);
      expect((await readWordFile(buffer(bytes))).chapters[0].contentJson).toEqual(doc(numbered(1, item("ena"), item("dve"))));
    }
  });

  it("comes back right from a Word copy made before 0.5.9, where all lists shared one numbering", async () => {
    const level = (format: (typeof LevelFormat)[keyof typeof LevelFormat]) => [0, 1].map((at) => ({ level: at, format, text: `%${at + 1}.`, alignment: AlignmentType.LEFT }));
    const line = (words: string, reference: string, at: number, instance: number) => new Paragraph({ children: [new TextRun(words)], numbering: { reference, level: at, instance } });
    const title = (words: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(words)] });
    const old = new Document({
      numbering: { config: [{ reference: "pv-bullets", levels: level(LevelFormat.BULLET) }, { reference: "pv-numbers", levels: level(LevelFormat.DECIMAL) }] },
      sections: [
        {
          children: [
            title("Prvo"),
            line("prvič", "pv-bullets", 0, 0),
            line("a", "pv-numbers", 1, 1),
            line("b", "pv-numbers", 1, 1),
            line("drugič", "pv-bullets", 0, 0),
            line("c", "pv-numbers", 1, 2),
            line("d", "pv-numbers", 1, 2),
            title("Drugo"),
            line("tretjič", "pv-bullets", 0, 0),
            line("e", "pv-numbers", 1, 3),
            line("ena", "pv-numbers", 0, 4),
          ],
        },
      ],
    });
    const back = await readWordFile(buffer(new Uint8Array(await Packer.toArrayBuffer(old))));
    expect(back.chapters.map((chapter) => chapter.contentJson.content)).toEqual([
      [bullets(item("prvič", numbered(1, item("a"), item("b"))), item("drugič", numbered(1, item("c"), item("d"))))],
      [bullets(item("tretjič", numbered(1, item("e")))), numbered(1, item("ena"))],
    ]);
  });

  it("an empty item is left out on the way back from Word, and its list stays one", async () => {
    const chapter = { ...createChapter("p", "Seznami", 0), contentJson: doc(numbered(12, item("junija"), { type: "listItem", content: [para()] }, item("julija"))) };
    const back = await readWordFile(buffer(await wordFile({ title: "Reka", split: true, language: "sl", chapters: [chapter] }, look)));
    expect(back.chapters[0].contentJson).toEqual(doc(numbered(12, item("junija"), item("julija"))));
    // After a list inside too.
    const after = { ...chapter, contentJson: doc(numbered(12, item("junija", numbered(1, item("zjutraj"))), { type: "listItem", content: [para()] }, item("julija"))) };
    const again = await readWordFile(buffer(await wordFile({ title: "Reka", split: true, language: "sl", chapters: [after] }, look)));
    expect(again.chapters[0].contentJson).toEqual(doc(numbered(12, item("junija", numbered(1, item("zjutraj"))), item("julija"))));
  });

  it("a Word list that starts anew only on its inner level goes on with the outer one", async () => {
    const levels = [0, 1].map((level) => ({ level, format: LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: AlignmentType.LEFT }));
    const n = (words: string, instance: number) => new Paragraph({ children: [new TextRun(words)], numbering: { reference: "a", level: 0, instance } });
    const made = await Packer.toArrayBuffer(new Document({ numbering: { config: [{ reference: "a", levels }] }, sections: [{ children: [n("ena", 0), n("dve", 0), n("tri", 1)] }] }));
    const zip = await JSZip.loadAsync(made);
    const xml = await zip.file("word/numbering.xml")!.async("string");
    const last = xml.lastIndexOf('<w:lvlOverride w:ilvl="0">');
    zip.file("word/numbering.xml", `${xml.slice(0, last)}<w:lvlOverride w:ilvl="1">${xml.slice(last + '<w:lvlOverride w:ilvl="0">'.length)}`);
    const back = await readWordFile(await zip.generateAsync({ type: "arraybuffer" }));
    expect(back.chapters[0].contentJson).toEqual(doc(numbered(1, item("ena"), item("dve"), item("tri"))));
  });

  it("comes from another program's Word file, where a list goes on after a paragraph", async () => {
    const levels = (start: number) => [0, 1].map((level) => ({ level, start: level ? 1 : start, format: LevelFormat.DECIMAL, text: `%${level + 1}.`, alignment: AlignmentType.LEFT }));
    const n = (words: string, reference = "a", level = 0, instance = 0) => new Paragraph({ children: [new TextRun(words)], numbering: { reference, level, instance } });
    const document = new Document({
      numbering: { config: [{ reference: "a", levels: levels(5) }, { reference: "b", levels: levels(1) }] },
      sections: [
        {
          children: [
            new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Prvo")] }),
            n("pet"),
            n("šest"),
            n("šest a", "a", 1),
            n("šest b", "a", 1),
            new Paragraph("Vmes."),
            n("sedem"),
            n("sedem a", "a", 1),
            new Table({ rows: [new TableRow({ children: [new TableCell({ children: [n("osem")] })] })] }),
            n("devet"),
            n("ena", "b"),
            n("spet ena", "b", 0, 1),
          ],
        },
      ],
    });
    const back = await readWordFile(buffer(new Uint8Array(await Packer.toArrayBuffer(document))));
    expect(back.chapters[0].contentJson.content).toEqual([
      numbered(5, item("pet"), item("šest", numbered(1, item("šest a"), item("šest b")))),
      para(text("Vmes.")),
      numbered(7, item("sedem", numbered(1, item("sedem a")))),
      para(text("osem")),
      numbered(9, item("devet")),
      numbered(1, item("ena")),
      numbered(1, item("spet ena")),
    ]);
  });

  it("comes from an OpenDocument file", async () => {
    const automatic = `<text:list-style style:name="L3"><text:list-level-style-number text:level="1" text:start-value="12"/><text:list-level-style-number text:level="2"/></text:list-style>`;
    const li = (words: string, inside = "", attrs = "") => `<text:list-item${attrs}><text:p>${words}</text:p>${inside}</text:list-item>`;
    const body = `<text:h text:outline-level="1">Prvo</text:h>
<text:list xml:id="one" text:style-name="L3">${li("junija")}${li("julija", `<text:list>${li("zjutraj")}${li("zvečer")}</text:list>`)}</text:list>
<text:p>Vmes.</text:p>
<text:list text:style-name="L3" text:continue-numbering="true">${li("avgusta")}</text:list>
<text:p>Vmes.</text:p>
<text:list text:style-name="L3">${li("spet")}</text:list>
<text:p>Vmes.</text:p>
<text:list text:continue-list="one" text:style-name="L3">${li("po prvem")}${li("dvajset", "", ' text:start-value="20"')}</text:list>`;
    const back = await readOdtFile(buffer(makeOdt({ content: contentXml(body, automatic) })), "x");
    expect(back.chapters[0].contentJson.content).toEqual([
      numbered(12, item("junija"), item("julija", numbered(1, item("zjutraj"), item("zvečer")))),
      para(text("Vmes.")),
      numbered(14, item("avgusta")),
      para(text("Vmes.")),
      numbered(12, item("spet")),
      para(text("Vmes.")),
      numbered(14, item("po prvem")),
      numbered(20, item("dvajset")),
    ]);
  });
});
