import { type EventRow, num } from "./events.ts";
import { localParts, parseUtc, roundHalfEven, stamp, TIME_ZONE } from "./time.ts";

/** One match on one listing: the rows of a sale share it. */
export const matchKey = (r: EventRow) => `${r.club}\u0000${r.fixture_id}`;

/** "Home – Away". */
export const matchName = (r: EventRow) => `${r.home} – ${r.away}`;

/** The home club, which opens the sale - not the listing the match was seen on. */
export function clubName(r: EventRow): string {
  return r.home || r.club_label || r.club || "?";
}

export function kickoff(r: EventRow): Date | null {
  return r.kickoff_utc ? parseUtc(r.kickoff_utc) : null;
}

/** Rows grouped by match, in the order each match first appears. */
function byMatch(rows: readonly EventRow[], events: readonly string[]): Map<string, EventRow[]> {
  const groups = new Map<string, EventRow[]>();
  for (const r of rows) {
    if (!events.includes(r.event)) continue;
    const key = matchKey(r);
    const list = groups.get(key) ?? [];
    list.push(r);
    groups.set(key, list);
  }
  return groups;
}

/**
 * When a sale opened: the sale flag of a listing (every match of a club), and the watched team's
 * away sectors open for the first time, from closed or from blocked.
 */
export function saleOpenings(rows: readonly EventRow[]): EventRow[] {
  const openings: EventRow[] = [];
  const opened = new Set<string>();
  for (const r of rows) {
    if (r.event === "sale_started") {
      openings.push(r);
    } else if (r.event === "guest_state" && r.state === "open" && !opened.has(matchKey(r))) {
      opened.add(matchKey(r));
      openings.push(r);
    }
  }
  return openings;
}

/** One sale of a match: first open, first gone, the most and the last free seats. */
export interface Sale {
  opened: EventRow;
  gone: EventRow | null;
  most: number | null;
  last: number | null;
}

/**
 * Per match: first open, first gone (blocked, or closed after open), most free seats. "Gone" can
 * also be the sale closing at kickoff with seats left (see saleEndedAtKickoff). `events` are the
 * state and free-seat rows of the sale: the public away sectors', or the reserved ones'.
 */
export function sellOuts(rows: readonly EventRow[], events: readonly [string, string]): Sale[] {
  const result: Sale[] = [];
  for (const list of byMatch(rows, events).values()) {
    const opened = list.find((r) => r.state === "open");
    if (!opened) continue;
    const gone = list.find((r) => r.t > opened.t && (r.state === "blocked" || r.state === "closed")) ?? null;
    // Only this sale's seats: an extra batch after the sell-out is a reopening.
    const seats = list
      .filter((r) => num(r.free_seats) !== null && (!gone || r.t <= gone.t))
      .map((r) => num(r.free_seats) as number);
    result.push({
      opened,
      gone,
      most: seats.length ? Math.max(...seats) : null,
      last: seats.length ? (seats.at(-1) ?? null) : null,
    });
  }
  return result.sort((a, b) => a.opened.t.getTime() - b.opened.t.getTime());
}

/** A sale that closes this close to kickoff, or after it, ended with the match, not with the tickets. */
const KICKOFF_CLOSE_MARGIN_MS = 30 * 60 * 1000;

export function saleEndedAtKickoff(gone: EventRow): boolean {
  const k = kickoff(gone);
  return gone.state === "closed" && k !== null && gone.t.getTime() - k.getTime() >= -KICKOFF_CLOSE_MARGIN_MS;
}

/** Away tickets on sale again after an earlier sale (an extra batch, returned tickets). */
export interface Reopening {
  row: EventRow;
  seats: number | null;
  gone: EventRow | null;
}

/**
 * Per match, every open after a sell-out or close, with the most free seats seen while open and
 * when they were gone again. A match first seen "blocked" opens, as in saleOpenings.
 */
export function reopenings(rows: readonly EventRow[]): Reopening[] {
  const result: Reopening[] = [];
  for (const list of byMatch(rows, ["guest_state", "guest_baseline", "free_seats"]).values()) {
    let sold = false;
    let isOpen = false;
    let current: Reopening | null = null;
    for (const r of list) {
      const seats = num(r.free_seats);
      if (r.event === "free_seats") {
        if (current && !current.gone && seats !== null) current.seats = Math.max(current.seats ?? 0, seats);
      } else if (r.state === "open") {
        if (sold && !isOpen) {
          current = { row: r, seats, gone: null };
          result.push(current);
        }
        sold = isOpen = true;
      } else if (r.state === "blocked" || r.state === "closed") {
        if (isOpen && current && !current.gone) current.gone = r;
        isOpen = false;
      }
    }
  }
  return result.sort((a, b) => a.row.t.getTime() - b.row.t.getTime());
}

/** A state change inside a kickoff window, with its minutes from kickoff when that is known. */
export interface WindowChange {
  at: string;
  from: string;
  to: string;
  minutes: number | null;
}

/** A kickoff window: the away state at its start and end, and every change inside it. */
export interface KickoffWindow {
  match: string;
  kickoff: string | null;
  /** Its local start and end, HH:MM. */
  from: string;
  to: string;
  /** How often it checked, e.g. "5 min"; "" when the event does not say. */
  every: string;
  startState: string;
  changes: WindowChange[];
  /** The state when it ended; null while it runs. */
  endState: string | null;
}

/**
 * Per kickoff window (kickoff_window_started; detail "<start> - <end> every N min"): changes
 * inside it are measured at the window's interval, those outside only at the club's own.
 */
export function kickoffWindows(rows: readonly EventRow[], zone = TIME_ZONE): KickoffWindow[] {
  const changes = new Map<string, EventRow[]>();
  const ended = new Map<string, EventRow>();
  for (const r of rows) {
    if (r.event === "guest_state") changes.set(matchKey(r), [...(changes.get(matchKey(r)) ?? []), r]);
    else if (r.event === "kickoff_window_ended") ended.set(matchKey(r), r);
  }
  const result: KickoffWindow[] = [];
  for (const r of rows) {
    if (r.event !== "kickoff_window_started") continue;
    const detail = r.detail;
    const cut = detail.indexOf(" every ");
    const span = cut < 0 ? detail : detail.slice(0, cut);
    const dash = span.indexOf(" - ");
    const start = parseUtc(dash < 0 ? span : span.slice(0, dash));
    const end = parseUtc(dash < 0 ? "" : span.slice(dash + 3));
    if (!start || !end) continue;
    const k = kickoff(r);
    const last = ended.get(matchKey(r));
    result.push({
      match: matchName(r),
      kickoff: stamp(k, zone),
      from: localParts(start, zone).time,
      to: localParts(end, zone).time,
      every: cut < 0 ? "" : detail.slice(cut + " every ".length),
      startState: r.state,
      changes: (changes.get(matchKey(r)) ?? [])
        .filter((c) => c.t >= start && c.t <= end)
        .map((c) => ({
          at: localParts(c.t, zone).time,
          from: c.prev_state,
          to: c.state,
          minutes: k ? roundHalfEven((c.t.getTime() - k.getTime()) / 60_000) : null,
        })),
      endState: last ? last.state : null,
    });
  }
  return result;
}
