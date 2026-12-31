// The page's interactive parts: the seat chart of the chosen sale, the event list's filters and
// pages, and the tooltips. Everything else arrives prerendered.

type Point = [string | null, number];
interface ClientData {
  away: { match: string; kickoff: string | null; series: Point[] }[];
  events: [string | null, string, string, string, string, string][];
}

const EVENT_NAMES: Record<string, string> = {
  free_seats: "Szabad helyek",
  guest_state: "Vendégszektor állapota",
  listed: "Új meccs a listán",
  unlisted: "Lekerült a listáról",
  observed: "Észlelve",
  notified: "Értesítés",
  boost_started: "Gyorsítás indult",
  boost_ended: "Gyorsítás vége",
  boost_cancelled: "Gyorsítás törölve",
  guest_baseline: "Kezdőállapot",
  kickoff_window_started: "Meccs körüli sűrítés indult",
  kickoff_window_ended: "Meccs körüli sűrítés vége",
  reserved_state: "Fenntartott szektor állapota",
  reserved_free_seats: "Fenntartott szabad helyek",
  sale_started: "Árusítás indult",
};
const STATES: Record<string, string> = {
  open: "kapható",
  blocked: "lezárva",
  closed: "zárva",
  expired: "lejárt",
  on_sale: "árusítás",
};
const PAGE_SIZE = 25;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const shown = (t: string | null) => (t ? t.replace("T", " ") : "–");
// Local wall-clock stamps compared as if UTC: only the distances on the axis matter.
const ms = (t: string) => Date.parse(`${t}:00Z`);

const data = JSON.parse($("data").textContent ?? "{}") as ClientData;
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

