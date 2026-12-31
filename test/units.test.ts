import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { reopenings, saleEndedAtKickoff, sellOuts } from "../src/aggregate.ts";
import { calendar, sparkline, timeline } from "../src/charts.ts";
import { clientData } from "../src/client-data.ts";
import { type Config, type ConfigError, loadConfig, parseConfig } from "../src/config.ts";
import { pageData } from "../src/data.ts";
import { daysText, durationText, hoursText } from "../src/duration.ts";
import { type EventRow, num, orderEvents, parseEvents } from "../src/events.ts";
import { escapeHtml, html, raw } from "../src/html.ts";
import { table, verdict } from "../src/markup.ts";
import { HISTOGRAM_MIN_OPENINGS, SPREAD_MIN_OPENINGS } from "../src/openings.ts";
import { renderPage, scriptJson } from "../src/page.ts";
import { renderBody } from "../src/render.ts";
import { SCATTER_MIN_SALES, slug } from "../src/sales.ts";
import { TEXTS } from "../src/texts.ts";
import { localParts, parseUtc, roundHalfEven, shown, stamp } from "../src/time.ts";

const HEADER =
  "time_utc,schema,event,seller,club,club_label,fixture_id,home,away,competition,venue,kickoff_utc,days_before,on_sale,state,prev_state,free_seats,detail";
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n");
const row = (t: string, event: string, extra = "") =>
  `${t},1,${event},s,c,C,f1,Home,Away FC,Liga,Arena,2026-11-10T18:00:00Z,,,${extra}`;

describe("time", () => {
  it("shows instants in Budapest time across the clock change", () => {
    expect(stamp(new Date("2026-10-24T22:30:00Z"))).toBe("2026-10-25T00:30");
    expect(stamp(new Date("2026-10-25T02:30:00Z"))).toBe("2026-10-25T03:30");
    expect(localParts(new Date("2026-12-28T12:00:00Z"))).toMatchObject({ hour: 13, weekday: 0 });
    expect(stamp(null)).toBeNull();
  });

  it("reads UTC times strictly", () => {
    expect(parseUtc("2026-10-21T18:20:22Z")?.toISOString()).toBe("2026-10-21T18:20:22.000Z");
    expect(parseUtc("2026-10-21 18:20")).toBeNull();
    expect(parseUtc(undefined)).toBeNull();
  });

  it("rounds an exact tie to the even neighbour, as the first build did", () => {
    expect(roundHalfEven(2.25, 1)).toBe(2.2);
    expect(roundHalfEven(2.35, 1)).toBe(2.4);
    expect(roundHalfEven(-2.5)).toBe(-2);
    expect(roundHalfEven(2.5)).toBe(2);
    expect(roundHalfEven(2.6)).toBe(3);
  });
});

describe("durations", () => {
  it("tells durations in calendar months, days and hours, in either language", () => {
    expect(hoursText(32.2, "hu")).toBe("1 nap és 8 óra");
    expect(hoursText(972, "en", new Date("2026-10-16T08:18:00Z"))).toBe("1 month, 9 days, 12 hours");
    expect(hoursText(0.4, "hu")).toBe("24 perc");
    expect(daysText(43.4, "hu")).toBe("1 hónap és 12 nap");
    expect(daysText(0.3, "en")).toBe("7 hours");
    expect(durationText(0, "hu")).toBe("0 óra");
  });
});

describe("events", () => {
  it("refuses a row of another schema version", () => {
    const other = csv(row("2026-11-01T10:00:00Z", "listed").replace(",1,", ",2,"));
    expect(() => parseEvents(other)).toThrow(
      'event at 2026-11-01T10:00:00Z: schema "2", this build reads "1"',
    );
  });

  it("reads numbers and skips rows without a valid time", () => {
    expect([num("12"), num(""), num(" "), num("x")]).toEqual([12, null, null, null]);
    expect(parseEvents(csv(row("bad", "listed"), row("2026-11-01T10:00:00Z", "listed")))).toHaveLength(1);
  });

  it("counts a match already on sale at the start as opened then", () => {
    const rows = orderEvents([
      csv(row("2026-11-01T10:00:00Z", "guest_baseline", "open,,,on_sale_at=2026-10-30T09:00:00Z")),
    ]);
    const opening = rows.find((r) => r.event === "guest_state");
    expect(opening).toMatchObject({ state: "open", prev_state: "closed", days_before: "11.38" });
    expect(rows[0]?.event).toBe("guest_state");
  });
});

