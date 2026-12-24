/**
 * What Find looks for (owner, 13 October), on the page and across projects alike: the words in any case, or
 * with Aa the capitals as typed; with ab whole words only. č, š and ž are never c, s and z. Quotes and dots typed
 * plain find the ones turned as she wrote (smartTyping.ts), and a space any run of spaces, non-breaking ones too.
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
