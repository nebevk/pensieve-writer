import type { MammothDocument } from "mammoth";
import { elementsOf, parseXml, type XmlElement } from "./xml";
import { unzip } from "./zip";

/**
 * Puts on a Word file's numbered paragraphs the number Word shows in front of them, which mammoth leaves out (IMP-94):
 * of a list that starts at 12, or goes on after a paragraph. The file is read again for it only when it has a numbered
 * list; should the two readings not agree, or the number be only in the paragraphs' style, its lists number from 1.
 */
export async function numberLists(document: MammothDocument, data: ArrayBuffer): Promise<void> {
  const paragraphs = (document.children ?? []).filter((item) => item.type === "paragraph");
  if (!paragraphs.some((item) => item.numbering?.isOrdered)) return;
  const numbers = await shownNumbers(data).catch(() => []);
  if (numbers.length !== paragraphs.length) return;
  paragraphs.forEach((item, index) => {
    // The paragraphs of a list share mammoth's object; each gets its own.
    if (item.numbering?.isOrdered) item.numbering = { ...item.numbering, number: numbers[index] };
  });
}

/** The element at the end of a path of names under `element`, and its w:val: value(paragraph, "w:pPr", "w:numPr", "w:numId"). */
const under = (element: XmlElement | undefined, ...path: string[]) =>
  path.reduce<XmlElement | undefined>((from, name) => from && elementsOf(from).find((child) => child.name === name), element);
const value = (element: XmlElement | undefined, ...path: string[]) => under(element, ...path)?.attrs["w:val"];

/** The number of each paragraph outside tables, in the file's order; undefined for one with none. */
async function shownNumbers(data: ArrayBuffer): Promise<(number | undefined)[]> {
  const files = unzip(data);
  const read = async (name: string) => {
    const file = files.get(name);
    return file ? elementsOf(parseXml(new TextDecoder().decode(await file())))[0] : undefined;
  };
  const numbering = await read("word/numbering.xml");
  const body = under(await read("word/document.xml"), "w:body");
  if (!numbering || !body) return [];

  // Where each level of a numbering starts, by "numbering level"; and the lists of each, with starts of their own.
  const starts = new Map<string, number>();
  const lists = new Map<string, { numbering: string; starts: Map<number, number> }>();
  for (const element of elementsOf(numbering)) {
    if (element.name === "w:abstractNum") {
      const id = element.attrs["w:abstractNumId"];
      for (const level of elementsOf(element)) if (level.name === "w:lvl") starts.set(`${id} ${level.attrs["w:ilvl"]}`, Number(value(level, "w:start") ?? 1));
    } else if (element.name === "w:num") {
      const own = new Map<number, number>();
      for (const change of elementsOf(element)) {
        // A start in a level's changed look (w:lvl) isn't one: Word passes over it.
        const start = value(change, "w:startOverride");
        if (start !== undefined) own.set(Number(change.attrs["w:ilvl"]), Number(start));
      }
      lists.set(element.attrs["w:numId"], { numbering: value(element, "w:abstractNumId") ?? "", starts: own });
    }
  }

  // Counted as Word does: the lists of one numbering go on from each other, but for a start of their own, used once.
  const counts = new Map<string, number[]>();
  const met = new Set<string>();
  const next = (id = "", level: number): number | undefined => {
    const list = lists.get(id);
    if (!list) return undefined;
    const count = counts.get(list.numbering) ?? [];
    counts.set(list.numbering, count);
    // One with a start of its own begins anew where it is first met, inside another too: in Pensieve's files from
    // before 0.5.9 all lists share a numbering, and each has a start only for the outermost level.
    if (list.starts.has(0) && !met.has(id)) count.length = Math.min(count.length, level);
    met.add(id);
    count[level] = list.starts.get(level) ?? (count[level] === undefined ? (starts.get(`${list.numbering} ${level}`) ?? 1) : count[level] + 1);
    list.starts.delete(level);
    // The levels inside it start over.
    count.length = level + 1;
    return count[level];
  };

  const out: (number | undefined)[] = [];
  const walk = (holder: XmlElement, inTable: boolean) => {
    for (const element of elementsOf(holder)) {
      // A text box is written twice, for newer programs and older ones; mammoth reads the second.
      if (element.name === "mc:Choice") continue;
      if (element.name === "w:p") {
        const properties = under(element, "w:pPr");
        // With changes tracked, a paragraph whose end was deleted goes into the next one.
        if (under(properties, "w:rPr", "w:del")) continue;
        const number = next(value(properties, "w:numPr", "w:numId"), Number(value(properties, "w:numPr", "w:ilvl") ?? 0));
        if (!inTable) out.push(number);
      }
      walk(element, inTable || element.name === "w:tbl");
    }
  };
  walk(body, false);
  return out;
}
