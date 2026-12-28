import type { Chapter, DocumentJson } from "$lib/model";
import { pageText } from "$lib/chapters/page";
import { findPattern, marksOfNew, withCapitalsOf, type FindOptions } from "./findPattern";

type Inline = { type: string; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: Inline[]; [key: string]: unknown };

/** What stands for anything in a line that isn't text (a footnote, a line break), as on the page. */
const OBJECT = String.fromCharCode(0xfffc);

/** A piece's marks to compare: by kind, as they needn't lie in the editor's own order. Two comments stay in theirs. */
const looksOf = (node: Inline) => JSON.stringify([...(node.marks ?? [])].sort((a, b) => Number(a.type > b.type) - Number(a.type < b.type)));

/**
 * One line's words replaced where the pattern finds them, as the page does: a match partly in bold is found too, and
 * what `put` gives for it has the look of its first letter, and the comments and links on any of it (marksOfNew).
 */
function replaceInLine(content: Inline[], pattern: RegExp, put: (found: string) => string): { content: Inline[]; count: number } {
  // The line's text, anything else in it one character, as on the page.
  let text = "";
  const pieces = content.map((node) => {
    const from = text.length;
    text += node.type === "text" ? (node.text ?? "") : OBJECT;
    return { node, from, to: text.length };
  });
  const matches = [...text.matchAll(pattern)].map((match) => ({ from: match.index, to: match.index + match[0].length }));
  if (matches.length === 0) return { content, count: 0 };
  const out: Inline[] = [];
  // Text that looks as the piece before it goes on in it, as the editor keeps it; none at all is left out.
  const add = (node: Inline, value: string) => {
    const before = out.at(-1);
    if (value && before?.type === "text" && looksOf(before) === looksOf(node)) before.text += value;
    else if (value) out.push({ ...node, text: value });
  };
  for (const { node, from, to } of pieces) {
    if (node.type !== "text") {
      out.push(node);
      continue;
    }
    let at = from;
    for (const match of matches.filter((item) => item.from < to && item.to > from)) {
      add(node, text.slice(at, match.from));
      // The new words go in once, where their first letter was.
      if (match.from >= from) {
        const marks = marksOfNew(pieces.filter((piece) => piece.from < match.to && piece.to > match.from).map((piece) => piece.node.marks ?? []));
        add(marks.length > 0 ? { ...node, marks } : node, put(text.slice(match.from, match.to)));
      }
      at = match.to;
    }
    add(node, text.slice(at, to));
  }
  return { content: out, count: matches.length };
}

function replaceInNode(node: Inline, pattern: RegExp, put: (found: string) => string): { node: Inline; count: number } {
  if (!node.content) return { node, count: 0 };
  if (node.content.some((child) => child.type === "text")) {
    const line = replaceInLine(node.content, pattern, put);
    return line.count > 0 ? { node: { ...node, content: line.content }, count: line.count } : { node, count: 0 };
  }
  let count = 0;
  const content = node.content.map((child) => {
    const walked = replaceInNode(child, pattern, put);
    count += walked.count;
    return walked.node;
  });
  return count > 0 ? { node: { ...node, content }, count } : { node, count: 0 };
}

/**
 * A saved chapter's words replaced everywhere, as find matches them (Aa, ab), in its text and its plain
 * copy alike. Its name and part are left as they are.
 */
export function replaceInChapterText(
  chapter: Pick<Chapter, "contentJson" | "plainText">,
  query: string,
  replacement: string,
  options: FindOptions,
): { contentJson: DocumentJson; plainText: string; count: number } {
  const pattern = findPattern(query, options);
  if (!pattern) return { contentJson: chapter.contentJson, plainText: chapter.plainText, count: 0 };
  const put = (found: string) => withCapitalsOf(found, replacement, options);
  const walked = replaceInNode(chapter.contentJson as Inline, pattern, put);
  if (walked.count === 0) return { contentJson: chapter.contentJson, plainText: chapter.plainText, count: 0 };
  return {
    contentJson: walked.node as DocumentJson,
    // Read from the text again, as the page's save does: a footnote between two of the words is nothing in the plain copy.
    plainText: pageText(walked.node.content as Parameters<typeof pageText>[0]),
    count: walked.count,
  };
}
