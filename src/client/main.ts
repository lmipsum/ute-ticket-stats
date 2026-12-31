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

/** The chosen sale's free seats, loaded once, then drawn. */
async function showSeats(i: number): Promise<void> {
  const sale = data.away[i];
  const box = $("seats");
  $("seatTitle").textContent = sale ? `${T.seatTitle} – ${sale.match}` : T.seatTitle;
  if (sale?.seats && !seriesCache.has(sale.seats)) {
    box.innerHTML = `<p class="muted">${esc(T.loading)}</p>`;
    try {
      seriesCache.set(sale.seats, await load<Point[]>(sale.seats));
    } catch {
      failed(box, () => showSeats(i));
      return;
    }
  }
  if (i === chosen) renderSeats(i);
}

/** The chosen sale's free seats as a step line, with the kickoff and a crosshair. */
function renderSeats(i: number): void {
  const sale = data.away[i];
  const box = $("seats");
  const pts = ((sale?.seats && seriesCache.get(sale.seats)) || [])
    .filter((p): p is [string, number] => p[0] !== null)
    .map(([t, v]) => [ms(t), v]);
  if (!sale || !pts.length) {
    box.innerHTML = `<p class="muted">${esc(T.noSeats)}</p>`;
    return;
  }
  const first = pts[0] as number[];
  const k = sale.kickoff ? ms(sale.kickoff) : null;
  const t0 = first[0] as number;
  const t1 = Math.max((pts.at(-1) as number[])[0] as number, k ?? 0);
  const max = Math.max(...pts.map((p) => p[1] as number), 1);
  // In pixels: the width it gets, the height, the gutter for the seat axis, the baseline, the
  // room kept above and right of the line.
  const W = box.clientWidth || 700;
  const H = 220;
  const L = 40;
  const B = 190;
  const PAD = 10;
  const x = (t: number) => L + ((W - L - PAD) * (t - t0)) / Math.max(t1 - t0, 1);
  const y = (v: number) => B - ((B - PAD) * v) / max;
  const day = (t: number) => `${new Date(t).toISOString().slice(5, 10).replace("-", ".")}.`;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(sale.match)}">`;
  for (let n = 0; n <= 4; n++) {
    const v = Math.round((max * n) / 4);
    s += `<line class="gridline" x1="${L}" x2="${W - PAD}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  for (let n = 0; n <= 3; n++) {
    const t = t0 + ((t1 - t0) * n) / 3;
    s += `<text x="${x(t)}" y="${H - 6}" text-anchor="${n === 0 ? "start" : n === 3 ? "end" : "middle"}">${day(t)}</text>`;
  }
  let d = `M${x(t0)},${y(first[1] as number)}`;
  for (const [t, v] of pts.slice(1)) d += `H${x(t as number)}V${y(v as number)}`;
  s += `<path class="line" d="${d}"/>`;
  if (k)
    s += `<line class="kick" x1="${x(k)}" x2="${x(k)}" y1="${PAD}" y2="${B}"/><text x="${x(k) - 4}" y="20" text-anchor="end">${esc(T.kickoff)}</text>`;
  s += `<line id="cross" class="axis" y1="${PAD}" y2="${B}" style="display:none"/><circle id="dot" r="4" style="display:none"/>`;
  s += `<rect id="hit" x="${L}" y="0" width="${W - L - PAD}" height="${B}" fill="transparent"/></svg>`;
  box.innerHTML = s;
  const svg = box.querySelector("svg") as SVGSVGElement;
  const cross = $("cross") as unknown as SVGLineElement;
  const dot = $("dot") as unknown as SVGCircleElement;
  const hit = $("hit") as unknown as SVGRectElement;
  hit.addEventListener("mousemove", (e) => {
    const r = svg.getBoundingClientRect();
    const t = t0 + ((t1 - t0) * (((e.clientX - r.left) * W) / r.width - L)) / (W - L - PAD);
    let p = first;
    for (const q of pts) if ((q[0] as number) <= t) p = q;
    const cx = String(x(Math.min(Math.max(t, t0), t1)));
    cross.setAttribute("x1", cx);
    cross.setAttribute("x2", cx);
    cross.style.display = "";
    dot.setAttribute("cx", cx);
    dot.setAttribute("cy", String(y(p[1] as number)));
    dot.style.display = "";
    showTip(e, `${shown(new Date(t).toISOString().slice(0, 16))} · ${fill(T.seats, { n: p[1] as number })}`);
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
  void showSeats(i);
}
for (const li of sales) li.addEventListener("click", () => choose(Number(li.dataset.i)));
if (sales.length) choose(chosen);
addEventListener("resize", () => sales.length && renderSeats(chosen));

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
