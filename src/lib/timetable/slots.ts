import { DAY_KEYS, type DayKey, type DayType, type Preferences } from "./types";

export interface Period {
  index: number;
  /** Minutes from midnight. */
  start: number;
  end: number;
  /** Periods separated by a break belong to different blocks. */
  block: number;
}

export interface GridDay {
  key: DayKey;
  type: Exclude<DayType, "off">;
  /** Number of periods usable on this day. */
  periodCount: number;
  /** Periods from this index on run past the half-day end (only when half days are flexible). */
  overflowFrom: number;
}

export interface Grid {
  days: GridDay[];
  periods: Period[];
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":");
  return (Number(h) || 0) * 60 + (Number(m) || 0);
}

export function formatTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function periodLabel(p: Period): string {
  return `${formatTime(p.start)} – ${formatTime(p.end)}`;
}

export function slotKey(day: DayKey, startMinute: number): string {
  return `${day}|${startMinute}`;
}

/** Builds the weekly grid of teaching periods from the working-day preferences. */
export function buildGrid(prefs: Preferences): Grid {
  const start = toMinutes(prefs.startTime);
  const fullEnd = toMinutes(prefs.fullDayEnd);
  const halfEnd = Math.min(toMinutes(prefs.halfDayEnd), fullEnd);
  const len = Math.max(15, prefs.periodMinutes);
  const breaks = prefs.breaks
    .map((b) => ({ start: toMinutes(b.start), end: toMinutes(b.end) }))
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start);

  const periods: Period[] = [];
  let t = start;
  let block = 0;
  let lastEnd = start;
  let guard = 0;
  while (t + len <= fullEnd && guard++ < 200) {
    const hit = breaks.find((b) => t < b.end && t + len > b.start);
    if (hit) {
      t = hit.end;
      continue;
    }
    if (periods.length > 0 && t !== lastEnd) block++;
    periods.push({ index: periods.length, start: t, end: t + len, block });
    lastEnd = t + len;
    t += len;
  }

  const halfCount = periods.filter((p) => p.end <= halfEnd).length;
  const days: GridDay[] = [];
  for (const key of DAY_KEYS) {
    const type = prefs.days[key];
    if (type === "off") continue;
    if (type === "full") {
      days.push({ key, type, periodCount: periods.length, overflowFrom: periods.length });
    } else {
      days.push({
        key,
        type,
        periodCount: prefs.halfDaysStrict ? halfCount : periods.length,
        overflowFrom: halfCount,
      });
    }
  }
  return { days, periods };
}
