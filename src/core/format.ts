/** `1:05` or, for videos of an hour or more, `1:01:05`. */
export function formatTime(seconds: number, withHours: boolean): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return withHours || h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** `1.5×`, without trailing zeros. */
export function formatSpeed(speed: number): string {
  return `${Number(speed.toFixed(2))}×`;
}
