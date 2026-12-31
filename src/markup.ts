// The page's shared markup helpers: sections, panels, tables, a sale's outcome in words.
import type { SaleView } from "./data.ts";
import { hoursText } from "./duration.ts";
import { html, type Markup, raw } from "./html.ts";
import type { Texts } from "./texts.ts";
import { stampInstant } from "./time.ts";

/** A stamp as an instant to count calendar months from; its zone does not matter for that. */
export const from = (stamp: string | null) => (stamp ? stampInstant(stamp) : undefined);

/** Hours from `start`, in words; null when there are none. */
export const took = (hours: number | null, start: string | null, t: Texts) =>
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

/** A section, with the id the section bar links to, only when it has rows. */
export const section = (id: string, heading: string, rows: unknown[], body: () => Markup) =>
  rows.length ? html`<h2 id="${id}">${heading}</h2>${body()}` : html``;

/** A stamp as milliseconds, for an axis: only the order and distance of stamps matter there. */
export const at = (stamp: string) => stampInstant(stamp).getTime();

/** A panel with its title, or nothing when the chart has nothing to show. */
export const panel = (title: string, chart: Markup | null) =>
  chart ? html`<div class="panel"><h3>${title}</h3>${chart}</div>` : html``;
