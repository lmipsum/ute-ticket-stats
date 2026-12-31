// The page's interactive parts: the seat chart of the chosen sale, the event list's filters and
// pages, and the tooltips. Everything else arrives prerendered.

import { escapeHtml as esc } from "../html.ts";
import type { ClientData, EventRow } from "../render.ts";
import { shown } from "../time.ts";

type Point = [string | null, number];

const PAGE_SIZE = 25;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
// Local wall-clock stamps compared as if UTC: only the distances on the axis matter.
const ms = (t: string) => Date.parse(`${t}:00Z`);

const data = JSON.parse($("data").textContent ?? "{}") as ClientData;
const T = data.texts;
/** A data file of the page; a failed request rejects, so the caller can offer a retry. */
async function load<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** A failure in `box`, with a button that runs `again`. */
function failed(box: HTMLElement, again: () => void): void {
  box.innerHTML = `<p class="muted">${esc(T.loadFailed)} <button type="button" class="retry">${esc(T.retry)}</button></p>`;
  box.querySelector("button")?.addEventListener("click", again);
}

/** A text with its "{name}" places filled. */
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (slot, name: string) => String(values[name] ?? slot));
const tip = $("tip");

function showTip(e: MouseEvent, text: string): void {
  tip.textContent = text;
  tip.style.display = "block";
  tip.style.left = `${Math.min(e.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${e.clientY - 34}px`;
}
const hideTip = () => {
  tip.style.display = "none";
};

document.addEventListener("mousemove", (e) => {
  const el = (e.target as Element).closest<HTMLElement>("[data-tip]");
  if (el?.dataset.tip) showTip(e, el.dataset.tip);
  else if (!(e.target as Element).closest("#seats")) hideTip();
});

const seriesCache = new Map<string, Point[]>();
const HOUR_MS = 3_600_000;

/** Every sale's seat series, loaded once, then the chart drawn. */
async function showSeats(): Promise<void> {
  const box = $("seats");
  const missing = data.away.map((s) => s.seats).filter((f): f is string => !!f && !seriesCache.has(f));
  if (missing.length) {
    box.innerHTML = `<p class="muted">${esc(T.loading)}</p>`;
    try {
      await Promise.all(missing.map(async (f) => seriesCache.set(f, await load<Point[]>(f))));
    } catch {
      failed(box, () => showSeats());
      return;
    }
  }
  renderSeats();
}

/** Hours as words, e.g. "2 nap és 4 óra"; the browser says it in the page's language. */
function hoursText(hours: number): string {
  const days = Math.floor(hours / 24);
  const rest = Math.round(hours - days * 24);
  const parts = Object.fromEntries(Object.entries({ days, hours: rest }).filter(([, v]) => v));
  return new Intl.DurationFormat(T.locale, { style: "long" }).format(
    Object.keys(parts).length ? parts : { hours: 0 },
  );
}

/**
 * Every sale's share sold since its opening as a step line, the chosen one stressed with its
 * kickoff and a crosshair: comparable whatever the size of the away sector.
 */
