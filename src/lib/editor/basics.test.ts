import { describe, expect, it, vi } from "vitest";
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { Basics } from "./basics";
import { UndoSteps } from "./undoSteps";

// TipTap asks which computer it is on, for its keys.
vi.stubGlobal("navigator", { platform: "Win32", userAgent: "Windows" });

const p = (words = "") => ({ type: "paragraph", ...(words ? { content: [{ type: "text", text: words }] } : {}) });

/** An editor with its keys, rules and undo steps, off the page as the tests have none; the cursor at the start of line `at`. */
function page(blocks: object[], at = 0): Editor {
  const editor = new Editor({ element: null, extensions: [Basics, UndoSteps], content: { type: "doc", content: blocks } });
  const { extensionManager } = editor;
  // What TipTap does only once the editor is on a page: its plugins, and what each extension does with a change.
  const own = editor as unknown as { dispatchTransaction: (tr: Transaction) => void };
  own.dispatchTransaction = extensionManager.dispatchTransaction(own.dispatchTransaction.bind(editor));
  editor.view.updateState(editor.state.reconfigure({ plugins: extensionManager.plugins }));
  return caret(editor, at);
}

function caret(editor: Editor, at: number): Editor {
  const starts: number[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.isTextblock) starts.push(pos + 1);
  });
  editor.commands.setTextSelection(starts[at]);
  return editor;
}

function press(editor: Editor, key: "Enter" | "Backspace"): boolean {
  const event = { key, keyCode: key === "Enter" ? 13 : 8 } as KeyboardEvent;
  return editor.state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin, editor.view, event));
}

/** Typed by hand, a key at a time; "\n" is Enter. */
function type(editor: Editor, text: string): Editor {
  for (const char of text) {
    if (char === "\n") {
      press(editor, "Enter");
      continue;
    }
    const { view } = editor;
    const { from, to } = view.state.selection;
    const plain = () => view.state.tr.insertText(char, from, to);
    if (!view.state.plugins.some((plugin) => plugin.props.handleTextInput?.call(plugin, view, from, to, char, plain))) view.dispatch(plain());
  }
  return editor;
}

/** Whether the editor makes something of its own of pasted plain text. */
function takesPlain(text: string): boolean {
  const editor = page([p()]);
  const event = { clipboardData: { getData: (kind: string) => (kind === "text/plain" ? text : "") } } as unknown as ClipboardEvent;
  return editor.state.plugins.some((plugin) => plugin.props.handlePaste?.call(plugin, editor.view, event, editor.state.doc.slice(0)));
}

/** The page's lines, a list's items with their number or bullet in front. */
function look(editor: Editor): string[] {
  const out: string[] = [];
  editor.state.doc.forEach((node) => {
    if (node.isTextblock) out.push(node.textContent);
    else node.forEach((item, _, index) => out.push(`${node.type.name === "orderedList" ? `(${node.attrs.start + index})` : "(•)"} ${item.textContent}`));
  });
  return out;
}

describe("Lists, headings and quotations as she types (IMP-94)", () => {
  it("a date stays as she types it, whatever its day, under a list too", () => {
    expect(look(type(page([p()]), "12. junija je prišel."))).toEqual(["12. junija je prišel."]);
    expect(look(type(page([p("Prej."), p()], 1), "2. maja\n31. decembra"))).toEqual(["Prej.", "2. maja", "31. decembra"]);
    expect(look(type(page([p("junija")]), "12. "))).toEqual(["12. junija"]);
    expect(look(type(page([p()]), "1. kruh\nmleko\n\n3. junija"))).toEqual(["(1) kruh", "(2) mleko", "3. junija", ""]);
    // "1." there begins a list of its own, never the next item of the one above.
    expect(look(type(page([p()]), "1. kruh\nmleko\n\n1. januarja je"))).toEqual(["(1) kruh", "(2) mleko", "(1) januarja je", ""]);
  });

  it("begins with 1. and a space, and goes on with Enter", () => {
    expect(look(type(page([p()]), "1. kruh\nmleko"))).toEqual(["(1) kruh", "(2) mleko", ""]);
    expect(look(type(page([p()]), "- kruh\nmleko"))).toEqual(["(•) kruh", "(•) mleko", ""]);
  });

  it("a scene's number or sign alone on its line stays a line, with the Enter after it", () => {
    for (const sign of ["1.", "*", "-", "+", "#", "##", ">"]) {
      const editor = type(page([p()]), `${sign}\nZjutraj`);
      expect(look(editor)).toEqual([sign, "Zjutraj"]);
      expect(editor.state.doc.child(1).type.name).toBe("paragraph");
    }
  });

  it("a sign and a space begin what they always did", () => {
    const begins = (typed: string) => type(page([p()]), typed).state.doc.child(0);
    expect(["* a", "- a", "+ a", "1. a", "> a", "## a"].map((typed) => begins(typed).type.name)).toEqual(["bulletList", "bulletList", "bulletList", "orderedList", "blockquote", "heading"]);
    expect(begins("## a").attrs.level).toBe(2);
    // The line across the page still comes with Enter too.
    expect(begins("***\n").type.name).toBe("horizontalRule");
  });

  it("Ctrl+Z or Backspace right after gives 1. back as typed, at the end of the page and in its middle", () => {
    const undo = (editor: Editor) => editor.commands.undo();
    const backspace = (editor: Editor) => press(editor, "Backspace");
    for (const below of [[], ["Naprej."]]) {
      for (const back of [undo, backspace]) {
        const editor = type(page([p(), ...below.map(p)]), "1. ");
        expect(look(editor)).toEqual(["(1) ", ...(below.length > 0 ? below : [""])]);
        expect(back(editor)).toBe(true);
        expect(look(editor)).toEqual(["1. ", ...below]);
        expect(look(type(editor, "januarja"))).toEqual(["1. januarja", ...below]);
      }
    }
    // Later on Backspace takes a letter, as ever, and so it does once she has clicked in another line.
    expect(backspace(type(page([p()]), "1. a"))).toBe(false);
    const elsewhere = caret(type(page([p("Prej."), p()], 1), "1. "), 0);
    expect(backspace(elsewhere)).toBe(false);
    expect(look(elsewhere)).toEqual(["Prej.", "(1) ", ""]);
  });

  it("the button takes a list begun by mistake away, and its number typed again stays", () => {
    const editor = page([{ type: "orderedList", attrs: { start: 12 }, content: [{ type: "listItem", content: [p("junija")] }] }, p("Naprej.")]);
    editor.commands.toggleOrderedList();
    expect(look(editor)).toEqual(["junija", "Naprej."]);
    expect(look(type(caret(editor, 0), "12. "))).toEqual(["12. junija", "Naprej."]);
  });

  it("pasted plain text stays as it is", () => {
    expect(["12. junija je prišel.", "A. Novak in njegova hči.", "1. kruh\n2. mleko"].filter(takesPlain)).toEqual([]);
  });
});
