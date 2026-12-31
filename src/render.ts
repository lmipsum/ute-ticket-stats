import { median } from "d3-array";
import type { Opening, PageData, SaleView } from "./data.ts";
import { html, type Markup, raw } from "./html.ts";

const DAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"];
const STATES: Record<string, string> = {
  open: "kapható",
  blocked: "lezárva",
  closed: "zárva",
  expired: "lejárt",
  on_sale: "árusítás",
};

/** A local "YYYY-MM-DDTHH:MM" as the page shows it. */
export const shown = (t: string | null | undefined) => (t ? t.replace("T", " ") : "–");

/** A sale's outcome in words, and whether its tickets can still be bought. */
export function verdict(s: SaleView): { text: string; open: boolean } {
  if (s.status === "sold") return { text: `elfogyott ${s.hours} óra alatt`, open: false };
  if (s.status === "kickoff")
    return { text: `kezdéskor zárult${s.last ? `, ${s.last} hely maradt` : ""}`, open: false };
  if (s.status === "open") return { text: "kapható", open: true };
  return { text: "nincs adat", open: false };
}

export function table(head: string[], rows: unknown[][], numeric: number[] = []): Markup {
  if (!rows.length) return html`<p class="muted">Még nincs adat.</p>`;
  const cls = (i: number) => raw(numeric.includes(i) ? ' class="n"' : "");
  return html`<div class="scroll"><table><thead><tr>${head.map((h, i) => html`<th${cls(i)}>${h}</th>`)}</tr></thead><tbody>${rows.map(
    (r) => html`<tr>${r.map((c, i) => html`<td${cls(i)}>${c ?? "–"}</td>`)}</tr>`,
  )}</tbody></table></div>`;
}

function tiles(d: PageData): Markup {
  const sold = d.away.filter((s) => s.status === "sold").map((s) => s.hours ?? 0);
  const days = d.openings.map((o) => o.days).filter((x): x is number => x !== null);
  const items: [string | number, string][] = [
    [d.matches, "figyelt meccs"],
    [d.away.length, "idegenbeli árusítás"],
    [sold.length ? `${(median(sold) ?? 0).toFixed(0)} óra` : "–", "medián idő az elfogyásig"],
    [days.length ? `${(median(days) ?? 0).toFixed(0)} nap` : "–", "medián nyitás a meccs előtt"],
  ];
  return html`<div class="tiles">${items.map(([v, l]) => html`<div class="tile"><b>${v}</b><span>${l}</span></div>`)}</div>`;
}

/** Horizontal bars as HTML, so the labels keep their size on any screen. */
function barsByClub(openings: readonly Opening[]): Markup {
  const groups = new Map<string, number[]>();
  for (const o of openings) if (o.days !== null) groups.set(o.club, [...(groups.get(o.club) ?? []), o.days]);
  const clubs = [...groups]
    .map(([club, days]) => ({ club, n: days.length, v: Number((median(days) ?? 0).toFixed(1)) }))
    .sort((a, b) => b.v - a.v);
  if (!clubs.length) return html`<p class="muted">Még nincs adat.</p>`;
  const max = Math.max(...clubs.map((c) => c.v), 1);
  return html`<div class="hbars">${clubs.map(
    (c) =>
      html`<div class="hbar" data-tip="${c.club}: ${c.n} nyitás, medián ${c.v} nap"><span class="label">${c.club}</span><span class="track"><i style="width:${((100 * c.v) / max).toFixed(1)}%"></i></span><span class="val">${c.v}</span></div>`,
  )}</div>`;
}

/** Vertical bars as HTML: counts per hour or weekday. */
function columns(labels: string[], values: number[], every = 1): Markup {
  const max = Math.max(...values, 1);
  return html`<div class="cols" style="--n:${labels.length}">${values.map(
    (v, i) =>
      html`<div class="col" data-tip="${labels[i]}: ${v} nyitás"><i style="height:${((100 * v) / max).toFixed(1)}%"></i><span>${i % every === 0 ? labels[i] : ""}</span></div>`,
  )}</div>`;
}

