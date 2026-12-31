// The prerendered charts, as HTML (and one SVG): what they show and say comes from the caller.
import { quantile } from "d3-array";
import { html, type Markup } from "./html.ts";

/** One bar, one cell or one point: its value, the text shown with it and its tooltip. */
export interface Item {
  label: string;
  value: number;
  text: string;
  tip: string;
}

const percent = (value: number, max: number) => ((100 * value) / Math.max(max, Number.EPSILON)).toFixed(1);

/** Horizontal bars as HTML, so the labels keep their size on any screen. */
export function hbars(items: readonly Item[]): Markup {
  const max = Math.max(...items.map((i) => i.value), 0);
  return html`<div class="hbars">${items.map(
    (i) =>
      html`<div class="hbar" data-tip="${i.tip}"><span class="label">${i.label}</span><span class="track"><i style="width:${percent(i.value, max)}%"></i></span><span class="val">${i.text}</span></div>`,
  )}</div>`;
}

/** Vertical bars as HTML: counts per bin, each labelled under its bar. */
export function columns(items: readonly Item[]): Markup {
  const max = Math.max(...items.map((i) => i.value), 0);
  return html`<div class="cols" style="--n:${items.length}">${items.map(
    (i) =>
      html`<div class="col" data-tip="${i.tip}"><span class="bar"><i style="height:${percent(i.value, max)}%"></i></span><span class="tick">${i.label}</span></div>`,
  )}</div>`;
}

/**
 * A grid of counts: a row per `rows` label, a cell per column, its shade by its count. `cell`
 * gives a cell's count and tooltip; `ticks` labels some columns under the grid.
 */
export function heatmap(
  rows: readonly string[],
  cols: number,
  cell: (row: number, col: number) => { value: number; tip: string },
  ticks: ReadonlyMap<number, string>,
): Markup {
  const cells = rows.map((_, r) => [...Array(cols).keys()].map((c) => cell(r, c)));
  const max = Math.max(...cells.flat().map((c) => c.value), 0);
  return html`<div class="heat" style="--cols:${cols}">${rows.map(
    (label, r) =>
      html`<span class="hl">${label}</span>${(cells[r] ?? []).map((c, col) =>
        c.value
          ? html`<i data-tip="${c.tip}" style="--a:${percent(c.value, max)}%;--c:${col}"></i>`
          : html`<i class="zero" style="--c:${col}"></i>`,
      )}`,
  )}<span></span>${[...Array(cols).keys()].map((c) => html`<span class="ht">${ticks.get(c) ?? ""}</span>`)}</div>`;
}

/** One bar split into the shares of its parts, each named with its count below. */
export function splitBar(items: readonly Item[]): Markup {
  const total = items.reduce((n, i) => n + i.value, 0);
  const parts = items.filter((i) => i.value);
  // The accent from full to light, part by part: the parts stay apart without new colours.
  const shade = (n: number) => `--a:${(100 - (70 * n) / Math.max(parts.length - 1, 1)).toFixed(0)}%`;
  return html`<div class="split">${parts.map(
    (i, n) => html`<i data-tip="${i.tip}" style="width:${percent(i.value, total)}%;${shade(n)}"></i>`,
  )}</div><ul class="legend">${parts.map(
    (i, n) => html`<li><i style="${shade(n)}"></i>${i.label}: ${i.text}</li>`,
  )}</ul>`;
}

/** Per group the spread of its values: whiskers to the least and most, a box of the middle half, the median. */
export function boxPlot(groups: readonly { label: string; values: number[]; tip: string }[]): Markup {
  const max = Math.max(...groups.flatMap((g) => g.values), 0);
  return html`<div class="hbars">${groups.map((g) => {
    const sorted = [...g.values].sort((a, b) => a - b);
    const [lo, q1, mid, q3, hi] = [0, 0.25, 0.5, 0.75, 1].map((p) => quantile(sorted, p) ?? 0) as [
      number,
      number,
      number,
      number,
      number,
    ];
    return html`<div class="hbar" data-tip="${g.tip}"><span class="label">${g.label}</span><span class="track box"><b style="left:${percent(lo, max)}%;width:${percent(hi - lo, max)}%"></b><i style="left:${percent(q1, max)}%;width:${percent(q3 - q1, max)}%"></i><u style="left:${percent(mid, max)}%"></u></span><span class="val"></span></div>`;
  })}</div>`;
}

