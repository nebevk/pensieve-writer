import { describe, expect, it, vi } from "vitest";
import hushedApp from "../../src-tauri/tauri.hushed.conf.json";
import pensieveApp from "../../src-tauri/tauri.conf.json";
import { firstLanguage, named } from "./edition";
import { translate, uiKeys } from "./i18n";

describe("the language of a first start (IMP-121)", () => {
  it("is Slovenian in Pensieve and English in Hushed Tales", () => {
    expect(firstLanguage("pensieve")).toBe("sl");
    expect(firstLanguage("hushed")).toBe("en");
  });

  it("is never Windows' own", () => {
    for (const windows of ["sl-SI", "en-US", "de-DE"]) {
      vi.stubGlobal("navigator", { language: windows, languages: [windows] });
      expect([firstLanguage("pensieve"), firstLanguage("hushed")], windows).toEqual(["sl", "en"]);
    }
    vi.unstubAllGlobals();
  });
});

describe("the window of each edition", () => {
  // Tauri takes Hushed Tales' list of windows whole, in place of Pensieve's, so what is set in one is set in both.
  it("is the same but for its title, and no larger than the screen has room for (IMP-107)", () => {
    expect(hushedApp.app.windows).toEqual(pensieveApp.app.windows.map((window) => ({ ...window, title: "Hushed Tales" })));
    expect(pensieveApp.app.windows).toMatchObject([{ center: true, preventOverflow: true }]);
  });
});

describe("the app's name in each edition (IMP-29)", () => {
  it("Pensieve's texts are as written", () => {
    const text = "A copy is kept in Pensieve's own folder.";
    expect(named(text, "en", "pensieve")).toBe(text);
    expect(named("zunaj Pensieva", "sl", "pensieve")).toBe("zunaj Pensieva");
  });

  it("Hushed Tales takes its name, its possessive as it ends, and in Slovenian a phrase where Pensieve took an ending", () => {
    expect(named("A copy is kept in Pensieve's own folder, and Pensieve offers it back.", "en", "hushed")).toBe(
      "A copy is kept in Hushed Tales' own folder, and Hushed Tales offers it back.",
    );
    expect(named("»Roman.docx« je bila spremenjena zunaj Pensieva.", "sl", "hushed")).toBe("»Roman.docx« je bila spremenjena zunaj aplikacije Hushed Tales.");
    expect(named("Varne so v mapi Pensieva in Pensieve vam jih ponudi nazaj.", "sl", "hushed")).toBe(
      "Varne so v mapi aplikacije Hushed Tales in Hushed Tales vam jih ponudi nazaj.",
    );
    // The project file's own name, pensieve.db, stays: both apps read it.
    expect(named("That folder already contains a pensieve.db file", "en", "hushed")).toBe("That folder already contains a pensieve.db file");
  });

  it("no text of the interface says Pensieve in Hushed Tales, in either language", () => {
    for (const language of ["en", "sl"] as const) {
      const left = uiKeys.filter((key) => named(translate(language, key), language, "hushed").includes("Pensiev"));
      expect(left, language).toEqual([]);
    }
  });
});
