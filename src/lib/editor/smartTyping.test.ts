import { describe, expect, it } from "vitest";
import type { WritingLanguage } from "$lib/model";
import { turned } from "./smartTyping";

/** The text as it stands after each of its characters was typed by hand. */
function typed(text: string, language: WritingLanguage = "sl", start = ""): string {
  let page = start;
  for (const char of text) {
    const changes = turned(page, char, language);
    page += char;
    const end = page.length;
    for (const { back, length, text: put } of changes.reverse()) page = page.slice(0, end - back) + put + page.slice(end - back + length);
  }
  return page;
}

describe("quotes as she types", () => {
  it("are „…“ in Slovenian and “…” in English", () => {
    expect(typed('"Kam greš?" je vprašala.')).toBe("„Kam greš?“ je vprašala.");
    expect(typed('Rekel je: "Čez reko." In šel.')).toBe("Rekel je: „Čez reko.“ In šel.");
    expect(typed('"Where to?" she asked. "Home."', "en")).toBe("“Where to?” she asked. “Home.”");
  });

  it("one inside another, in brackets and after a line break", () => {
    expect(typed(`"Rekla je 'pridi' in šla."`)).toBe("„Rekla je ‚pridi‘ in šla.“");
    expect(typed(`"'Pridi,' je rekla."`)).toBe("„‚Pridi,‘ je rekla.“");
    expect(typed(`"She said 'come'."`, "en")).toBe("“She said ‘come’.”");
    expect(typed('("Reka")')).toBe("(„Reka“)");
    expect(typed('"Reka"', "sl", "Prva vrstica\n")).toBe("Prva vrstica\n„Reka“");
    expect(typed('""')).toBe("„“");
  });

  it("an apostrophe stays an apostrophe", () => {
    expect(typed("don't, Eva's, the boys' boat", "en")).toBe("don’t, Eva’s, the boys’ boat");
    expect(typed("O'Brien je prišel, s'mi zdi")).toBe("O’Brien je prišel, s’mi zdi");
  });

  it("close speech broken off with a dash or dots, and open after a dash in the narration", () => {
    expect(typed('"Ampak --" je začela.')).toBe("„Ampak –“ je začela.");
    expect(typed('"But--" she said.', "en")).toBe("“But—” she said.");
    expect(typed('"Ampak..." je začela.')).toBe("„Ampak…“ je začela.");
    expect(typed('Vstala je -- "Pridi!" -- in šla.')).toBe("Vstala je – „Pridi!“ – in šla.");
  });
});

describe("dashes and the ellipsis as she types", () => {
  it("-- between spaces or at the start is –, between words —, as in Word", () => {
    expect(typed("Reka -- široka -- je tekla.")).toBe("Reka – široka – je tekla.");
    expect(typed("-- Kam greš?")).toBe("– Kam greš?");
    expect(typed("The river--wide--ran.", "en")).toBe("The river—wide—ran.");
  });

  it("a hyphen between spaces is a dash once the next word begins; a hyphen in a word stays", () => {
    expect(typed("Reka - široka - je tekla.")).toBe("Reka – široka – je tekla.");
    expect(typed("Reka - ")).toBe("Reka - ");
    expect(typed("slovensko-angleški, 2020-2026, -5")).toBe("slovensko-angleški, 2020-2026, -5");
  });

  it("--- stays, for the line across the page, and an arrow too", () => {
    expect(typed("---")).toBe("---");
    expect(typed("-->")).toBe("-->");
  });

  it("three dots are an ellipsis, and more dots after it stay dots", () => {
    expect(typed("Potem... nič.")).toBe("Potem… nič.");
    expect(typed("Potem....")).toBe("Potem….");
    expect(typed("Konec.")).toBe("Konec.");
  });

  it("nothing else turns", () => {
    const plain = "Čez šumeče žito je priletel čmrlj; 3 + 4 = 7, 50 % (približno)!";
    expect(typed(plain)).toBe(plain);
  });
});