describe("aggregations", () => {
  const rows = orderEvents([
    csv(
      row("2026-11-01T10:00:00Z", "guest_state", "open,closed,,"),
      row("2026-11-01T11:00:00Z", "free_seats", "open,,50,"),
      row("2026-11-02T10:00:00Z", "guest_state", "blocked,open,,"),
      row("2026-11-03T10:00:00Z", "guest_state", "open,blocked,,"),
      row("2026-11-03T11:00:00Z", "free_seats", "open,,7,"),
      row("2026-11-04T10:00:00Z", "guest_state", "closed,open,,"),
      row(
        "2026-11-10T17:00:00Z",
        "kickoff_window_started",
        "open,,,2026-11-10T17:00:00Z - 2026-11-10T20:00:00Z every 5 min",
      ),
      row("2026-11-10T17:20:00Z", "guest_state", "closed,open,,"),
      row("2026-11-10T20:00:00Z", "kickoff_window_ended", "closed,,,"),
      row("2026-11-10T21:00:00Z", "kickoff_window_started", "closed,,,not a window"),
    ),
  ]);

  it("measures a sale until it is gone, and a reopening after it", () => {
    const [sale] = sellOuts(rows, ["guest_state", "free_seats"]);
    expect(sale?.most).toBe(50);
    expect(sale?.gone?.state).toBe("blocked");
    expect(reopenings(rows)).toMatchObject([{ seats: 7, gone: { state: "closed" } }]);
  });

  it("tells a sale that closed with the match from a sell-out", () => {
    const at = (t: string, state: string) => ({ ...rows[0], t: new Date(t), state }) as EventRow;
    expect(saleEndedAtKickoff(at("2026-11-10T17:40:00Z", "closed"))).toBe(true);
    expect(saleEndedAtKickoff(at("2026-11-10T12:00:00Z", "closed"))).toBe(false);
    expect(saleEndedAtKickoff(at("2026-11-10T17:40:00Z", "blocked"))).toBe(false);
  });
});

const CONFIG: Config = {
  title: "Stats",
  team: "Away FC",
  timeZone: "Europe/Budapest",
  language: "hu",
  color: "#623A96",
};

describe("config", () => {
  it("reads the settings, with the defaults", () => {
    expect(parseConfig("team: Away FC\n")).toEqual({
      title: "Away FC",
      team: "Away FC",
      timeZone: "Europe/Budapest",
      language: "hu",
      color: "#0969da",
    });
    expect(parseConfig("team: X\ntitle: T\ntime_zone: Europe/London\nlanguage: en\n")).toMatchObject({
      title: "T",
      timeZone: "Europe/London",
      language: "en",
    });
  });

  it("reads the repository's own stats.yml", async () => {
    expect(await loadConfig()).toMatchObject({ team: "Újpest FC", language: "hu" });
  });

  it("lists every problem", () => {
    const problems = (text: string) => {
      try {
        parseConfig(text);
      } catch (e) {
        return (e as ConfigError).problems;
      }
      return [];
    };
    expect(problems("title: ''\ntime_zone: Mars/Base\nlanguage: de\ncolour: red\ncolor: purple\n")).toEqual([
      'unknown key "colour"',
      "team: expected a non-empty text",
      "time_zone: expected an IANA time zone, e.g. Europe/Budapest",
      "language: one of hu, en",
      "title: expected a non-empty text",
      "color: expected #rrggbb",
    ]);
    expect(problems("- a\n")).toEqual(["expected a mapping"]);
    expect(problems("a: [")[0]).toMatch(/^not valid YAML/);
  });
});

