// The page body: the overview on top, then each section, from the page data.
import { median } from "d3-array";
import { calendar, sparkline } from "./charts.ts";
import { HIDDEN_EVENTS } from "./client-data.ts";
import type { Config } from "./config.ts";
import type { PageData, SaleView } from "./data.ts";
import { daysText, hoursText } from "./duration.ts";
import { html, type Markup, raw } from "./html.ts";
import { section, table, took, verdict } from "./markup.ts";
import { openings } from "./openings.ts";
import { sales } from "./sales.ts";
import { TEXTS, type Texts } from "./texts.ts";
import { shown } from "./time.ts";

function tiles(d: PageData, t: Texts): Markup {
  const sold = d.away.filter((s) => s.status === "sold").map((s) => s.hours ?? 0);
  const days = d.openings.map((o) => o.days).filter((x): x is number => x !== null);
  // A plain number counts up as it comes into view (client/reveal.ts); words stay as they are.
  const items: [string | number, string][] = [
    [d.matches, t.tiles.matches],
    [d.away.length, t.tiles.sales],
    [sold.length ? hoursText(median(sold) ?? 0, t.locale) : "–", t.tiles.hoursToSellOut],
    [days.length ? daysText(median(days) ?? 0, t.locale) : "–", t.tiles.daysBefore],
  ];
  return html`<div class="tiles">${items.map(
    ([v, l]) =>
      html`<div class="tile"><b${typeof v === "number" ? raw(` data-count="${v}"`) : raw("")}>${v}</b><span>${l}</span></div>`,
  )}</div>`;
}

/** The team's next away match: its state now, the countdown to kickoff, its sale's seat trend. */
function nextMatch(d: PageData, t: Texts): Markup {
  const m = d.upcoming[0];
  if (!m) return html``;
  const sale = d.away.find((s) => s.match === m.match);
  const state = sale
    ? verdict(sale, t)
    : { text: m.state ? (t.states[m.state] ?? m.state) : t.nextMatch.notOnSale, open: m.state === "open" };
  const seats = m.seats === null ? "" : ` · ${t.nextMatch.seats(m.seats)}`;
  const trend = sale
    ? sparkline(
        sale.series.map(([, n]) => n),
        m.match,
      )
    : html``;
  return html`<section class="next${state.open ? " open" : ""}"><p class="eyebrow">${t.nextMatch.heading}</p><p class="match">${m.match}</p><p class="muted">${m.competition} · ${m.venue} · ${shown(m.kickoff)}</p><p class="state"><span class="badge${state.open ? " open" : ""}">${state.text}${seats}</span>${trend}</p><p class="countdown" data-at="${m.kickoffUtc}"></p></section>`;
}

/** Events per day over the season, of the kinds the list shows. */
function season(d: PageData, t: Texts): Markup {
  const days = new Map<string, number>();
  for (const [time, event] of d.events)
    if (time && !HIDDEN_EVENTS.has(event))
      days.set(time.slice(0, 10), (days.get(time.slice(0, 10)) ?? 0) + 1);
  if (!days.size || !d.first || !d.last) return html``;
  const cells = new Map([...days].map(([date, n]) => [date, { value: n, tip: t.season.tip(date, n) }]));
  return calendar(d.first.slice(0, 10), d.last.slice(0, 10), cells, t.days);
}

/** The bar of links to the page's sections, for the sections it has. */
function sectionBar(links: readonly [string, string, unknown[]][], t: Texts): Markup {
  const present = links.filter(([, , rows]) => rows.length);
  return present.length > 1
    ? html`<nav class="toc" aria-label="${t.nav}">${present.map(([id, label]) => html`<a href="#${id}">${label}</a>`)}</nav>`
    : html``;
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
  const listed = d.events.filter(([, event]) => !HIDDEN_EVENTS.has(event));
  const links: [string, string, unknown[]][] = [
    ["openings", t.openings.heading, d.openings],
    ["sales", t.sales.heading, d.away],
    ["reserved", t.reserved.heading, d.reserved],
    ["reopenings", t.reopenings.heading, d.reopenings],
    ["season", t.season.heading, listed],
    ["events", t.eventsHeading, listed],
  ];
  return html`<h1>${config.title}</h1>
<p class="meta">${config.team} · ${meta}</p>
${sectionBar(links, t)}
${nextMatch(d, t)}
${d.count ? tiles(d, t) : html``}
${section("openings", t.openings.heading, d.openings, () => openings(d, t, config.timeZone))}
${section("sales", t.sales.heading, d.away, () => sales(d, t))}
${section("reserved", t.reserved.heading, d.reserved, () => table(t.reserved.columns, d.reserved.map(saleRow), [3, 4]))}
${section("reopenings", t.reopenings.heading, d.reopenings, () =>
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
${section("season", t.season.heading, listed, () => html`<div class="panel">${season(d, t)}</div>`)}
${section(
  "events",
  t.eventsHeading,
  listed,
  () => html`<div class="filters"><select id="fEvent" aria-label="${t.eventFilter}"></select><select id="fSeller" aria-label="${t.sellerFilter}"></select><input id="fText" type="search" placeholder="${t.searchMatch}" aria-label="${t.searchMatch}"></div>
<ul class="ev" id="event-rows"></ul>
<div class="pager"><button id="prev" type="button" aria-label="${t.previous}">‹</button><span id="pageInfo"></span><button id="next" type="button" aria-label="${t.next}">›</button></div>`,
)}
<footer>${t.footer(shown(d.generated))}</footer>`;
}
