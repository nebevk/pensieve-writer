import type { Node as ProseNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { isLeadLine } from "$lib/chapters/page";

/*
 * Tab on the page, as in Word (owner, 24 December): at a paragraph's start it sets the first line in, then the whole
 * paragraph; Backspace there takes that back, and Shift+Tab a step of it; further on in a line it is a tab. The
 * indents are the paragraph's own (Indent in marks.ts), so they carry on with Enter and go into the Word copy.
 */

/** The toolbar's indent steps in Word's half inch, and the most a paragraph can have. */
const TAB_STEPS = 2;
const MOST_STEPS = 6;

type Dispatch = ((tr: Transaction) => void) | undefined;
type Indents = { firstLine: boolean; indent: number };
type Change = (indents: Indents) => Indents | null;

const indentsOf = (node: ProseNode): Indents => ({ firstLine: node.attrs.firstLine === true, indent: Number(node.attrs.indent ?? 0) || 0 });

const further: Change = ({ firstLine, indent }) =>
  !firstLine ? { firstLine: true, indent } : indent < MOST_STEPS ? { firstLine, indent: Math.min(MOST_STEPS, indent + TAB_STEPS) } : null;
const wider: Change = ({ firstLine, indent }) => (indent < MOST_STEPS ? { firstLine, indent: Math.min(MOST_STEPS, indent + TAB_STEPS) } : null);
const back: Change = ({ firstLine, indent }) =>
  indent > 0 ? { firstLine, indent: Math.max(0, indent - TAB_STEPS) } : firstLine ? { firstLine: false, indent } : null;
/** Backspace: the first line's indent goes first, as in Word. */
const erased: Change = ({ firstLine, indent }) => (firstLine ? { firstLine: false, indent } : back({ firstLine, indent }));

const isLead = (state: EditorState, pos: number) => isLeadLine(state.doc, state.doc.resolve(pos).index(0));

/** The paragraphs and headings the selection is in, without the page's title and part lines or anything in a list. */
function paragraphsIn(state: EditorState): { node: ProseNode; pos: number }[] {
  const { from, to, empty } = state.selection;
  const found: { node: ProseNode; pos: number }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === "listItem") return false;
    if (!node.isTextblock) return true;
    // A selection that only reaches the next paragraph's start doesn't take it in.
    const touched = empty || from === to || !(to === pos + 1 && from < pos);
    if (touched && (node.type.name === "paragraph" || node.type.name === "heading") && !isLead(state, pos)) found.push({ node, pos });
    return false;
  });
  return found;
}

/** Changes the indents of the paragraphs selected, as one step of undo of its own; false when there is nothing to change. */
function indent(state: EditorState, dispatch: Dispatch, change: Change): boolean {
  const tr = state.tr;
  for (const { node, pos } of paragraphsIn(state)) {
    const next = change(indentsOf(node));
    if (next) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...next });
  }
  if (!tr.docChanged) return false;
  // A font picked for the words to come stays picked.
  if (state.storedMarks) tr.setStoredMarks(state.storedMarks);
  dispatch?.(closeHistory(tr).scrollIntoView());
  return true;
}

/** Whether the selection takes in whole paragraphs: more than one, or all the text of one. */
function takesWhole(state: EditorState): boolean {
  const { $from, $to, empty } = state.selection;
  if (empty) return false;
  return !$from.sameParent($to) || ($from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size);
}

const inList = (state: EditorState) => {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) if ($from.node(depth).type.name === "listItem") return true;
  return false;
};

/** Tab. In a list it moves the item a level in with `sink`, from the item's start or with whole items selected. */
export function tabForward(state: EditorState, dispatch: Dispatch, sink: () => boolean): void {
  const { selection } = state;
  const { $from, empty } = selection;
  if (selection instanceof NodeSelection || !$from.parent.isTextblock) {
    // A picture: nothing to set in. Everything selected (Ctrl+A) has no paragraph of its own round it.
    if (!(selection instanceof NodeSelection)) indent(state, dispatch, wider);
    return;
  }
  const whole = takesWhole(state);
  if (inList(state) && (whole || (empty && $from.parentOffset === 0))) {
    sink();
    return;
  }
  if (whole) {
    indent(state, dispatch, wider);
    return;
  }
  if ($from.depth >= 1 && isLead(state, $from.before(1))) return;
  if (empty && $from.parentOffset === 0 && $from.parent.type.name !== "codeBlock") {
    indent(state, dispatch, further);
    return;
  }
  dispatch?.(state.tr.insertText("\t").scrollIntoView());
}

/** Shift+Tab takes a step of indent back at a paragraph's start; false where there is none: the way out of the page. */
export function tabBack(state: EditorState, dispatch: Dispatch): boolean {
  if (state.selection instanceof NodeSelection || inList(state)) return false;
  if (state.selection.empty && state.selection.$from.parentOffset > 0) return false;
  return indent(state, dispatch, back);
}

/** Backspace at the start of an indented paragraph takes the indent back, before it joins the paragraph above. */
export function backspaceIndent(state: EditorState, dispatch: Dispatch): boolean {
  const { empty, $from } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parentOffset > 0 || inList(state)) return false;
  return indent(state, dispatch, erased);
}
