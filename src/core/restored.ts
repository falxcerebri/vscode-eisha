/**
 * The videos the editor brought back by itself when it started: those open
 * now that were also open when the editor was last closed. A video the user
 * opens is not among them.
 */
export function restoredVideos(openLastTime: readonly string[], openNow: readonly string[]): Set<string> {
  const before = new Set(openLastTime);
  return new Set(openNow.filter((uri) => before.has(uri)));
}

/** Drops the videos that have been closed since; opening one of them again is the user's doing. */
export function stillRestored(restored: ReadonlySet<string>, openNow: readonly string[]): Set<string> {
  return new Set(openNow.filter((uri) => restored.has(uri)));
}
