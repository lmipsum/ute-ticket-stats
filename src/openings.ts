// The section on when ticket sales open: by club, by weekday and hour, expected openings.
import { median } from "d3-array";
import { boxPlot, columns, hbars, heatmap, type Item } from "./charts.ts";
import type { Opening, PageData, Upcoming } from "./data.ts";
import { daysText } from "./duration.ts";
import { html, type Markup } from "./html.ts";
import { from, panel, table } from "./markup.ts";
import type { Texts } from "./texts.ts";
import { shown, stamp } from "./time.ts";

/** The charts below these sizes would show noise, not a shape: they appear once the data grows. */
export const HISTOGRAM_MIN_OPENINGS = 20;
export const SPREAD_MIN_CLUBS = 2;
export const SPREAD_MIN_OPENINGS = 5;

/** The opening days before kickoff, by home club. */
function openingDays(openings: readonly Opening[]): Map<string, number[]> {
  const byClub = new Map<string, number[]>();
  for (const o of openings) if (o.days !== null) byClub.set(o.club, [...(byClub.get(o.club) ?? []), o.days]);
  return byClub;
}

/** Each club's median opening before kickoff, the earliest first. */
function clubMedians(byClub: ReadonlyMap<string, number[]>, t: Texts): Item[] {
  return [...byClub]
    .map(([club, days]) => {
      const v = median(days) ?? 0;
      return {
        label: club,
        value: v,
        text: daysText(v, t.locale),
        tip: t.opening(club, days.length, daysText(v, t.locale)),
      };
    })
    .sort((a, b) => b.value - a.value);
}

/** The openings counted by week before kickoff. */
function weeksBefore(days: readonly number[], t: Texts): Item[] {
  const weeks = Math.ceil((Math.max(...days, 0) + 1) / 7);
  return [...Array(weeks).keys()].map((w) => {
    const n = days.filter((x) => Math.floor(x / 7) === w).length;
    const label = t.openings.bin(w * 7, w * 7 + 6);
    return { label, value: n, text: String(n), tip: t.openingsAt(label, n) };
  });
}

/**
 * The team's coming away matches not yet on sale, each with a guess at its opening: kickoff less
 * its home club's median days before. Nothing for a club without openings to go by.
 */
function expectedOpenings(
  coming: readonly Upcoming[],
  byClub: ReadonlyMap<string, number[]>,
  t: Texts,
  zone: string,
): Markup {
  const rows = coming.flatMap((m) => {
    const days = byClub.get(m.home);
    if (m.state || !days?.length) return [];
    const before = median(days) ?? 0;
    const date = stamp(new Date(Date.parse(m.kickoffUtc) - before * 86_400_000), zone)?.slice(0, 10) ?? "";
    return [[m.match, t.expected.row(date, daysText(before, t.locale))]];
  });
  return panel(
    t.expected.heading,
    rows.length
      ? html`${table([t.openings.columns[0] ?? "", t.expected.heading], rows)}<p class="muted note">${t.expected.note}</p>`
      : null,
  );
}

export function openings(d: PageData, t: Texts, zone: string): Markup {
  const byClub = openingDays(d.openings);
  const days = [...byClub.values()].flat();
  const count = (weekday: number, hour: number) =>
    d.openings.filter((o) => o.weekday === weekday && o.hour === hour).length;
  const spread = [...byClub].filter(([, v]) => v.length >= SPREAD_MIN_OPENINGS);
  return html`${panel(t.openings.byClub, hbars(clubMedians(byClub, t)))}
${panel(
  t.openings.heatmap,
  heatmap(
    t.days,
    24,
    (r, c) => ({ value: count(r, c), tip: t.openingsAt(`${t.days[r]} ${c}:00`, count(r, c)) }),
    new Map([0, 6, 12, 18].map((h) => [h, `${h}:00`])),
  ),
)}
${panel(t.openings.histogram, days.length >= HISTOGRAM_MIN_OPENINGS ? columns(weeksBefore(days, t)) : null)}
${panel(
  t.openings.spread,
  spread.length >= SPREAD_MIN_CLUBS
    ? boxPlot(
        spread.map(([club, values]) => ({
          label: club,
          values,
          tip: t.opening(club, values.length, daysText(median(values) ?? 0, t.locale)),
        })),
      )
    : null,
)}
${expectedOpenings(d.upcoming, byClub, t, zone)}
<details><summary>${t.openings.table}</summary>${table(
    t.openings.columns,
    d.openings.map((o) => [
      o.match,
      shown(o.at),
      o.days === null ? null : daysText(o.days, t.locale, from(o.at)),
    ]),
    [2],
  )}</details>`;
}
