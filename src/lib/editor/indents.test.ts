import { describe, expect, it } from "vitest";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { history, undo } from "@tiptap/pm/history";
import { AllSelection, EditorState, TextSelection, type Transaction } from "@tiptap/pm/state";
import { backspaceIndent, tabBack, tabForward } from "./indents";
import { Indent } from "./marks";

const schema = getSchema([StarterKit.configure({ link: false }), Indent]);
const p = (value = "", attrs = {}) => ({ type: "paragraph", attrs, ...(value ? { content: [{ type: "text", text: value }] } : {}) });
const title = { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Naslov" }] };

/** A page under its title, with the selection in text block `block` from `from` to `to` (in block `end`). */
function page(blocks: object[], block = 1, from = 0, to = from, end = block): EditorState {
  const doc = schema.nodeFromJSON({ type: "doc", content: [title, ...blocks] });
  const starts: number[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) starts.push(pos + 1);
    return !node.isTextblock;
  });
  return EditorState.create({ doc, plugins: [history()], selection: TextSelection.create(doc, starts[block] + from, starts[end] + to) });
}

const run = (state: EditorState, command: (state: EditorState, dispatch: (tr: Transaction) => void) => unknown) => {
  let next = state;
  const handled = command(state, (tr) => (next = state.apply(tr)));
  return { state: next, handled };
};
const tab = (state: EditorState, sink = () => false) => run(state, (at, dispatch) => tabForward(at, dispatch, sink)).state;
const look = (state: EditorState) => {
  const out: string[] = [];
  state.doc.descendants((node) => {
    if (node.isTextblock) out.push(`${node.attrs.firstLine ? "→" : ""}${node.attrs.indent || ""}|${node.textContent}`);
    return !node.isTextblock;
  });
  return out.slice(1);
};

describe("Tab on the page, as in Word", () => {
  it("at a paragraph's start sets its first line in, then the whole paragraph, half an inch at a time", () => {
    let state = tab(page([p("Čez reko.")]));
    expect(look(state)).toEqual(["→|Čez reko."]);
    state = tab(state);
    expect(look(state)).toEqual(["→2|Čez reko."]);
    state = tab(tab(tab(state)));
    expect(look(state)).toEqual(["→6|Čez reko."]);
    expect(look(tab(page([p()])))).toEqual(["→|"]);
  });

  it("is taken back alone by one Ctrl+Z", () => {
    let typed = page([p("")]);
    typed = typed.apply(typed.tr.insertText("Beseda"));
    typed = typed.apply(typed.tr.setSelection(TextSelection.create(typed.doc, typed.selection.from - 6)));
    typed = tab(typed);
    expect(look(typed)).toEqual(["→|Beseda"]);
    expect(look(run(typed, undo).state)).toEqual(["|Beseda"]);
  });

  it("further on in a line is a tab, and takes the place of the words selected in it", () => {
    expect(look(tab(page([p("Ime cena")], 1, 3)))).toEqual(["|Ime\t cena"]);
    expect(look(tab(page([p("Ime cena")], 1, 3, 4)))).toEqual(["|Ime\tcena"]);
  });

  it("sets in every paragraph selected, not the one the selection only reaches", () => {
    expect(look(tab(page([p("Ena"), p("Dve"), p("Tri")], 1, 1, 0, 3)))).toEqual(["2|Ena", "2|Dve", "|Tri"]);
    expect(look(tab(page([p("Ena")], 1, 0, 3)))).toEqual(["2|Ena"]);
    const all = page([p("Ena"), p("Dve")]);
    const state = tab(all.apply(all.tr.setSelection(new AllSelection(all.doc))));
    expect(look(state)).toEqual(["2|Ena", "2|Dve"]);
    expect(state.doc.firstChild?.attrs.indent).toBe(0);
  });

  it("changes nothing on the chapter's title", () => {
    const state = page([p("Ena")], 0, 2);
    expect(tab(state)).toBe(state);
    const start = page([p("Ena")], 0, 0);
    expect(tab(start)).toBe(start);
    expect(run(start, backspaceIndent).handled).toBe(false);
  });

  it("in a list moves the item a level in from its start, and is a tab further on", () => {
    const list = { type: "bulletList", content: ["Ena", "Dve"].map((text) => ({ type: "listItem", content: [p(text)] })) };
    let sunk = 0;
    const sink = () => Boolean((sunk += 1));
    expect(look(tab(page([list], 2, 0), sink))).toEqual(["|Ena", "|Dve"]);
    expect(sunk).toBe(1);
    expect(look(tab(page([list], 2, 3), sink))).toEqual(["|Ena", "|Dve\t"]);
    expect(sunk).toBe(1);
    tab(page([list], 1, 1, 2, 2), sink);
    expect(sunk).toBe(2);
    expect(run(page([list], 2, 0), tabBack).handled).toBe(false);
  });

  it("Backspace at the start takes the first line's indent back, then the paragraph's, then joins as before", () => {
    let state = page([p("Ena"), p("Dve", { firstLine: true, indent: 2 })], 2);
    const seen = [];
    for (let press = 0; press < 3; press += 1) {
      const next = run(state, backspaceIndent);
      seen.push([next.handled, look(next.state)[1]]);
      state = next.state;
    }
    expect(seen).toEqual([
      [true, "2|Dve"],
      [true, "|Dve"],
      [false, "|Dve"],
    ]);
    expect(run(page([p("Dve", { firstLine: true })], 1, 1), backspaceIndent).handled).toBe(false);
  });

  it("Shift+Tab takes a step back, and with none left is the way out of the page", () => {
    let state = page([p("Ena", { firstLine: true, indent: 3 })]);
    const seen = [];
    for (let press = 0; press < 4; press += 1) {
      const next = run(state, tabBack);
      seen.push([next.handled, look(next.state)[0]]);
      state = next.state;
    }
    expect(seen).toEqual([
      [true, "→1|Ena"],
      [true, "→|Ena"],
      [true, "|Ena"],
      [false, "|Ena"],
    ]);
    expect(run(page([p("Ena", { firstLine: true })], 1, 2), tabBack).handled).toBe(false);
  });
});
