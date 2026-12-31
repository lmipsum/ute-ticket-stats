import { median } from "d3-array";
import type { KickoffWindow } from "./aggregate.ts";
import type { Config } from "./config.ts";
import type { Opening, PageData, SaleView } from "./data.ts";
import { html, type Markup, raw } from "./html.ts";
import { type ClientTexts, TEXTS, type Texts } from "./texts.ts";

/** A local "YYYY-MM-DDTHH:MM" as the page shows it. */
export const shown = (t: string | null | undefined) => (t ? t.replace("T", " ") : "–");

/** A sale's outcome in words, and whether its tickets can still be bought. */
export function verdict(s: SaleView, t: Texts): { text: string; open: boolean } {
  if (s.status === "sold") return { text: t.verdict.sold(s.hours), open: false };
  if (s.status === "kickoff") return { text: t.verdict.kickoff(s.last), open: false };
  if (s.status === "open") return { text: t.verdict.open, open: true };
  return { text: t.verdict.noData, open: false };
}

/** A kickoff window's states in words: at its start, its changes, at its end. */
export function windowStates(w: KickoffWindow, t: Texts): string {
  const state = (s: string) => t.states[s] ?? s;
  const changes = w.changes.map(
    (c) =>
      `${c.at} ${state(c.from || "?")}→${state(c.to)}${c.minutes === null ? "" : t.windows.minutes(c.minutes)}`,
  );
  const end = w.endState === null ? t.windows.running : state(w.endState || "–");
  return `${state(w.startState || "–")} → ${changes.join(", ") || t.windows.noChange} → ${end}`;
}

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
    [sold.length ? `${(median(sold) ?? 0).toFixed(0)} ${t.tiles.hours}` : "–", t.tiles.hoursToSellOut],
    [days.length ? `${(median(days) ?? 0).toFixed(0)} ${t.tiles.days}` : "–", t.tiles.daysBefore],
  ];
  return html`<div class="tiles">${items.map(([v, l]) => html`<div class="tile"><b>${v}</b><span>${l}</span></div>`)}</div>`;
}

/** Horizontal bars as HTML, so the labels keep their size on any screen. */
function barsByClub(openings: readonly Opening[], t: Texts): Markup {
  const groups = new Map<string, number[]>();
  for (const o of openings) if (o.days !== null) groups.set(o.club, [...(groups.get(o.club) ?? []), o.days]);
  const clubs = [...groups]
    .map(([club, days]) => ({ club, n: days.length, v: Number((median(days) ?? 0).toFixed(1)) }))
    .sort((a, b) => b.v - a.v);
  const max = Math.max(...clubs.map((c) => c.v), 1);
  return html`<div class="hbars">${clubs.map(
    (c) =>
      html`<div class="hbar" data-tip="${t.opening(c.club, c.n, c.v)}"><span class="label">${c.club}</span><span class="track"><i style="width:${((100 * c.v) / max).toFixed(1)}%"></i></span><span class="val">${c.v}</span></div>`,
  )}</div>`;
}

/** Vertical bars as HTML: counts per hour or weekday. */
function columns(labels: string[], values: number[], t: Texts, every = 1): Markup {
  const max = Math.max(...values, 1);
  return html`<div class="cols" style="--n:${labels.length}">${values.map(
    (v, i) =>
      html`<div class="col" data-tip="${t.openingsAt(labels[i] ?? "", v)}"><span class="bar"><i style="height:${((100 * v) / max).toFixed(1)}%"></i></span><span class="tick">${i % every === 0 ? labels[i] : ""}</span></div>`,
  )}</div>`;
}

function openings(d: PageData, t: Texts): Markup {
  const hours = Array<number>(24).fill(0);
  const days = Array<number>(7).fill(0);
  for (const o of d.openings) {
    hours[o.hour] = (hours[o.hour] ?? 0) + 1;
    days[o.weekday] = (days[o.weekday] ?? 0) + 1;
  }
  return html`<div class="panel"><h3>${t.openings.byClub}</h3>${barsByClub(d.openings, t)}</div>
<div class="row2"><div class="panel"><h3>${t.openings.byHour}</h3>${columns(
    [...Array(24).keys()].map((h) => `${h}:00`),
    hours,
    t,
    6,
  )}</div><div class="panel"><h3>${t.openings.byDay}</h3>${columns(t.days, days, t)}</div></div>
<details><summary>${t.openings.table}</summary>${table(
    t.openings.columns,
    d.openings.map((o) => [o.match, shown(o.at), o.days?.toFixed(1)]),
    [2],
  )}</details>`;
}

function sales(d: PageData, t: Texts): Markup {
  return html`<ul class="sales">${d.away.map((s, i) => {
    const v = verdict(s, t);
    const detail =
      t.sales.competitionKickoff(s.competition, shown(s.kickoff), shown(s.opened)) +
      (s.max !== null ? t.sales.most(s.max) : "");
    return html`<li data-i="${i}" class="${v.open ? "open" : ""}"><button type="button" class="pick"><span class="t"><b>${s.match}</b><span class="badge${v.open ? " open" : ""}">${v.text}</span></span><span class="s">${detail}</span></button></li>`;
  })}</ul>
<div class="panel"><h3 id="seatTitle">${t.seatTitle}</h3><div id="seats"></div></div>`;
}

/** The page body: everything except the parts the client draws (seat chart, event list). */
export function renderBody(d: PageData, config: Config): Markup {
  const t = TEXTS[config.language];
  const saleRow = (s: SaleView) => [
    s.match,
    shown(s.opened),
    s.gone ? shown(s.gone) : verdict(s, t).text,
    s.hours,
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
    d.reopenings.map((r) => [r.match, shown(r.at), r.max, shown(r.gone), r.hours ?? t.reopenings.stillOn]),
    [2, 4],
  ),
)}
${section(t.windows.heading, d.windows, () =>
  table(
    t.windows.columns,
    d.windows.map((w) => [
      w.match,
      shown(w.kickoff),
      `${w.from}–${w.to} (${w.every || "?"})`,
      windowStates(w, t),
    ]),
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

/** The data and texts the client needs: the sales' seat series and the event list. */
export function clientData(d: PageData, config: Config) {
  const t = TEXTS[config.language];
  const texts: ClientTexts = {
    events: t.events,
    states: t.states,
    allEvents: t.allEvents,
    allSellers: t.allSellers,
    seats: t.seats,
    listInfo: t.listInfo,
    seatTitle: t.seatTitle,
    noSeats: t.noSeats,
    kickoff: t.kickoff,
  };
  return {
    away: d.away.map((s) => ({ match: s.match, kickoff: s.kickoff, series: s.series })),
    events: d.events,
    texts,
  };
}
