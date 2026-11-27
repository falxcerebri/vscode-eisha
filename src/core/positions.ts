/** Remembered playback positions, newest last, keyed by the file's URI. */
export interface StoredPosition {
  key: string;
  time: number;
}

export const MAX_POSITIONS = 300;

/** Nothing is gained by resuming this close to either end. */
const EDGE_SECONDS = 5;

export function rememberPosition(
  list: StoredPosition[],
  key: string,
  time: number,
  duration: number,
): StoredPosition[] {
  const others = list.filter((entry) => entry.key !== key);
  const worthKeeping = time > EDGE_SECONDS && (!(duration > 0) || time < duration - EDGE_SECONDS);
  if (!worthKeeping) {
    return others;
  }
  return [...others, { key, time }].slice(-MAX_POSITIONS);
}

export function recallPosition(list: StoredPosition[], key: string): number {
  return list.find((entry) => entry.key === key)?.time ?? 0;
}