function renderSeats(): void {
  const box = $("seats");
  const sale = data.away[chosen];
  $("seatTitle").textContent = sale ? `${T.seatTitle} – ${sale.match}` : T.seatTitle;
  // Per sale: [hours since opening, percent sold, free seats].
  const lines = data.away.map((s) => {
    const series = (s.seats && seriesCache.get(s.seats)) || [];
    const start = s.opened ? ms(s.opened) : null;
    const most = Math.max(...series.map(([, v]) => v), 0);
    if (start === null || !most) return [];
    return series
      .filter((p): p is [string, number] => p[0] !== null)
      .map(([t, v]) => [Math.max(0, (ms(t) - start) / HOUR_MS), 100 * (1 - v / most), v] as const);
  });
  const own = lines[chosen] ?? [];
  if (!lines.some((l) => l.length)) {
    box.innerHTML = `<p class="muted">${esc(T.noSeats)}</p>`;
    return;
  }
  const kickoff = sale?.kickoff && sale.opened ? (ms(sale.kickoff) - ms(sale.opened)) / HOUR_MS : null;
  const end = Math.max(...lines.flat().map(([h]) => h), kickoff ?? 0, 1);
  // In pixels: the width it gets, the height, the gutter for the percent axis, the baseline, the
  // room kept above and right of the lines.
  const W = box.clientWidth || 700;
  const H = 220;
  const L = 40;
  const B = 190;
  const PAD = 10;
  const x = (h: number) => L + ((W - L - PAD) * h) / end;
  const y = (pct: number) => B - ((B - PAD) * pct) / 100;
  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(T.seatTitle)}">`;
  for (const pct of [0, 25, 50, 75, 100])
    svg += `<line class="gridline" x1="${L}" x2="${W - PAD}" y1="${y(pct)}" y2="${y(pct)}"/><text x="${L - 6}" y="${y(pct) + 4}" text-anchor="end">${pct}%</text>`;
  const step = Math.max(1, Math.ceil(end / 24 / 4));
  for (let day = 0; day * 24 <= end; day += step)
    svg += `<text x="${x(day * 24)}" y="${H - 6}" text-anchor="${day ? "middle" : "start"}">${esc(fill(T.dayTick, { n: day + 1 }))}</text>`;
  const path = (l: readonly (readonly [number, number, number])[]) => {
    const [first, ...rest] = l;
    if (!first) return "";
    let d = `M${x(first[0])},${y(first[1])}`;
    for (const [h, pct] of rest) d += `H${x(h)}V${y(pct)}`;
    return d;
  };
  lines.forEach((l, i) => {
    if (i !== chosen && l.length) svg += `<path class="line dim" d="${path(l)}"/>`;
  });
  if (own.length) svg += `<path class="line" d="${path(own)}"/>`;
  if (kickoff !== null)
    svg += `<line class="kick" x1="${x(kickoff)}" x2="${x(kickoff)}" y1="${PAD}" y2="${B}"/><text x="${x(kickoff) - 4}" y="20" text-anchor="end">${esc(T.kickoff)}</text>`;
  svg += `<line id="cross" class="axis" y1="${PAD}" y2="${B}" style="display:none"/><circle id="dot" r="4" style="display:none"/>`;
  svg += `<rect id="hit" x="${L}" y="0" width="${W - L - PAD}" height="${B}" fill="transparent"/></svg>`;
  box.innerHTML = svg;
  if (!own.length) return;
  const chart = box.querySelector("svg") as SVGSVGElement;
  const cross = $("cross") as unknown as SVGLineElement;
  const dot = $("dot") as unknown as SVGCircleElement;
  const hit = $("hit") as unknown as SVGRectElement;
  hit.addEventListener("mousemove", (e) => {
    const r = chart.getBoundingClientRect();
    const h = (end * (((e.clientX - r.left) * W) / r.width - L)) / (W - L - PAD);
    let p = own[0] as (typeof own)[number];
    for (const q of own) if (q[0] <= h) p = q;
    const cx = String(x(Math.min(Math.max(h, 0), end)));
    cross.setAttribute("x1", cx);
    cross.setAttribute("x2", cx);
    cross.style.display = "";
    dot.setAttribute("cx", cx);
    dot.setAttribute("cy", String(y(p[1])));
    dot.style.display = "";
    showTip(e, fill(T.sellPoint, { seats: p[2], sold: Math.round(p[1]), after: hoursText(Math.max(h, 0)) }));
  });
  hit.addEventListener("mouseleave", () => {
    hideTip();
    cross.style.display = "none";
    dot.style.display = "none";
  });
}

