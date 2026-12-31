import {
  clubName,
  kickoff,
  matchKey,
  matchName,
  reopenings,
  saleEndedAtKickoff,
  saleOpenings,
  sellOuts,
} from "./aggregate.ts";
import { type EventRow, num } from "./events.ts";
import { localParts, roundHalfEven, stamp, TIME_ZONE } from "./time.ts";

/** sold: gone before kickoff; kickoff: closed with the match; nodata: never seen gone; open: on sale now. */
export type SaleStatus = "sold" | "kickoff" | "nodata" | "open";

export interface SaleView {
  match: string;
  competition: string;
  kickoff: string | null;
  opened: string | null;
  /** When the tickets were gone (local time); null unless sold out. */
  gone: string | null;
  /** From the first open to sold out. */
  hours: number | null;
  /** The most, and the last, free seats seen during this sale. */
  max: number | null;
  last: number | null;
  status: SaleStatus;
  /** The free seats seen: [local time, seats]. */
  series: [string | null, number][];
}

export interface Opening {
  /** The home club, which opens the sale. */
  club: string;
  match: string;
  /** When the opening was seen (local time). */
  at: string | null;
  /** How many days before kickoff. */
  days: number | null;
  /** Its local hour, and its weekday with 0 for Monday. */
  hour: number;
  weekday: number;
}

export interface ReopeningView {
  match: string;
  at: string | null;
  max: number | null;
  gone: string | null;
  hours: number | null;
}

/** An away match still to come, as the latest event about it says. */
export interface Upcoming {
  match: string;
  home: string;
  competition: string;
  venue: string;
  seller: string;
  /** Its kickoff as local time, and as a UTC instant for the countdown. */
  kickoff: string | null;
  kickoffUtc: string;
  /** The away sector's latest state ("" when not yet seen) and free seats. */
  state: string;
  seats: number | null;
}

/** Everything the page shows, as plain JSON values. */
export interface PageData {
  generated: string | null;
  first: string | null;
  last: string | null;
  count: number;
  matches: number;
  openings: Opening[];
  away: SaleView[];
  reserved: SaleView[];
  reopenings: ReopeningView[];
  /** The team's away matches still to come, the soonest first. */
  upcoming: Upcoming[];
  /** [local time, event, seller, match, state, free seats]. */
  events: [string | null, string, string, string, string, string][];
}

const hoursBetween = (from: Date, to: Date) => roundHalfEven((to.getTime() - from.getTime()) / 3_600_000, 1);

/** Per sale (sellOuts): the outcome and the free seats seen. */
function sales(
  rows: readonly EventRow[],
  events: readonly [string, string],
  now: Date,
  zone: string,
): SaleView[] {
  const series = new Map<string, [string | null, number][]>();
  for (const r of rows) {
    const seats = num(r.free_seats);
    if (r.event !== events[1] || seats === null) continue;
    series.set(matchKey(r), [...(series.get(matchKey(r)) ?? []), [stamp(r.t, zone), seats]]);
  }
  return sellOuts(rows, events).map(({ opened, gone, most, last }) => {
    const k = kickoff(opened);
    let status: SaleStatus;
    let end: Date | null = null;
    if (gone && saleEndedAtKickoff(gone)) status = "kickoff";
    else if (gone) {
      status = "sold";
      end = gone.t;
    } else if (k && k <= now) status = "nodata";
    else status = "open";
    return {
      match: matchName(opened),
      competition: opened.competition,
      kickoff: stamp(k, zone),
      opened: stamp(opened.t, zone),
      gone: stamp(end, zone),
      hours: end ? hoursBetween(opened.t, end) : null,
      max: most,
      last,
      status,
      series: series.get(matchKey(opened)) ?? [],
    };
  });
}

/** The team's away matches after `now`, each with what its latest events say. */
function upcoming(rows: readonly EventRow[], now: Date, team: string, zone: string): Upcoming[] {
  const latest = new Map<string, { row: EventRow; state: string; seats: number | null }>();
  for (const r of rows) {
    const k = kickoff(r);
    if (r.away !== team || !k || k <= now) continue;
    const seen = latest.get(matchKey(r)) ?? { row: r, state: "", seats: null };
    if (r.state && (r.event === "guest_state" || r.event === "free_seats")) seen.state = r.state;
    if (r.event === "free_seats" && num(r.free_seats) !== null) seen.seats = num(r.free_seats);
    latest.set(matchKey(r), { ...seen, row: r.home ? r : seen.row });
  }
  return [...latest.values()]
    .map(({ row, state, seats }) => ({
      match: matchName(row),
      home: row.home,
      competition: row.competition,
      venue: row.venue,
      seller: row.seller,
      kickoff: stamp(kickoff(row), zone),
      kickoffUtc: row.kickoff_utc,
      state,
      seats,
    }))
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
}

export function pageData(rows: readonly EventRow[], now: Date, zone = TIME_ZONE, team = ""): PageData {
  return {
    generated: stamp(now, zone),
    first: stamp(rows[0]?.t ?? null, zone),
    last: stamp(rows.at(-1)?.t ?? null, zone),
    count: rows.length,
    matches: new Set(rows.filter((r) => r.fixture_id).map(matchKey)).size,
    openings: saleOpenings(rows).map((r) => ({
      club: clubName(r),
      match: matchName(r),
      at: stamp(r.t, zone),
      days: num(r.days_before),
      hour: localParts(r.t, zone).hour,
      weekday: localParts(r.t, zone).weekday,
    })),
    away: sales(rows, ["guest_state", "free_seats"], now, zone),
    reserved: sales(rows, ["reserved_state", "reserved_free_seats"], now, zone),
    reopenings: reopenings(rows).map(({ row, seats, gone }) => ({
      match: matchName(row),
      at: stamp(row.t, zone),
      max: seats,
      gone: stamp(gone?.t ?? null, zone),
      hours: gone ? hoursBetween(row.t, gone.t) : null,
    })),
    upcoming: upcoming(rows, now, team, zone),
    events: rows.map((r) => [
      stamp(r.t, zone),
      r.event,
      r.seller,
      r.home ? matchName(r) : "",
      r.state,
      r.free_seats,
    ]),
  };
}
