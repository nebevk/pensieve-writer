/** Something Pensieve tells her that isn't about saving. */
export type Notice = { id: number; text: string; stays: boolean };

/** How long one shows: four seconds to notice it, then time to read it, however long it is. */
export function noticeTime(text: string): number {
  return 4000 + text.length * 70;
}

/**
 * What Pensieve tells her that isn't about saving (IMP-102), at the top of the window in every view (NoticeSlips.svelte).
 * Each goes by itself once there was time to read it. One she must act on stays until she closes it or opens a project.
 */
export class Notices {
  list = $state.raw<Notice[]>([]);
  #last = 0;
  // She is in another window, where nobody reads them.
  #away = false;

  /** Said again while it still shows, it is there once, its time begun anew. */
  say(text: string, stays = false) {
    const item = { id: ++this.#last, text, stays };
    this.list = [...this.list.filter((other) => other.text !== text), item];
    if (!this.#away) this.#goes(item);
  }

  /** She left for another window, or is back: what was said meanwhile has its time to be read from then. */
  here(yes: boolean) {
    this.#away = !yes;
    if (yes) for (const item of this.list) this.#goes(item);
  }

  #goes(item: Notice) {
    if (!item.stays) setTimeout(() => this.close(item.id), noticeTime(item.text));
  }

  /** What was said is no longer so: it goes, also one that waits for her while she is in another window. */
  unsay(text: string) {
    this.list = this.list.filter((item) => item.text !== text);
  }

  close(id: number) {
    this.list = this.list.filter((item) => item.id !== id);
  }

  /** She opened a project: what stayed until then is done. */
  projectOpened() {
    this.list = this.list.filter((item) => !item.stays);
  }
}