/** The chosen sale's free seats as a step line, with the kickoff and a crosshair. */
function renderSeats(i: number): void {
  const sale = data.away[i];
  const box = $("seats");
  $("seatTitle").textContent = sale ? `Szabad vendéghelyek – ${sale.match}` : "Szabad vendéghelyek";
  const pts = (sale?.series ?? [])
    .filter((p): p is [string, number] => p[0] !== null)
    .map(([t, v]) => [ms(t), v]);
  if (!sale || !pts.length) {
    box.innerHTML = '<p class="muted">Ehhez a meccshez még nincs helyszám.</p>';
    return;
  }
  const first = pts[0] as number[];
  const k = sale.kickoff ? ms(sale.kickoff) : null;
  const t0 = first[0] as number;
  const t1 = Math.max((pts.at(-1) as number[])[0] as number, k ?? 0);
  const max = Math.max(...pts.map((p) => p[1] as number), 1);
  const W = box.clientWidth || 700;
  const H = 220;
  const L = 40;
  const B = 190;
  const x = (t: number) => L + ((W - L - 10) * (t - t0)) / Math.max(t1 - t0, 1);
  const y = (v: number) => B - ((B - 10) * v) / max;
  const day = (t: number) => `${new Date(t).toISOString().slice(5, 10).replace("-", ".")}.`;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(sale.match)}">`;
  for (let n = 0; n <= 4; n++) {
    const v = Math.round((max * n) / 4);
    s += `<line class="gridline" x1="${L}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  for (let n = 0; n <= 3; n++) {
    const t = t0 + ((t1 - t0) * n) / 3;
    s += `<text x="${x(t)}" y="${H - 6}" text-anchor="${n === 0 ? "start" : n === 3 ? "end" : "middle"}">${day(t)}</text>`;
  }
  let d = `M${x(t0)},${y(first[1] as number)}`;
  for (const [t, v] of pts.slice(1)) d += `H${x(t as number)}V${y(v as number)}`;
  s += `<path class="line" d="${d}"/>`;
  if (k)
    s += `<line class="kick" x1="${x(k)}" x2="${x(k)}" y1="10" y2="${B}"/><text x="${x(k) - 4}" y="20" text-anchor="end">kezdés</text>`;
  s += `<line id="cross" class="axis" y1="10" y2="${B}" style="display:none"/><circle id="dot" r="4" style="display:none"/>`;
  s += `<rect id="hit" x="${L}" y="0" width="${W - L - 10}" height="${B}" fill="transparent"/></svg>`;
  box.innerHTML = s;
  const svg = box.querySelector("svg") as SVGSVGElement;
  const cross = $("cross") as unknown as SVGLineElement;
  const dot = $("dot") as unknown as SVGCircleElement;
  const hit = $("hit") as unknown as SVGRectElement;
  hit.addEventListener("mousemove", (e) => {
    const r = svg.getBoundingClientRect();
    const t = t0 + ((t1 - t0) * (((e.clientX - r.left) * W) / r.width - L)) / (W - L - 10);
    let p = first;
    for (const q of pts) if ((q[0] as number) <= t) p = q;
    const cx = String(x(Math.min(Math.max(t, t0), t1)));
    cross.setAttribute("x1", cx);
    cross.setAttribute("x2", cx);
    cross.style.display = "";
    dot.setAttribute("cx", cx);
    dot.setAttribute("cy", String(y(p[1] as number)));
    dot.style.display = "";
    showTip(e, `${shown(new Date(t).toISOString().slice(0, 16))} · ${p[1]} szabad hely`);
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
  data.away.findIndex((s) => s.series.length),
);
function choose(i: number): void {
  chosen = i;
  for (const li of sales) li.classList.toggle("on", Number(li.dataset.i) === i);
  renderSeats(i);
}
for (const li of sales) li.addEventListener("click", () => choose(Number(li.dataset.i)));
if (sales.length) choose(chosen);
addEventListener("resize", () => sales.length && renderSeats(chosen));

/** The event list: newest first, filtered, PAGE_SIZE a page. */
const fEvent = $<HTMLSelectElement>("fEvent");
const fSeller = $<HTMLSelectElement>("fSeller");
const fText = $<HTMLInputElement>("fText");
const options = (all: string, values: string[], names: Record<string, string> = {}) =>
  `<option value="">${all}</option>${values.map((v) => `<option value="${esc(v)}">${esc(names[v] ?? v)}</option>`).join("")}`;
const uniq = (i: number) => [...new Set(data.events.map((e) => e[i] as string).filter(Boolean))].sort();
fEvent.innerHTML = options("Minden esemény", uniq(1), EVENT_NAMES);
fSeller.innerHTML = options("Minden jegyoldal", uniq(2));
let page = 0;
function renderEvents(): void {
  const q = fText.value.toLowerCase();
  const rows = data.events
    .filter(
      (e) =>
        (!fEvent.value || e[1] === fEvent.value) &&
        (!fSeller.value || e[2] === fSeller.value) &&
        (!q || e[3].toLowerCase().includes(q)),
    )
    .reverse();
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  page = Math.min(page, pages - 1);
  $("events").innerHTML = rows
    .slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .map((e) => {
      const detail = [e[3], e[2], STATES[e[4]] ?? e[4], e[5] !== "" ? `${e[5]} szabad hely` : ""]
        .filter(Boolean)
        .join(" · ");
      return `<li><div class="a"><b>${esc(EVENT_NAMES[e[1]] ?? e[1])}</b><span class="muted">${esc(shown(e[0]))}</span></div><div class="b">${esc(detail)}</div></li>`;
    })
    .join("");
  $("pageInfo").textContent = `${rows.length} esemény · ${page + 1}/${pages}. oldal`;
  $<HTMLButtonElement>("prev").disabled = page === 0;
  $<HTMLButtonElement>("next").disabled = page >= pages - 1;
}
for (const el of [fEvent, fSeller, fText])
  el.addEventListener("input", () => {
    page = 0;
    renderEvents();
  });
$("prev").addEventListener("click", () => {
  page--;
  renderEvents();
});
$("next").addEventListener("click", () => {
  page++;
  renderEvents();
});
renderEvents();
