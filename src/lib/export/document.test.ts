import { describe, expect, it } from "vitest";
import type { DocumentJson } from "$lib/model";
import { blocksToHtml, blocksToMarkdown, blocksToPlain, documentToBlocks } from "./document";

const picture = "data:image/png;base64,iVBORw0KGgo=";
const text = (value: string, marks: object[] = []) => (marks.length ? { type: "text", text: value, marks } : { type: "text", text: value });
const para = (...content: object[]) => ({ type: "paragraph", content });

const chapter: DocumentJson = {
  type: "doc",
  content: [
    para(text("Dear Ana,"), { type: "hardBreak" }, text("the house is yours.")),
    { type: "image", attrs: { src: picture, alt: "The lantern house" } },
    { type: "blockquote", content: [para(text("First line of the letter.")), para(text("Second paragraph."))] },
    {
      type: "orderedList",
      content: [
        { type: "listItem", content: [para(text("Keys")), { type: "bulletList", content: [{ type: "listItem", content: [para(text("brass"))] }] }] },
        { type: "listItem", content: [para(text("Lamp"))] },
      ],
    },
    para(text("A "), text("link", [{ type: "link", attrs: { href: "https://example.com" } }]), text(" and "), text("bad", [{ type: "link", attrs: { href: "javascript:alert(1)" } }])),
    para(text("x"), text("2", [{ type: "superscript" }]), text(" marked", [{ type: "highlight" }]), text(" struck", [{ type: "strike" }])),
    para(text("rdeče", [{ type: "textColor", attrs: { color: "red" } }]), text(" in zeleno", [{ type: "highlight", attrs: { color: "green" } }])),
    para(text("Garamond", [{ type: "font", attrs: { name: "garamond" } }, { type: "fontSize", attrs: { pt: 16 } }])),
    { type: "horizontalRule" },
  ],
};

describe("Book view and text exports", () => {
  const blocks = documentToBlocks(chapter);

  it("keeps what Tab did: a first line set in, and a tab in a line", () => {
    const tabbed = documentToBlocks({ type: "doc", content: [{ type: "paragraph", attrs: { firstLine: true }, content: [text("Čez reko.")] }, para(text("Ime\tcena")), para(text("\tNa začetku"))] });
    expect(blocksToHtml(tabbed)).toBe('<p class="first-line">Čez reko.</p><p>Ime<span style="white-space: pre">\t</span>cena</p><p><span style="white-space: pre">\t</span>Na začetku</p>');
    expect(blocksToPlain(tabbed)).toBe("Čez reko.\n\nIme\tcena\n\n\tNa začetku");
    // At the start of a line a tab would make it code.
    expect(blocksToMarkdown(tabbed)).toBe("Čez reko.\n\nIme\tcena\n\nNa začetku");
  });

  it("keeps pictures, line breaks, quotes, nested lists and links in HTML", () => {
    const html = blocksToHtml(blocks);
    expect(html).toContain("<p>Dear Ana,<br />the house is yours.</p>");
    expect(html).toContain(`<img src="${picture}" alt="The lantern house" />`);
    expect(html).toContain("<blockquote><p>First line of the letter.</p><p>Second paragraph.</p></blockquote>");
    expect(html).toContain("<ol><li>Keys<ul><li>brass</li></ul></li><li>Lamp</li></ol>");
    expect(html).toContain('<a href="https://example.com">link</a>');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("x<sup>2</sup><mark> marked</mark><s> struck</s>");
    // The toolbar's colours (TOOL-5): yellow, every highlight's colour before, stays a plain mark.
    expect(html).toContain('<span style="color: #b3261e">rdeče</span><mark style="background: #cfe8c4"> in zeleno</mark>');
    // A font and size of their own (TOOL-6), the size against the manuscript's usual 12 pt.
    expect(html).toContain('<span style="font-family: var(--pv-font-garamond); font-size: 1.333em">Garamond</span>');
    expect(html).toContain("<hr />");
  });

  it("writes the same things as Markdown", () => {
    const markdown = blocksToMarkdown(blocks);
    expect(markdown).toContain("Dear Ana,\\\nthe house is yours.");
    expect(markdown).toContain(`![The lantern house](${picture})`);
    expect(markdown).toContain("> First line of the letter.\n>\n> Second paragraph.");
    expect(markdown).toContain("1. Keys\n    - brass\n2. Lamp");
    expect(markdown).toContain("[link](https://example.com)");
    expect(markdown).not.toContain("javascript:");
    // Markers hug the words, or Markdown ignores them.
    expect(markdown).toContain(" ~~struck~~");
    expect(markdown).toContain("---");
  });

  it("marks pictures and numbers lists in plain text", () => {
    const plain = blocksToPlain(blocks);
    expect(plain).toContain("Dear Ana,\nthe house is yours.");
    expect(plain).toContain("[Picture: The lantern house]");
    expect(plain).toContain("1. Keys\n  - brass\n2. Lamp");
    expect(plain).toContain("* * *");
  });

  it("numbers footnotes and lists them after the chapter", () => {
    const withNotes = documentToBlocks({
      type: "doc",
      content: [
        para(text("The keys"), { type: "footnote", attrs: { text: "Brass, eleven of them." } }, text(" hung there.")),
        para(text("Č"), { type: "footnote", attrs: { text: "Second note." } }),
      ],
    });
    expect(blocksToHtml(withNotes)).toContain('The keys<sup class="footnote">1</sup> hung there.');
    expect(blocksToHtml(withNotes)).toContain('<ol class="footnotes"><li>Brass, eleven of them.</li><li>Second note.</li></ol>');
    const markdown = blocksToMarkdown(withNotes, "2-");
    expect(markdown).toContain("The keys[^2-1] hung there.");
    expect(markdown).toContain("[^2-1]: Brass, eleven of them.\n[^2-2]: Second note.");
    expect(blocksToPlain(withNotes)).toContain("The keys[1] hung there.");
    expect(blocksToPlain(withNotes)).toContain("[2] Second note.");
  });

  it("leaves out pictures that aren't stored in the book or on the web", () => {
    const html = blocksToHtml(documentToBlocks({ type: "doc", content: [{ type: "image", attrs: { src: "file:///C:/secret.png" } }] }));
    expect(html).toBe("");
  });
});
