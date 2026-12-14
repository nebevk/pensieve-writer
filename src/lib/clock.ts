/**
 * Whether less than `ms` has passed since `from`. A clock set back (a laptop's flat battery, ARCH-27) puts `from`
 * in the future: that is due now, never a wait of years. A time that can't be read is due too.
 */
export function waitedLess(from: number, ms: number, now = Date.now()): boolean {
  const passed = now - from;
  return passed >= 0 && passed < ms;
}
