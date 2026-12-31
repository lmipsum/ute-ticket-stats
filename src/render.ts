import { createHash } from "node:crypto";
import { median } from "d3-array";
import { boxPlot, columns, hbars, heatmap, type Item, scatter, splitBar } from "./charts.ts";
import type { Config } from "./config.ts";
import type { Opening, PageData, SaleView } from "./data.ts";
import { daysText, hoursText } from "./duration.ts";
import { html, type Markup, raw } from "./html.ts";
import type { Seller } from "./sellers.ts";
import { type ClientTexts, TEXTS, type Texts } from "./texts.ts";
import { shown } from "./time.ts";

/** A stamp as an instant to count calendar months from; its zone does not matter for that. */
const from = (stamp: string | null) => (stamp ? new Date(`${stamp}:00Z`) : undefined);
const took = (hours: number | null, start: string | null, t: Texts) =>
  hours === null ? null : hoursText(hours, t.locale, from(start));

/** A sale's outcome in words, and whether its tickets can still be bought. */
export function verdict(s: SaleView, t: Texts): { text: string; open: boolean } {
  if (s.status === "sold") return { text: t.verdict.sold(took(s.hours, s.opened, t) ?? ""), open: false };
  if (s.status === "kickoff") return { text: t.verdict.kickoff(s.last), open: false };
  if (s.status === "open") return { text: t.verdict.open, open: true };
  return { text: t.verdict.noData, open: false };
}

/** A table; `numeric` lists the columns aligned right as numbers. */
export function table(head: string[], rows: unknown[][], numeric: number[] = []): Markup {
  const cls = (i: number) => raw(numeric.includes(i) ? ' class="n"' : "");
  return html`<div class="scroll"><table><thead><tr>${head.map((h, i) => html`<th${cls(i)}>${h}</th>`)}</tr></thead><tbody>${rows.map(
    (r) => html`<tr>${r.map((c, i) => html`<td${cls(i)}>${c ?? "–"}</td>`)}</tr>`,
  )}</tbody></table></div>`;
}

/** A section only when it has rows: a fork without such events shows none. */
const section = (heading: string, rows: unknown[], body: () => Markup) =>
  rows.length ? html`<h2>${heading}</h2>${body()}` : html``;

function tiles(d: PageData, t: Texts): Markup {
  const sold = d.away.filter((s) => s.status === "sold").map((s) => s.hours ?? 0);
  const days = d.openings.map((o) => o.days).filter((x): x is number => x !== null);
  const items: [string | number, string][] = [
    [d.matches, t.tiles.matches],
    [d.away.length, t.tiles.sales],
    [sold.length ? hoursText(median(sold) ?? 0, t.locale) : "–", t.tiles.hoursToSellOut],
    [days.length ? daysText(median(days) ?? 0, t.locale) : "–", t.tiles.daysBefore],
  ];
  return html`<div class="tiles">${items.map(([v, l]) => html`<div class="tile"><b>${v}</b><span>${l}</span></div>`)}</div>`;
}

/** The charts below these sizes would show noise, not a shape: they appear once the data grows. */
export const HISTOGRAM_MIN_OPENINGS = 20;
export const SPREAD_MIN_CLUBS = 2;
export const SPREAD_MIN_OPENINGS = 5;
export const SCATTER_MIN_SALES = 15;

/** A panel with its title, or nothing when the chart has nothing to show. */
const panel = (title: string, chart: Markup | null) =>
  chart ? html`<div class="panel"><h3>${title}</h3>${chart}</div>` : html``;

/** The opening days before kickoff, by home club. */
function openingDays(openings: readonly Opening[]): Map<string, number[]> {
  const byClub = new Map<string, number[]>();
  for (const o of openings) if (o.days !== null) byClub.set(o.club, [...(byClub.get(o.club) ?? []), o.days]);
  return byClub;
}

/** Each club's median opening before kickoff, the earliest first. */
function clubMedians(byClub: ReadonlyMap<string, number[]>, t: Texts): Item[] {
  return [...byClub]
    .map(([club, days]) => {
      const v = median(days) ?? 0;
      return {
        label: club,
        value: v,
        text: daysText(v, t.locale),
        tip: t.opening(club, days.length, daysText(v, t.locale)),
      };
    })
    .sort((a, b) => b.value - a.value);
}

/** The openings counted by week before kickoff. */
function weeksBefore(days: readonly number[], t: Texts): Item[] {
  const weeks = Math.ceil((Math.max(...days, 0) + 1) / 7);
  return [...Array(weeks).keys()].map((w) => {
    const n = days.filter((x) => Math.floor(x / 7) === w).length;
    const label = t.openings.bin(w * 7, w * 7 + 6);
    return { label, value: n, text: String(n), tip: t.openingsAt(label, n) };
  });
}

