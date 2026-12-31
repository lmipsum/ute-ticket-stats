// What the page hands its browser script: a small manifest inline, the rest as content-hashed files.
import { createHash } from "node:crypto";
import type { Config } from "./config.ts";
import type { PageData } from "./data.ts";
import type { Seller } from "./sellers.ts";
import { type ClientTexts, TEXTS } from "./texts.ts";

/**
 * Events the list leaves out; they stay in the event files. The list tells about ticket sales:
 * kickoff windows, boosts, notifications, first sightings and the starting state are the
 * watcher's own workings, and a match taken off a listing carries nothing but its id.
 */
export const HIDDEN_EVENTS = new Set([
  "kickoff_window_started",
  "kickoff_window_ended",
  "boost_started",
  "boost_ended",
  "boost_cancelled",
  "notified",
  "observed",
  "guest_baseline",
  "unlisted",
]);

/** An event row as the list shows it: [local time, event, seller, match, state, free seats]. */
export type EventRow = PageData["events"][number];

/** A file the page loads when it needs it; its name changes only with its content. */
export interface DataFile {
  path: string;
  content: string;
}

/** What the page carries for its client: the small part inline, the rest as files to load. */
export interface ClientData {
  /** Per sale, in the order of the list: its match, opening and kickoff, and the file of its seat series. */
  away: { match: string; opened: string | null; kickoff: string | null; seats: string | null }[];
  /** The event list by month, newest first: each month's file and its number of rows. */
  months: { file: string; count: number }[];
  /** The event types and ticket sites the list holds, for its filters. */
  kinds: string[];
  sellers: Record<string, Seller>;
  texts: ClientTexts;
}

/** A data file named by its content: a changed file gets a new name, an unchanged one keeps it cached. */
function dataFile(prefix: string, value: unknown): DataFile {
  const content = JSON.stringify(value);
  return {
    path: `data/${prefix}-${createHash("sha256").update(content).digest("hex").slice(0, 10)}.json`,
    content,
  };
}

/** The client's inline data and the files it loads on demand: seat series and months of events. */
export function clientData(
  d: PageData,
  config: Config,
  sellers: Readonly<Record<string, Seller>> = {},
): { data: ClientData; files: DataFile[] } {
  const t = TEXTS[config.language];
  const texts: ClientTexts = {
    events: t.events,
    states: t.states,
    allEvents: t.allEvents,
    allSellers: t.allSellers,
    seats: t.seats,
    listInfo: t.listInfo,
    locale: t.locale,
    seatTitle: t.seatTitle,
    noSeats: t.noSeats,
    kickoff: t.kickoff,
    sellPoint: t.sellPoint,
    dayTick: t.dayTick,
    play: t.play,
    countdown: t.countdown,
    started: t.started,
    share: t.share,
    copied: t.copied,
    loading: t.loading,
    loadFailed: t.loadFailed,
    retry: t.retry,
  };
  const files: DataFile[] = [];
  const away = d.away.map((s) => {
    const sale = { match: s.match, opened: s.opened, kickoff: s.kickoff };
    if (!s.series.length) return { ...sale, seats: null };
    const file = dataFile("seats", s.series);
    files.push(file);
    return { ...sale, seats: file.path };
  });
  const events = d.events.filter(([, event]) => !HIDDEN_EVENTS.has(event)).reverse();
  const byMonth = new Map<string, EventRow[]>();
  for (const e of events) {
    const month = (e[0] ?? "").slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), e]);
  }
  const months = [...byMonth.values()].map((rows) => {
    const file = dataFile("events", rows);
    files.push(file);
    return { file: file.path, count: rows.length };
  });
  const listed = new Set(events.map(([, , seller]) => seller));
  return {
    data: {
      away,
      months,
      kinds: [...new Set(events.map(([, event]) => event))].sort(),
      // Only the sites the list shows: each icon is carried inside the page.
      sellers: Object.fromEntries(Object.entries(sellers).filter(([key]) => listed.has(key))),
      texts,
    },
    files,
  };
}
