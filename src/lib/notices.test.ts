import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notices, noticeTime } from "./notices.svelte";

describe("what Pensieve tells her (IMP-102)", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const texts = (notices: Notices) => notices.list.map((item) => item.text);

  it("shows for the time it takes to read, then goes", () => {
    const notices = new Notices();
    const text = "Shranjeno med ideje projekta »Zgodbe ob reki«.";
    notices.say(text);
    vi.advanceTimersByTime(noticeTime(text) - 1);
    expect(texts(notices)).toEqual([text]);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual([]);
    expect(noticeTime(text)).toBeGreaterThan(7000);
    expect(noticeTime("Shranjeno.")).toBeLessThan(5000);
  });

  it("lets each of two be read, the newer under the older", () => {
    const notices = new Notices();
    notices.say("Varnostno kopiranje ni uspelo.");
    vi.advanceTimersByTime(3000);
    notices.say("Teh dokumentov ni bilo mogoče prebrati.");
    expect(texts(notices)).toEqual(["Varnostno kopiranje ni uspelo.", "Teh dokumentov ni bilo mogoče prebrati."]);
    vi.advanceTimersByTime(noticeTime("Varnostno kopiranje ni uspelo.") - 3000);
    expect(texts(notices)).toEqual(["Teh dokumentov ni bilo mogoče prebrati."]);
  });

  it("said again, is there once, for its whole time from then", () => {
    const notices = new Notices();
    notices.say("Najprej izberite besede.");
    vi.advanceTimersByTime(3000);
    notices.say("Najprej izberite besede.");
    expect(texts(notices)).toEqual(["Najprej izberite besede."]);
    vi.advanceTimersByTime(noticeTime("Najprej izberite besede.") - 1);
    expect(texts(notices)).toEqual(["Najprej izberite besede."]);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual([]);
  });

  it("one said while she is in another window has its whole time from when she is back", () => {
    const notices = new Notices();
    const failed = "Varnostno kopiranje ni uspelo. Izberite obstoječo mapo.";
    notices.say("Shranjeno.");
    notices.here(false);
    notices.say(failed);
    vi.advanceTimersByTime(60 * 60_000);
    // The one from before she left had its time.
    expect(texts(notices)).toEqual([failed]);
    notices.here(true);
    vi.advanceTimersByTime(noticeTime(failed) - 1);
    expect(texts(notices)).toEqual([failed]);
    vi.advanceTimersByTime(1);
    expect(texts(notices)).toEqual([]);
    // From then on they go as ever, and one that stays stays through it all.
    notices.say("Tega projekta ni več tam, kjer je bil.", true);
    notices.say("Shranjeno.");
    notices.here(false);
    notices.here(true);
    vi.advanceTimersByTime(60 * 60_000);
    expect(texts(notices)).toEqual(["Tega projekta ni več tam, kjer je bil."]);
  });

  it("one that is no longer so when she is back isn't said any more", () => {
    const notices = new Notices();
    notices.here(false);
    notices.say("Čas za odmor: 5 minut.");
    notices.say("Varnostno kopiranje ni uspelo.");
    notices.unsay("Čas za odmor: 5 minut.");
    notices.here(true);
    expect(texts(notices)).toEqual(["Varnostno kopiranje ni uspelo."]);
  });

  it("one that stays is there until she closes it, or opens a project", () => {
    const notices = new Notices();
    notices.say("Tega projekta ni več tam, kjer je bil.", true);
    vi.advanceTimersByTime(60 * 60_000);
    notices.say("Shranjeno.");
    expect(notices.list.map((item) => item.stays)).toEqual([true, false]);
    notices.close(notices.list[0].id);
    expect(texts(notices)).toEqual(["Shranjeno."]);
    notices.say("Tega projekta ni več tam, kjer je bil.", true);
    notices.projectOpened();
    expect(texts(notices)).toEqual(["Shranjeno."]);
  });
});