function openings(d: PageData, t: Texts): Markup {
  const byClub = openingDays(d.openings);
  const days = [...byClub.values()].flat();
  const count = (weekday: number, hour: number) =>
    d.openings.filter((o) => o.weekday === weekday && o.hour === hour).length;
  const spread = [...byClub].filter(([, v]) => v.length >= SPREAD_MIN_OPENINGS);
  return html`${panel(t.openings.byClub, hbars(clubMedians(byClub, t)))}
${panel(
  t.openings.heatmap,
  heatmap(
    t.days,
    24,
    (r, c) => ({ value: count(r, c), tip: t.openingsAt(`${t.days[r]} ${c}:00`, count(r, c)) }),
    new Map([0, 6, 12, 18].map((h) => [h, `${h}:00`])),
  ),
)}
${panel(t.openings.histogram, days.length >= HISTOGRAM_MIN_OPENINGS ? columns(weeksBefore(days, t)) : null)}
${panel(
  t.openings.spread,
  spread.length >= SPREAD_MIN_CLUBS
    ? boxPlot(
        spread.map(([club, values]) => ({
          label: club,
          values,
          tip: t.opening(club, values.length, daysText(median(values) ?? 0, t.locale)),
        })),
      )
    : null,
)}
<details><summary>${t.openings.table}</summary>${table(
    t.openings.columns,
    d.openings.map((o) => [
      o.match,
      shown(o.at),
      o.days === null ? null : daysText(o.days, t.locale, from(o.at)),
    ]),
    [2],
  )}</details>`;
}

/** How many sales ended each way. */
function outcomes(away: readonly SaleView[], t: Texts): Item[] {
  return (["sold", "kickoff", "open", "nodata"] as const).map((status) => {
    const n = away.filter((s) => s.status === status).length;
    const text = t.sales.count(n);
    return { label: t.sales.outcome[status], value: n, text, tip: `${t.sales.outcome[status]}: ${text}` };
  });
}

/** Per sold-out sale: its days of opening before kickoff against its hours to sell out. */
function openingAgainstSellOut(sold: readonly SaleView[], openings: readonly Opening[], t: Texts) {
  const before = new Map(openings.map((o) => [o.match, o.days]));
  return sold.flatMap((s) => {
    const days = before.get(s.match);
    if (typeof days !== "number") return [];
    return [
      {
        x: days,
        y: s.hours ?? 0,
        tip: `${s.match}: ${daysText(days, t.locale)} · ${took(s.hours, s.opened, t)}`,
      },
    ];
  });
}

function sales(d: PageData, t: Texts): Markup {
  const sold = d.away.filter((s) => s.status === "sold" && s.hours !== null);
  const times: Item[] = sold
    .map((s) => ({
      label: s.match,
      value: s.hours ?? 0,
      text: took(s.hours, s.opened, t) ?? "",
      tip: s.match,
    }))
    .sort((a, b) => a.value - b.value);
  const points = openingAgainstSellOut(sold, d.openings, t);
  return html`<ul class="sales">${d.away.map((s, i) => {
    const v = verdict(s, t);
    const detail =
      t.sales.competitionKickoff(s.competition, shown(s.kickoff), shown(s.opened)) +
      (s.max !== null ? t.sales.most(s.max) : "");
    return html`<li data-i="${i}" class="${v.open ? "open" : ""}"><button type="button" class="pick"><span class="t"><b>${s.match}</b><span class="badge${v.open ? " open" : ""}">${v.text}</span></span><span class="s">${detail}</span></button></li>`;
  })}</ul>
<div class="panel"><h3 id="seatTitle">${t.seatTitle}</h3><div id="seats"></div></div>
${panel(t.sales.outcomes, splitBar(outcomes(d.away, t)))}
${panel(t.sales.sellOutTimes, times.length ? hbars(times) : null)}
${panel(
  t.sales.scatter,
  points.length >= SCATTER_MIN_SALES ? scatter(points, t.sales.daysBefore, t.sales.hoursToSellOut) : null,
)}`;
}

/** The page body: everything except the parts the client draws (sell-through chart, event list). */
export function renderBody(d: PageData, config: Config): Markup {
  const t = TEXTS[config.language];
  const saleRow = (s: SaleView) => [
    s.match,
    shown(s.opened),
    s.gone ? shown(s.gone) : verdict(s, t).text,
    took(s.hours, s.opened, t),
    s.max,
  ];
  const meta = d.count
    ? t.meta(d.count, d.first?.slice(0, 10) ?? "", shown(d.last), config.timeZone)
    : t.noEvents;
  return html`<h1>${config.title}</h1>
<p class="meta">${config.team} · ${meta}</p>
${d.count ? tiles(d, t) : html``}
${section(t.openings.heading, d.openings, () => openings(d, t))}
${section(t.sales.heading, d.away, () => sales(d, t))}
${section(t.reserved.heading, d.reserved, () => table(t.reserved.columns, d.reserved.map(saleRow), [3, 4]))}
${section(t.reopenings.heading, d.reopenings, () =>
  table(
    t.reopenings.columns,
    d.reopenings.map((r) => [
      r.match,
      shown(r.at),
      r.max,
      shown(r.gone),
      took(r.hours, r.at, t) ?? t.reopenings.stillOn,
    ]),
    [2, 4],
  ),
)}
${section(
  t.eventsHeading,
  d.events,
  () => html`<div class="filters"><select id="fEvent" aria-label="${t.eventFilter}"></select><select id="fSeller" aria-label="${t.sellerFilter}"></select><input id="fText" type="search" placeholder="${t.searchMatch}" aria-label="${t.searchMatch}"></div>
<ul class="ev" id="events"></ul>
<div class="pager"><button id="prev" type="button" aria-label="${t.previous}">‹</button><span id="pageInfo"></span><button id="next" type="button" aria-label="${t.next}">›</button></div>`,
)}
<footer>${t.footer(shown(d.generated))}</footer>`;
}

/**
 * Events the list leaves out; they stay in the event files. The list tells about ticket sales:
 * kickoff windows, boosts, notifications, first sightings and the starting state are the
 * watcher's own workings, and a match taken off a listing carries nothing but its id.
 */
const HIDDEN_EVENTS = new Set([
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