const sales = document.querySelectorAll<HTMLLIElement>(".sales li");
let chosen = Math.max(
  0,
  data.away.findIndex((s) => s.seats),
);
function choose(i: number): void {
  chosen = i;
  for (const li of sales) li.classList.toggle("on", Number(li.dataset.i) === i);
  void showSeats();
}
for (const li of sales) li.addEventListener("click", () => choose(Number(li.dataset.i)));
if (sales.length) choose(chosen);
addEventListener("resize", () => sales.length && renderSeats());

/**
 * The event list: newest first, PAGE_SIZE a page; a page without events has none. Months load as
 * the pages reach them; a filter needs every month, so it loads them all first.
 */
if (document.getElementById("events")) {
  const fEvent = $<HTMLSelectElement>("fEvent");
  const fSeller = $<HTMLSelectElement>("fSeller");
  const fText = $<HTMLInputElement>("fText");
  const list = $("events");
  const options = (all: string, values: string[], names: Record<string, string> = {}) =>
    `<option value="">${all}</option>${values.map((v) => `<option value="${esc(v)}">${esc(names[v] ?? v)}</option>`).join("")}`;
  fEvent.innerHTML = options(T.allEvents, data.kinds, T.events);
  fSeller.innerHTML = options(
    T.allSellers,
    Object.keys(data.sellers).sort(),
    Object.fromEntries(Object.entries(data.sellers).map(([key, s]) => [key, s.label])),
  );
  /** A ticket site as its icon, named on hover; by its key when it has none. */
  const seller = (key: string) => {
    const s = data.sellers[key];
    return s ? `<img class="site" src="${s.icon}" alt="${esc(s.label)}" title="${esc(s.label)}">` : esc(key);
  };
  const months: (EventRow[] | undefined)[] = data.months.map(() => undefined);
  const total = data.months.reduce((n, m) => n + m.count, 0);
  /** Loads months, newest first, until `rows` rows are at hand (all of them for Infinity). */
  async function loadRows(rows: number): Promise<EventRow[]> {
    const loaded: EventRow[] = [];
    for (const [i, month] of data.months.entries()) {
      if (loaded.length >= rows) break;
      months[i] ??= await load<EventRow[]>(month.file);
      loaded.push(...(months[i] ?? []));
    }
    return loaded;
  }
  let page = 0;
  async function renderEvents(): Promise<void> {
    const q = fText.value.toLowerCase();
    const filtered = Boolean(fEvent.value || fSeller.value || q);
    let rows: EventRow[];
    try {
      rows = await loadRows(filtered ? Number.POSITIVE_INFINITY : (page + 1) * PAGE_SIZE);
    } catch {
      failed(list, () => renderEvents());
      return;
    }
    if (filtered)
      rows = rows.filter(
        (e) =>
          (!fEvent.value || e[1] === fEvent.value) &&
          (!fSeller.value || e[2] === fSeller.value) &&
          (!q || e[3].toLowerCase().includes(q)),
      );
    const count = filtered ? rows.length : total;
    const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    list.innerHTML = rows
      .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
      .map((e) => {
        const detail = [e[3], T.states[e[4]] ?? e[4], e[5] !== "" ? fill(T.seats, { n: e[5] }) : ""]
          .filter(Boolean)
          .join(" · ");
        return `<li><div class="a"><b>${esc(T.events[e[1]] ?? e[1])}</b><span class="muted">${esc(shown(e[0]))}</span></div><div class="b">${e[2] ? seller(e[2]) : ""}${esc(detail)}</div></li>`;
      })
      .join("");
    $("pageInfo").textContent = fill(T.listInfo, { count, page: page + 1, pages });
    $<HTMLButtonElement>("prev").disabled = page === 0;
    $<HTMLButtonElement>("next").disabled = page >= pages - 1;
  }
  for (const el of [fEvent, fSeller, fText])
    el.addEventListener("input", () => {
      page = 0;
      void renderEvents();
    });
  $("prev").addEventListener("click", () => {
    page--;
    void renderEvents();
  });
  $("next").addEventListener("click", () => {
    page++;
    void renderEvents();
  });
  void renderEvents();
}
