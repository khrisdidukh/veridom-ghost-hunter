/**
 * Short display form of a hash (REQ-P9.4): first 8 and last 6 characters.
 * Values shorter than 14 characters (for example "genesis") are returned as is.
 */
export function shortHash(h: string): string {
  if (h.length < 14) return h;
  return `${h.slice(0, 8)}…${h.slice(-6)}`;
}