/** Points of two measures as SVG, drawn at a phone's width; the axes are named by the caller. */
export function scatter(
  points: readonly { x: number; y: number; tip: string }[],
  xName: string,
  yName: string,
): Markup {
  const W = 340;
  const H = 200;
  const L = 34;
  const B = 172;
  const maxX = Math.max(...points.map((p) => p.x), 0);
  const maxY = Math.max(...points.map((p) => p.y), 0);
  const x = (v: number) => L + ((W - L - 8) * v) / Math.max(maxX, Number.EPSILON);
  const y = (v: number) => B - ((B - 8) * v) / Math.max(maxY, Number.EPSILON);
  return html`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${yName} / ${xName}"><line class="axis" x1="${L}" x2="${W - 8}" y1="${B}" y2="${B}"/><line class="axis" x1="${L}" x2="${L}" y1="8" y2="${B}"/>${points.map(
    (p) =>
      html`<circle class="pt" cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="5" data-tip="${p.tip}"/>`,
  )}<text x="${W - 8}" y="${H - 6}" text-anchor="end">${xName}</text><text x="${L}" y="6" text-anchor="start">${yName}</text></svg>`;
}

/** Points a sparkline keeps at most: more add bytes, not detail, at its width. */
const SPARK_POINTS = 40;

/** A tiny line of a series, scaled to its own extremes: a trend at a glance, no axes. */
export function sparkline(series: readonly number[], label: string): Markup {
  if (series.length < 2) return html``;
  const every = Math.ceil(series.length / SPARK_POINTS);
  const values = series.filter((_, i) => i % every === 0 || i === series.length - 1);
  const W = 80;
  const H = 20;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const step = W / (values.length - 1);
  const y = (v: number) => (H - 2 - ((H - 4) * (v - lo)) / Math.max(hi - lo, Number.EPSILON)).toFixed(1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${y(v)}`).join(" ");
  return html`<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}"><polyline points="${points}"/></svg>`;
}

/** A span of time on a shared axis: where it starts and ends, an optional marked moment. */
export interface Span {
  label: string;
  start: number;
  end: number;
  mark: number | null;
  tip: string;
}

/** Spans on one time axis, a row each, as HTML: when each ran, and where its mark fell. */
export function timeline(spans: readonly Span[], ticks: readonly { at: number; label: string }[]): Markup {
  const from = Math.min(...spans.map((s) => s.start));
  const to = Math.max(...spans.map((s) => s.end));
  const pos = (t: number) => percent(t - from, to - from);
  return html`<div class="timeline">${spans.map(
    (s) =>
      html`<div class="span" data-tip="${s.tip}"><span class="label">${s.label}</span><span class="track"><i style="left:${pos(s.start)}%;width:${percent(s.end - s.start, to - from)}%"></i>${s.mark === null ? html`` : html`<u style="left:${pos(s.mark)}%"></u>`}</span></div>`,
  )}<div class="axis-row"><span></span><span class="track">${ticks
    .filter((t) => t.at >= from && t.at <= to)
    .map((t) => html`<em style="left:${pos(t.at)}%">${t.label}</em>`)}</span></div></div>`;
}

/**
 * Days as a calendar of weeks, GitHub-style: a column per week, a row per weekday (Monday on
 * top), each day shaded by its count. `days` maps YYYY-MM-DD to the count and tooltip.
 */
export function calendar(
  first: string,
  last: string,
  days: ReadonlyMap<string, { value: number; tip: string }>,
  rowLabels: readonly string[],
): Markup {
  const day = (iso: string) => new Date(`${iso}T12:00:00Z`);
  const start = day(first);
  // Back to the Monday of the first week, so each column is one week.
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const cells: { iso: string; value: number; tip: string; inside: boolean }[] = [];
  for (const d = new Date(start); d <= day(last) || cells.length % 7; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    const entry = days.get(iso);
    cells.push({
      iso,
      value: entry?.value ?? 0,
      tip: entry?.tip ?? iso,
      inside: iso >= first && iso <= last,
    });
  }
  const max = Math.max(...cells.map((c) => c.value), 0);
  return html`<div class="cal" style="--weeks:${cells.length / 7}">${rowLabels.map(
    (label) => html`<span class="hl">${label}</span>`,
  )}${cells.map((c, n) =>
    !c.inside
      ? html`<i class="out" style="grid-row:${(n % 7) + 1}"></i>`
      : c.value
        ? html`<i data-tip="${c.tip}" style="grid-row:${(n % 7) + 1};--a:${percent(c.value, max)}%"></i>`
        : html`<i class="zero" style="grid-row:${(n % 7) + 1}"></i>`,
  )}</div>`;
}