describe("page", () => {
  it("escapes every value it did not write itself", () => {
    expect(escapeHtml(`<a href="x">'&`)).toBe("&#60;a href=&#34;x&#34;&#62;&#39;&#38;");
    expect(html`<b>${"<i>"}</b>${raw("<i>")}${[raw("<u>"), "<s>"]}`.text).toBe(
      "<b>&#60;i&#62;</b><i><u>&#60;s&#62;",
    );
    expect(String(raw("x"))).toBe("x");
    expect(scriptJson({ a: "</script>" })).toBe('{"a":"<\\/script>"}');
  });

  it("renders an empty page without data", async () => {
    const data = pageData([], new Date("2026-12-31T12:00:00Z"));
    const body = renderBody(data, CONFIG).text;
    expect(body).toContain("Away FC · Még nincs esemény.");
    // A section without rows is left out, its heading too.
    expect(body).not.toContain("<h2>");
    expect(table(["A"], [[null]]).text).toContain("<td>–</td>");
    expect(clientData(data, CONFIG)).toMatchObject({
      data: { away: [], months: [], kinds: [], sellers: {} },
      files: [],
    });
    expect(shown(null)).toBe("–");
    const { html: page } = await renderPage(data, { ...CONFIG, title: "<Stats>", language: "en" }, "void 0");
    expect(page).toContain('<html lang="en">');
    expect(page).toContain("<style>:root{--team:#623A96}");
    expect(page).toContain("<title>&#60;Stats&#62;</title>");
    expect(page).toContain("<script>void 0</script>");
    expect(page).not.toMatch(/\{\{\w+\}\}/);
  });

  it("names every sale outcome", () => {
    const sale = { status: "sold", hours: 3, opened: null, last: null } as Parameters<typeof verdict>[0];
    const hu = TEXTS.hu;
    expect(verdict(sale, hu).text).toBe("elfogyott 3 óra alatt");
    expect(verdict({ ...sale, status: "kickoff", last: 5 }, hu).text).toBe("kezdéskor zárult, 5 hely maradt");
    expect(verdict({ ...sale, status: "kickoff", last: 0 }, hu).text).toBe("kezdéskor zárult");
    expect(verdict({ ...sale, status: "open" }, hu)).toEqual({ text: "kapható", open: true });
    expect(verdict({ ...sale, status: "nodata" }, TEXTS.en).text).toBe("no data");
    expect([TEXTS.en.sales.count(1), TEXTS.en.sales.count(3), TEXTS.hu.sales.count(3)]).toEqual([
      "1 sale",
      "3 sales",
      "3 árusítás",
    ]);
    expect([TEXTS.hu.openings.bin(0, 6), TEXTS.en.openings.bin(7, 13)]).toEqual(["0–6. nap", "days 7–13"]);
  });
});

