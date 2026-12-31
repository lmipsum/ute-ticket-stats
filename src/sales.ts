// The section on away tickets: the sales, their sell-through, timeline, outcomes and times.
import { hbars, type Item, type Span, scatter, sparkline, splitBar, timeline } from "./charts.ts";
import type { Opening, PageData, SaleView } from "./data.ts";
import { daysText } from "./duration.ts";
import { html, type Markup } from "./html.ts";
import { at, panel, took, verdict } from "./markup.ts";
import type { Texts } from "./texts.ts";
import { shown } from "./time.ts";

/** Below this many sold-out sales a scatter would show noise, not a relation. */
export const SCATTER_MIN_SALES = 15;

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

/** A match as a link target (the sale list's ids, the page's #fragment): lowercase, ASCII, dashed. */
export const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Each sale from its opening to kickoff on one axis, its sell-out marked; months as ticks. */
function salesTimeline(away: readonly SaleView[], t: Texts): Markup | null {
  const spans: Span[] = away.flatMap((s) =>
    s.opened && s.kickoff
      ? [
          {
            label: s.match,
            start: at(s.opened),
            end: at(s.kickoff),
            mark: s.gone ? at(s.gone) : null,
            tip: t.timeline.tip(
              s.match,
              shown(s.opened),
              s.gone ? `${t.timeline.sold} ${shown(s.gone)}` : `${t.timeline.kickoff} ${shown(s.kickoff)}`,
            ),
          },
        ]
      : [],
  );
  if (!spans.length) return null;
  const from = new Date(Math.min(...spans.map((s) => s.start)));
  const ticks: { at: number; label: string }[] = [];
  const month = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  for (; ticks.length < 24; month.setUTCMonth(month.getUTCMonth() + 1))
    ticks.push({ at: month.getTime(), label: `${String(month.getUTCMonth() + 1).padStart(2, "0")}.` });
  return timeline(spans, ticks);
}

export function sales(d: PageData, t: Texts): Markup {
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
    const seats = sparkline(
      s.series.map(([, n]) => n),
      s.match,
    );
    return html`<li data-i="${i}" id="${slug(s.match)}" class="${v.open ? "open" : ""}"><button type="button" class="pick"><span class="t"><b>${s.match}</b><span class="badge${v.open ? " open" : ""}">${v.text}</span></span><span class="s">${detail}</span>${seats}</button></li>`;
  })}</ul>
<div class="panel"><div class="panel-head"><h3 id="seatTitle">${t.seatTitle}</h3><span class="actions"><button type="button" class="ghost" id="play">▶ ${t.play}</button><button type="button" class="ghost" id="share">${t.share}</button></span></div><div id="seats"></div></div>
${panel(t.timeline.heading, salesTimeline(d.away, t))}
${panel(t.sales.outcomes, splitBar(outcomes(d.away, t)))}
${panel(t.sales.sellOutTimes, times.length ? hbars(times) : null)}
${panel(
  t.sales.scatter,
  points.length >= SCATTER_MIN_SALES ? scatter(points, t.sales.daysBefore, t.sales.hoursToSellOut) : null,
)}`;
}
