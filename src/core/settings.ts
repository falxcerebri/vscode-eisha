import type { PlayerSettings } from './protocol';

export const MIN_SPEED = 0.1;
/** Above 4x the editor's player stops playing sound. */
export const MAX_SPEED = 4;

export const DEFAULT_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function clampSpeed(value: unknown, fallback = 1): number {
  return clamp(value, MIN_SPEED, MAX_SPEED, fallback);
}

/** Sorted, de-duplicated speeds inside the allowed range; the defaults when nothing usable is left. */
export function sanitizeSpeeds(value: unknown): number[] {
  const speeds = Array.isArray(value)
    ? value.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= MIN_SPEED && v <= MAX_SPEED)
    : [];
  const unique = [...new Set(speeds)].sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...DEFAULT_SPEEDS];
}

export interface RawSettings {
  seekStep?: unknown;
  largeSeekStep?: unknown;
  speeds?: unknown;
  autoplay?: unknown;
}

export function sanitizeSettings(raw: RawSettings): PlayerSettings {
  return {
    seekStep: clamp(raw.seekStep, 0.1, 600, 5),
    largeSeekStep: clamp(raw.largeSeekStep, 0.1, 3600, 10),
    speeds: sanitizeSpeeds(raw.speeds),
    autoplay: raw.autoplay !== false,
  };
}

/** The next speed in the list above (`direction` 1) or below (-1) the current one. */
export function stepSpeed(speeds: number[], current: number, direction: 1 | -1): number {
  const epsilon = 0.001;
  if (direction === 1) {
    return speeds.find((s) => s > current + epsilon) ?? current;
  }
  return [...speeds].reverse().find((s) => s < current - epsilon) ?? current;
}
