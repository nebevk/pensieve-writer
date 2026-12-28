/**
 * What Find looks for (owner, 13 October), on the page and across projects alike: the words in any case, or
 * with Aa the capitals as typed; with ab whole words only. č, š and ž are never c, s and z. Quotes and dots typed
 * plain find the ones turned as she wrote (smartTyping.ts), and a space any run of spaces, non-breaking ones too.
 * What Replace puts in is here as well, so the page (findMarks.ts) and a saved chapter (find.ts) do the same.
 */

export type FindOptions = { matchCase: boolean; wholeWord: boolean };

const SPECIAL = /[.*+?^${}()|[\]\\]/g;
/** A letter, mark or digit: what a whole word may not run on into. */
const WORD = "[\\p{L}\\p{M}\\p{N}_]";

/** What stands for more than itself in what is looked for. */
const ALIKE: [RegExp, string][] = [
  [/^["“”„‟«»]/, "[\"“”„‟«»]"],
  [/^['’‘‚‛‹›]/, "['’‘‚‛‹›]"],
  [/^(\.{3}|…)/, "(?:\\.{3}|…)"],
  [/^[^\S\n]+/, "[^\\S\\n]+"],
];

/** The words as the body of a pattern, each character itself or one of those like it. */
function bodyOf(words: string): string {
  let body = "";
  for (let rest = words; rest; ) {
    const alike = ALIKE.find(([start]) => start.test(rest));
    const taken = alike ? alike[0].exec(rest)![0] : String.fromCodePoint(rest.codePointAt(0)!);
    body += alike ? alike[1] : taken.replace(SPECIAL, "\\$&");
    rest = rest.slice(taken.length);
  }
  return body;
}

/** The words as a pattern, or null for none: in any case unless `matchCase`; with `wholeWord`, never part of a longer word. */
export function findPattern(query: string, options: FindOptions): RegExp | null {
  const words = query.trim();
  if (!words) return null;
  const body = bodyOf(words);
  return new RegExp(options.wholeWord ? `(?<!${WORD})${body}(?!${WORD})` : body, options.matchCase ? "gu" : "giu");
}

/**
 * What Replace puts in for the words found: with Aa as she typed it, without it with the capitals of what it replaces,
 * as in Word. Words in capitals give capitals ("HIŠA" → "KOČA"), and a first letter that is one gives one, past any
 * quotes ("„Hiša" → "„Koča"; "V" → "Na"). A number takes none ("20 let").
 */
export function withCapitalsOf(found: string, typed: string, options: FindOptions): string {
  // The same words again: their capitals are what she is changing.
  if (options.matchCase || found.toLowerCase() === typed.toLowerCase()) return typed;
  if (/\p{Lu}\p{Lu}/u.test(found) && !/\p{Ll}/u.test(found)) return typed.toUpperCase();
  if (!/^[^\p{L}\p{N}]*\p{Lu}/u.test(found)) return typed;
  return typed.replace(/^[^\p{L}\p{N}]*\p{L}/u, (start) => start.toUpperCase());
}

/** A mark on text: the editor's own, or as a saved chapter holds it. */
type AnyMark = { type: string | { name: string }; attrs?: { readonly [name: string]: unknown } };

/** The marks that sit on words rather than give them their look. */
const ON_WORDS = ["comment", "noteLink", "link"];

/**
 * The marks of what Replace puts in, from those of each piece of text it replaces, in order: the look of the first
 * letter, as in Word, and every comment and link on any of them. Of two links to different places the first stays.
 */
export function marksOfNew<M extends AnyMark>(pieces: readonly (readonly M[])[]): M[] {
  const nameOf = (mark: M) => (typeof mark.type === "string" ? mark.type : mark.type.name);
  const [first = [], ...rest] = pieces;
  const marks = [...first];
  for (const piece of rest) {
    for (const mark of piece) {
      const name = nameOf(mark);
      const has = marks.some((other) => nameOf(other) === name && (name !== "comment" || other.attrs?.id === mark.attrs?.id));
      if (ON_WORDS.includes(name) && !has) marks.push(mark);
    }
  }
  return marks;
}
