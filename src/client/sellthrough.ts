// The sell-through chart: every sale's share sold since its opening, the chosen one stressed.
import { $, data, esc, failed, fill, hideTip, load, ms, showTip, T } from "./common.ts";

type Point = [string | null, number];

const seriesCache = new Map<string, Point[]>();
const HOUR_MS = 3_600_000;
let chosen = 0;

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
function afterOpening(hours: number): string {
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
  // pathLength="1" lets the CSS draw the chosen line from its start, whatever its length.
  if (own.length) svg += `<path class="line draw" pathLength="1" d="${path(own)}"/>`;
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
    showTip(
      e,
      fill(T.sellPoint, { seats: p[2], sold: Math.round(p[1]), after: afterOpening(Math.max(h, 0)) }),
    );
  });
  hit.addEventListener("mouseleave", () => {
    hideTip();
    cross.style.display = "none";
    dot.style.display = "none";
  });
}

/** The list of sales picks the sale the chart stresses; the first with seat counts to begin with. */
export function sellThrough(): void {
  const sales = document.querySelectorAll<HTMLLIElement>(".sales li");
  chosen = Math.max(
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
}