describe("whole page", () => {
  it("renders the recorded events with every section and a working client", async () => {
    const { loadEvents } = await import("../src/events.ts");
    const { clientScript } = await import("../src/page.ts");
    const { loadSellers } = await import("../src/sellers.ts");
    const data = pageData(await loadEvents("test/fixtures/events"), new Date("2026-12-31T12:00:00Z"));
    const config = { ...CONFIG, title: "UTE jegystatisztika", team: "Újpest FC" };
    const { html: page, files } = await renderPage(data, config, await clientScript(), await loadSellers());
    for (const text of [
      "808 esemény",
      "Nyitás a meccs előtt",
      "MTK – Újpest FC",
      "elfogyott 1 hónap, 9 nap és 12 óra alatt",
      "kezdéskor zárult, 68 hely maradt",
      "Fenntartott szektorok",
      "Újpest FC · 808 esemény",
      '"csakjegyek":{"label":"csakjegyek.hu","icon":"data:image/png;base64,',
      'id="data"',
    ])
      expect(page).toContain(text);
    expect(page).not.toMatch(/\{\{\w+\}\}/);
    const loaded = files.map((f) => f.content).join("\n");
    expect(`${page}${loaded}`).not.toMatch(
      /kickoff_window|boost_|"(unlisted|notified|observed|guest_baseline)"/,
    );
    // The page carries the summaries; the event months and seat series come as files it names.
    // What a phone downloads is the compressed page: it has to stay small.
    expect(gzipSync(page).length).toBeLessThan(20_000);
    expect(files.filter((f) => f.path.startsWith("data/events-"))).toHaveLength(3);
    expect(files.filter((f) => f.path.startsWith("data/seats-"))).toHaveLength(5);
    for (const f of files) expect(page).toContain(f.path);
    expect(JSON.parse(files[0]?.content ?? "[]").length).toBeGreaterThan(0);
    // Same content, same names: a browser keeps the unchanged files cached.
    const again = await renderPage(data, config, "", await loadSellers());
    expect(again.files.map((f) => f.path)).toEqual(files.map((f) => f.path));
    const english = renderBody(data, { ...CONFIG, language: "en" }).text;
    for (const text of [
      "When ticket sales open",
      "sold out in 1 month, 9 days, 12 hours",
      "808 events",
      "Budapest time",
    ])
      expect(english).toContain(text);
  });
});

describe("charts that need data", () => {
  const empty = pageData([], new Date("2026-12-31T12:00:00Z"));
  const opening = (club: string, n: number) => ({
    club,
    match: `${club} – Away FC ${n}`,
    at: "2026-11-01T12:00",
    days: n % 40,
    hour: 12,
    weekday: 1,
  });
  const sale = (n: number) => ({
    match: `Club ${n} – Away FC ${n}`,
    competition: "Liga",
    kickoff: "2026-12-01T19:00",
    opened: "2026-11-01T12:00",
    gone: "2026-11-02T12:00",
    hours: 10 + n,
    max: 100,
    last: 0,
    status: "sold" as const,
    series: [],
  });

  it("stay hidden while the data is too small to show a shape", () => {
    const body = renderBody(
      { ...empty, count: 1, openings: [opening("A", 1)], away: [sale(1)] },
      CONFIG,
    ).text;
    for (const title of [TEXTS.hu.openings.histogram, TEXTS.hu.openings.spread, TEXTS.hu.sales.scatter])
      expect(body).not.toContain(title);
    expect(body).toContain(TEXTS.hu.openings.heatmap);
    expect(body).toContain(TEXTS.hu.sales.outcomes);
    expect(body).toContain(TEXTS.hu.sales.sellOutTimes);
  });

  it("appear once there is enough of it", () => {
    const openings = [
      ...Array.from({ length: HISTOGRAM_MIN_OPENINGS }, (_, n) => opening(n % 2 ? "A" : "B", n)),
      ...Array.from({ length: SPREAD_MIN_OPENINGS }, (_, n) => opening("A", n + 30)),
    ];
    const away = Array.from({ length: SCATTER_MIN_SALES }, (_, n) => sale(n));
    const withMatches = openings.map((o, n) => ({ ...o, match: away[n]?.match ?? o.match }));
    const body = renderBody({ ...empty, count: 1, openings: withMatches, away }, CONFIG).text;
    for (const title of [TEXTS.hu.openings.histogram, TEXTS.hu.openings.spread, TEXTS.hu.sales.scatter])
      expect(body).toContain(title);
    expect(body.match(/class="pt"/g)).toHaveLength(SCATTER_MIN_SALES);
  });
});

