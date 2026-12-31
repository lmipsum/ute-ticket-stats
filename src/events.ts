import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { csvParse } from "d3-dsv";
import { parseUtc, roundHalfEven } from "./time.ts";

/** The schema version this build reads; a row of another fails the build (see SCHEMA.md). */
export const SCHEMA = "1";

/** The columns of an event file (schema 1). */
export const COLUMNS = [
  "time_utc",
  "schema",
  "event",
  "seller",
  "club",
  "club_label",
  "fixture_id",
  "home",
  "away",
  "competition",
  "venue",
  "kickoff_utc",
  "days_before",
  "on_sale",
  "state",
  "prev_state",
  "free_seats",
  "detail",
] as const;

/** One CSV row (every column as text, "" when empty or missing) with its time as an instant. */
export type EventRow = Record<(typeof COLUMNS)[number], string> & { t: Date };

/** A number from a CSV cell, or null when it holds none. */
export function num(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

/** An event row of a schema version this build does not know: guessing could miscount. */
export class SchemaError extends Error {
  constructor(version: string, time: string) {
    super(`event at ${time}: schema "${version}", this build reads "${SCHEMA}"`);
    this.name = "SchemaError";
  }
}

/** The rows of one CSV text; a row without a valid time is dropped. Throws SchemaError. */
export function parseEvents(text: string): EventRow[] {
  const rows: EventRow[] = [];
  for (const raw of csvParse(text)) {
    const t = parseUtc(raw.time_utc);
    if (!t) continue;
    if (raw.schema !== SCHEMA) throw new SchemaError(raw.schema ?? "", raw.time_utc ?? "");
    rows.push({ t, ...Object.fromEntries(COLUMNS.map((c) => [c, raw[c] ?? ""])) } as EventRow);
  }
  return rows;
}

/**
 * A match already on sale when the statistics began (guest_baseline) carries the time its sale
 * opened (detail "on_sale_at=..."): counted as an opening then.
 */
export function baselineOpenings(rows: readonly EventRow[]): EventRow[] {
  const out: EventRow[] = [];
  for (const r of rows) {
    if (r.event !== "guest_baseline" || !r.detail?.startsWith("on_sale_at=")) continue;
    const opened = parseUtc(r.detail.slice(r.detail.indexOf("=") + 1));
    if (!opened) continue;
    const kickoff = parseUtc(r.kickoff_utc);
    const days = kickoff
      ? roundHalfEven((kickoff.getTime() - opened.getTime()) / 86_400_000, 2).toFixed(2)
      : "";
    out.push({
      ...r,
      event: "guest_state",
      prev_state: "closed",
      state: "open",
      t: opened,
      free_seats: "",
      days_before: days,
    });
  }
  return out;
}

/** Every row in time order, the baseline openings among them; files in name order. */
export function orderEvents(files: readonly string[]): EventRow[] {
  const rows = files.flatMap(parseEvents);
  return [...rows, ...baselineOpenings(rows)].sort((a, b) => a.t.getTime() - b.t.getTime());
}

/** The rows of every events/*.csv file in `dir`. */
export async function loadEvents(dir: string): Promise<EventRow[]> {
  const names = (await readdir(dir)).filter((n) => n.endsWith(".csv")).sort();
  return orderEvents(await Promise.all(names.map((n) => readFile(join(dir, n), "utf8"))));
}
