import { EDITION, type Edition } from "./edition";
import type { UiLanguage } from "./i18n";

/** What Home wishes on a day of Eva's own: the wish itself, and a few words after it, two lines in all on her laptop. */
export type Celebration = Record<UiLanguage, { wish: string; words: string }>;

/*
 * Eva's own days, every year (owner, 24 December): on them Home wishes her well where its few words of encouragement
 * are on other days. Hushed Tales, for the owner's friends, has none. The date of her birthday is never in the code,
 * which is public: it is read from the settings file on her computer (prefs.ts).
 */
const NAME_DAY = "12-24";
const ON_NAME_DAY: Celebration = {
  en: { wish: "Happy name day!", words: "May it bring joy and many lovely words." },
  sl: { wish: "Vse najboljše za god!", words: "Naj vam prinese veliko veselja in lepih besed." },
};
const ON_BIRTHDAY: Celebration = {
  en: { wish: "Happy birthday!", words: "May the year bring many good stories." },
  sl: { wish: "Vse najboljše za rojstni dan!", words: "Naj bo leto polno zdravja in dobrih zgodb." },
};

/** The celebration of the day `at` falls on, by the computer's own calendar, or null on every other day. */
export function celebrationOn(at: number, birthday: string, edition: Edition = EDITION): Celebration | null {
  if (edition !== "pensieve") return null;
  const day = new Date(at);
  const today = `${day.getMonth() + 1}-${day.getDate()}`;
  return today === birthday ? ON_BIRTHDAY : today === NAME_DAY ? ON_NAME_DAY : null;
}
