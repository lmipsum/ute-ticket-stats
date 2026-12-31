import { utc } from "@date-fns/utc";
import { intervalToDuration } from "date-fns";
import type { Language } from "./texts.ts";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

type Parts = Partial<Record<"months" | "days" | "hours" | "minutes", number>>;

/** The units a duration is told in: the largest first; the smallest is rounded to. */
export type Precision = "hours" | "days";

/**
 * A duration in words, e.g. "1 hónap, 13 nap és 10 óra": split into calendar months, days and
 * hours from `start` (months differ in length), then said in `language`. Below its precision it
 * falls back to the next smaller unit, so it is never empty.
 */
export function durationText(
  ms: number,
  language: Language,
  precision: Precision = "hours",
  start = new Date(0),
): string {
  const step = precision === "days" ? DAY_MS : HOUR_MS;
  const rounded = Math.round(ms / step) * step;
  // In UTC, so the result does not depend on the zone of the machine that builds the page.
  const d = intervalToDuration({ start, end: new Date(start.getTime() + (rounded || ms)) }, { in: utc });
  const parts: Parts = {
    months: (d.years ?? 0) * 12 + (d.months ?? 0),
    days: d.days ?? 0,
    ...(precision === "hours" || !rounded ? { hours: d.hours ?? 0 } : {}),
    ...(!rounded && precision === "hours" ? { minutes: d.minutes ?? 0 } : {}),
  };
  const shown = Object.fromEntries(Object.entries(parts).filter(([, v]) => v)) as Parts;
  if (Object.keys(shown).length) return new Intl.DurationFormat(language, { style: "long" }).format(shown);
  // A zero unit is left out unless asked for: "0 óra" rather than nothing.
  return new Intl.DurationFormat(language, { style: "long", [`${precision}Display`]: "always" }).format({
    [precision]: 0,
  });
}

export const hoursText = (hours: number, language: Language, start?: Date) =>
  durationText(hours * HOUR_MS, language, "hours", start);
export const daysText = (days: number, language: Language, start?: Date) =>
  durationText(days * DAY_MS, language, "days", start);
