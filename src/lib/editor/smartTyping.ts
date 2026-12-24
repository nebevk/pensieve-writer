import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import type { WritingLanguage } from "$lib/model";

/*
 * Quotes, dashes and the ellipsis as she types, as in Word (owner, 24 December): „…“ in Slovenian and “…” in English,
 * by the language of the text she is in; -- and a hyphen between spaces a dash, and three dots an ellipsis. Only a
 * character typed by hand turns; pasted text stays as it is. As in Word, Ctrl+Z right after takes only the turning back.
 */

/** Text to put in place of `length` characters, which begin `back` characters before the cursor. */
export type Turned = { back: number; length: number; text: string };

const QUOTES: Record<WritingLanguage, Record<string, [open: string, close: string]>> = {
  sl: { '"': ["„", "“"], "'": ["‚", "‘"] },
  en: { '"': ["“", "”"], "'": ["‘", "’"] },
};
const APOSTROPHE = "’";

function quoteFor(before: string, typed: string, language: WritingLanguage): string {
  const [open, close] = QUOTES[language][typed];
  const last = before.at(-1) ?? "";
  if (!last || /[\s([{]/.test(last)) return open;
  // A quote inside another opens right after it; two of a kind side by side are an empty pair.
  if (last === open) return close;
  if (Object.values(QUOTES[language]).some(([other]) => other === last)) return open;
  const unclosed = before.lastIndexOf(open) > before.lastIndexOf(close);
  // After a dash: speech broken off („Ampak –“) closes, anything else opens.
  if (/[-–—]/.test(last)) return unclosed ? close : open;
  return typed === "'" && !unclosed ? APOSTROPHE : close;
}

/** What the character just typed turns, given its paragraph's text before it: nothing for almost every key. */
export function turned(before: string, typed: string, language: WritingLanguage): Turned[] {
  const out: Turned[] = [];
  let text = before;
  // -- becomes a dash with the next character, so --- can still be the line across the page: long between two words,
  // as in Word, and otherwise the shorter one.
  const dashes = /[->]/.test(typed) ? null : /(^|[^-])--$/.exec(before);
  if (dashes) {
    const dash = !dashes[1] || /[\s([{„“‚‘]/.test(dashes[1]) ? "–" : "—";
    out.push({ back: 3, length: 2, text: dash });
    text = before.slice(0, -2) + dash;
  } else if (/[^\s-]/.test(typed) && /\S - $/.test(before)) {
    out.push({ back: 3, length: 1, text: "–" });
  }
  if (typed === "." && /(^|[^.])\.\.$/.test(before)) out.push({ back: 3, length: 3, text: "…" });
  if (typed in QUOTES.en) out.push({ back: 1, length: 1, text: quoteFor(text, typed, language) });
  return out;
}

const leafText = (node: ProseNode) => (node.type.name === "hardBreak" ? "\n" : "\ufffc");

export const SmartTyping = Extension.create<{ isOn: () => boolean; language: () => WritingLanguage }>({
  name: "smartTyping",
  // Before the editor's own rules for typed text.
  priority: 900,

  addOptions() {
    return { isOn: () => true, language: () => "en" };
  },

  addProseMirrorPlugins() {
    const { isOn, language } = this.options;
    const { storage } = this.editor;
    return [
      new Plugin({
        key: new PluginKey("smartTyping"),
        props: {
          handleTextInput(view, from, _to, typed, plain) {
            if (typed.length !== 1 || view.composing || !isOn()) return false;
            const $from = view.state.doc.resolve(from);
            const { parent, parentOffset } = $from;
            const isQuote = typed in QUOTES.en;
            // Only a quote looks at more of its paragraph than the last few characters: this runs on every key.
            const before = parent.textBetween(isQuote ? 0 : Math.max(0, parentOffset - 4), parentOffset, "", leafText);
            const marks = view.state.storedMarks ?? $from.marks();
            const lang = marks.find((mark) => mark.type.name === "textLanguage")?.attrs.lang ?? language();
            const changes = turned(before, typed, lang === "sl" ? "sl" : "en");
            if (changes.length === 0 || parent.type.spec.code || marks.some((mark) => mark.type.spec.code)) return false;
            // The character as typed first, then what it turns into as a step of undo of its own.
            view.dispatch(plain());
            const at = view.state.selection.from;
            const tr = closeHistory(view.state.tr);
            for (const change of changes.reverse()) tr.insertText(change.text, at - change.back, at - change.back + change.length);
            view.dispatch(tr);
            const undoSteps = (storage as { undoSteps?: { wordEnded: boolean } }).undoSteps;
            if (undoSteps) undoSteps.wordEnded = true;
            return true;
          },
        },
      }),
    ];
  },
});
