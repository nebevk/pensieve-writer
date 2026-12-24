/*
 * How much of her text a save takes away (ARCH-32), so that writing done and wiped within the hour is kept as an
 * earlier version first. Text is compared by its paragraphs, and only those that changed by their words, so a
 * save of a long chapter with one line edited costs next to nothing.
 */

const paragraphsOf = (text: string) => text.split(/\n+/).filter((line) => line.trim() !== "");

/** A paragraph as runs of three words, one starting at each word: where its words stand, not only which they are. */
function addRuns(paragraph: string, runs: Set<string>): void {
  const words = paragraph.split(/\s+/).filter(Boolean);
  words.forEach((_, at) => runs.add(words.slice(at, at + 3).join(" ")));
}

/** Every run of words in these texts. */
export function runsIn(texts: string[]): Set<string> {
  const runs = new Set<string>();
  for (const text of texts) for (const paragraph of paragraphsOf(text)) addRuns(paragraph, runs);
  return runs;
}

/**
 * The runs of words that `before` had and `after` no longer has, about one for each word that went. Text moved to
 * another paragraph or chapter of `after` is still there, and a word added or mended takes away only a few.
 */
export function takenAway(before: string[], after: string[]): Set<string> {
  const now = new Set(after.flatMap(paragraphsOf));
  const then = new Set(before.flatMap(paragraphsOf));
  const gone = new Set<string>();
  for (const paragraph of then) if (!now.has(paragraph)) addRuns(paragraph, gone);
  if (gone.size === 0) return gone;
  const made = new Set<string>();
  for (const paragraph of now) if (!then.has(paragraph)) addRuns(paragraph, made);
  for (const run of made) gone.delete(run);
  return gone;
}
