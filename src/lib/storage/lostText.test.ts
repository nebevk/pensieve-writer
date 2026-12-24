import { describe, expect, it } from "vitest";
import { runsIn, takenAway } from "./lostText";

const text = (from: number, to: number) => Array.from({ length: to - from }, (_, index) => `beseda${from + index}`).join(" ");

describe("what a save takes away", () => {
  it("is about one run for each word that went, and none for a chapter left as it was", () => {
    expect(takenAway([`Naslov\n${text(0, 50)}\n${text(50, 60)}`], [`Naslov\n${text(50, 60)}`]).size).toBe(50);
    expect(takenAway([text(0, 50)], [""]).size).toBe(50);
    expect(takenAway([text(0, 50)], [text(0, 50)]).size).toBe(0);
    expect(takenAway([text(0, 50)], [`${text(0, 50)}\nNova vrstica.`]).size).toBe(0);
  });

  it("is little for ordinary writing: a word added, mended or taken out, a paragraph split or joined", () => {
    const before = text(0, 60);
    expect(takenAway([before], [`${before} in še`]).size).toBeLessThanOrEqual(3);
    expect(takenAway([before], [before.replace("beseda30", "besedica")]).size).toBeLessThanOrEqual(3);
    expect(takenAway([before], [before.replace("beseda30 ", "")]).size).toBeLessThanOrEqual(3);
    expect(takenAway([before], [`${text(0, 30)}\n${text(30, 60)}`]).size).toBeLessThanOrEqual(3);
    expect(takenAway([`${text(0, 30)}\n${text(30, 60)}`], [before]).size).toBeLessThanOrEqual(3);
  });

  it("isn't text that only moved, to another place or another chapter", () => {
    expect(takenAway([`${text(0, 50)}\n${text(50, 100)}`], [`${text(50, 100)}\n${text(0, 50)}`]).size).toBe(0);
    expect(takenAway([text(0, 50), text(50, 60)], ["", `${text(50, 60)} ${text(0, 50)}`]).size).toBeLessThanOrEqual(3);
  });

  it("reads a text's runs whatever the spaces between its words", () => {
    expect([...runsIn(["Čez  reko\tje\n\nŽab"])]).toEqual(["Čez reko je", "reko je", "je", "Žab"]);
  });
});