function openingsSection(d: PageData): Markup {
  const hours = Array<number>(24).fill(0);
  const days = Array<number>(7).fill(0);
  for (const o of d.openings) {
    hours[o.hour] = (hours[o.hour] ?? 0) + 1;
    days[o.weekday] = (days[o.weekday] ?? 0) + 1;
  }
  return html`<h2>Mikor nyit a jegyárusítás</h2>
<div class="panel"><h3>Nyitás a meccs előtt (nap, medián, hazai klub szerint)</h3>${barsByClub(d.openings)}</div>
<div class="row2"><div class="panel"><h3>Nyitás órája</h3>${columns(
    [...Array(24).keys()].map((h) => `${h}:00`),
    hours,
    6,
  )}</div><div class="panel"><h3>Nyitás napja</h3>${columns(DAYS, days)}</div></div>
<details><summary>Táblázat</summary>${table(
    ["Meccs", "Nyitás (észlelve)", "Nap a meccs előtt"],
    d.openings.map((o) => [o.match, shown(o.at), o.days?.toFixed(1)]),
    [2],
  )}</details>`;
}

function salesSection(d: PageData): Markup {
  if (!d.away.length) return html`<h2>Vendégjegy idegenben</h2><p class="muted">Még nincs adat.</p>`;
  return html`<h2>Vendégjegy idegenben</h2>
<ul class="sales">${d.away.map((s, i) => {
    const v = verdict(s);
    return html`<li data-i="${i}" class="${v.open ? "open" : ""}"><button type="button" class="pick"><span class="t"><b>${s.match}</b><span class="badge${v.open ? " open" : ""}">${v.text}</span></span><span class="s">${s.competition} · kezdés ${shown(s.kickoff)} · először kapható ${shown(s.opened)}${s.max !== null ? ` · legtöbb szabad hely ${s.max}` : ""}</span></button></li>`;
  })}</ul>
<div class="panel"><h3 id="seatTitle">Szabad vendéghelyek</h3><div id="seats"></div></div>`;
}

const windowText = (text: string) =>
  text
    .replace(/\b(open|blocked|closed|expired)\b/g, (m) => STATES[m] ?? m)
    .replace("nincs", "nincs változás");

/** The page body: everything except the parts the client draws (seat chart, event list). */
export function renderBody(d: PageData): Markup {
  const saleRow = (s: SaleView) => [
    s.match,
    shown(s.opened),
    s.gone ? shown(s.gone) : verdict(s).text,
    s.hours,
    s.max,
  ];
  return html`<h1>UTE jegystatisztika</h1>
<p class="meta">${d.count ? `${d.count} esemény · ${d.first?.slice(0, 10)} – ${shown(d.last)} · Budapest idő` : "Még nincs esemény."}</p>
${tiles(d)}
${openingsSection(d)}
${salesSection(d)}
<h2>Fenntartott szektorok</h2>
${table(["Meccs", "Először kapható", "Elfogyott", "Órák", "Szabad hely (max)"], d.reserved.map(saleRow), [3, 4])}
<h2>Újranyitások</h2>
${table(
  ["Meccs", "Újra kapható", "Szabad hely (max)", "Újra elfogyott", "Órák"],
  d.reopenings.map((r) => [r.match, shown(r.at), r.max, shown(r.gone), r.hours ?? "még kapható"]),
  [2, 4],
)}
<h2>Meccs körüli sűrítés</h2>
${table(
  ["Meccs", "Kezdés", "Ablak", "Állapot: elején → változások → végén"],
  d.windows.map((w) => [w.match, w.kickoff, w.window, windowText(`${w.start} → ${w.changes} → ${w.end}`)]),
)}
<h2>Események</h2>
<div class="filters"><select id="fEvent" aria-label="Esemény"></select><select id="fSeller" aria-label="Jegyoldal"></select><input id="fText" type="search" placeholder="Meccs keresése" aria-label="Meccs keresése"></div>
<ul class="ev" id="events"></ul>
<div class="pager"><button id="prev" type="button" aria-label="Előző oldal">‹</button><span id="pageInfo"></span><button id="next" type="button" aria-label="Következő oldal">›</button></div>
<footer>Minden új eseménnyel frissül · utoljára ${shown(d.generated)} · nyers adatok: events/ÉÉÉÉ-HH.csv</footer>`;
}

/** The data the client needs: the sales' seat series and the event list. */
export function clientData(d: PageData) {
  return {
    away: d.away.map((s) => ({ match: s.match, kickoff: s.kickoff, series: s.series })),
    events: d.events,
  };
}