describe("what comes next", () => {
  const rows = orderEvents([
    csv(
      `2026-12-01T10:00:00Z,1,listed,ztefc,ztefc,ZTE FC,f9,Home FC,Away FC,Liga,Arena,2027-02-01T18:00:00Z,62,,,,,`,
      `2026-12-02T10:00:00Z,1,listed,ztefc,ztefc,ZTE FC,f8,Other FC,Away FC,Liga,Pitch,2027-01-20T18:00:00Z,49,,,,,`,
      `2026-12-03T10:00:00Z,1,free_seats,ztefc,ztefc,ZTE FC,f8,Other FC,Away FC,Liga,Pitch,2027-01-20T18:00:00Z,48,,open,,40,`,
      `2026-12-03T10:00:00Z,1,listed,ztefc,ztefc,ZTE FC,f7,Away FC,Visitor FC,Liga,Home,2027-01-10T18:00:00Z,38,,,,,`,
      `2026-11-01T10:00:00Z,1,listed,ztefc,ztefc,ZTE FC,f6,Home FC,Away FC,Liga,Arena,2026-11-30T18:00:00Z,29,,,,,`,
    ),
  ]);
  const now = new Date("2026-12-31T12:00:00Z");

  it("lists the team's away matches still to come, the soonest first, with their latest state", () => {
    const coming = pageData(rows, now, "Europe/Budapest", "Away FC").upcoming;
    expect(coming.map((m) => [m.match, m.state, m.seats])).toEqual([
      ["Other FC – Away FC", "open", 40],
      ["Home FC – Away FC", "", null],
    ]);
  });

  it("shows the next match first and guesses openings from the home club's past ones", () => {
    const data = pageData(rows, now, "Europe/Budapest", "Away FC");
    const openings = [
      { club: "Home FC", match: "x", at: "2026-10-01T12:00", days: 10, hour: 12, weekday: 3 },
    ];
    const body = renderBody({ ...data, openings }, { ...CONFIG, team: "Away FC" }).text;
    expect(body).toContain('<p class="match">Other FC – Away FC</p>');
    expect(body).toContain("kapható · 40 szabad hely");
    expect(body).toContain('class="countdown" data-at="2027-01-20T18:00:00Z"');
    // 10 days before the 2027-02-01 kickoff of the one not on sale yet.
    expect(body).toContain("kb. 2027-01-22 (10 nap a meccs előtt)");
    const english = renderBody({ ...data, openings }, { ...CONFIG, team: "Away FC", language: "en" }).text;
    for (const text of [
      "on sale · 40 free seats",
      "around 2027-01-22 (10 days before the match)",
      "Sales timeline",
    ])
      expect(english).toContain(text);
  });

  it("links the sections it has, and names each sale for its address", () => {
    const body = renderBody(pageData(rows, now, "Europe/Budapest", "Away FC"), CONFIG).text;
    expect(body).toContain('<nav class="toc"');
    expect(body).toContain('<a href="#season">');
    expect(body).not.toContain('<a href="#reserved">');
    expect(slug("Szeged-Csanád Grosics Akadémia – Újpest FC")).toBe(
      "szeged-csanad-grosics-akademia-ujpest-fc",
    );
  });
});

describe("small charts", () => {
  it("draw a sparkline from at most forty points, and nothing from one", () => {
    const line = sparkline(
      Array.from({ length: 200 }, (_, i) => 200 - i),
      "x",
    ).text;
    expect(line.match(/points="([^"]*)"/)?.[1]?.split(" ")).toHaveLength(41);
    expect(sparkline([5], "x").text).toBe("");
  });

  it("lay spans on one time axis and days on a calendar of weeks", () => {
    const spans = timeline(
      [
        { label: "A", start: 0, end: 100, mark: 50, tip: "a" },
        { label: "B", start: 50, end: 200, mark: null, tip: "b" },
      ],
      [{ at: 100, label: "x" }],
    ).text;
    expect(spans).toContain("left:0.0%;width:50.0%");
    expect(spans).toContain('<u style="left:25.0%">');
    const days = calendar(
      "2026-12-02",
      "2026-12-08",
      new Map([["2026-12-03", { value: 2, tip: "t" }]]),
      TEXTS.hu.days,
    ).text;
    // Monday 1 December starts the first week: one day before the range, outside it.
    expect(days.match(/<i /g)).toHaveLength(14);
    expect(days).toContain('data-tip="t"');
  });
});
