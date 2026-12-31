import { describe, expect, it } from "vitest";
import { kickoffWindows, reopenings, saleEndedAtKickoff, sellOuts } from "../src/aggregate.ts";
import { pageData } from "../src/data.ts";
import { type EventRow, num, orderEvents, parseEvents } from "../src/events.ts";
import { escapeHtml, html, raw } from "../src/html.ts";
import { renderPage, scriptJson } from "../src/page.ts";
import { clientData, renderBody, shown, table, verdict } from "../src/render.ts";
import { localParts, parseUtc, roundHalfEven, stamp } from "../src/time.ts";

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

describe("events", () => {
  it("reads numbers and skips rows without a valid time", () => {
    expect([num("12"), num(""), num(" "), num("x"), num(undefined)]).toEqual([12, null, null, null, null]);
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

  it("lists the changes inside a kickoff window relative to kickoff", () => {
    expect(kickoffWindows(rows)).toEqual([
      {
        match: "Home – Away FC",
        kickoff: "2026-11-10 19:00",
        window: "18:00–21:00 (5 min)",
        start: "open",
        changes: "18:20 open→closed (-40 perc)",
        end: "closed",
      },
    ]);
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
    const body = renderBody(data).text;
    expect(body).toContain("Még nincs esemény.");
    expect(table(["A"], []).text).toContain("Még nincs adat.");
    expect(clientData(data)).toEqual({ away: [], events: [] });
    expect(shown(null)).toBe("–");
    const page = await renderPage(data, "void 0");
    expect(page).toContain("<script>void 0</script>");
    expect(page).not.toMatch(/\{\{\w+\}\}/);
  });

  it("names every sale outcome", () => {
    const sale = { status: "sold", hours: 3, last: null } as Parameters<typeof verdict>[0];
    expect(verdict(sale).text).toBe("elfogyott 3 óra alatt");
    expect(verdict({ ...sale, status: "kickoff", last: 5 }).text).toBe("kezdéskor zárult, 5 hely maradt");
    expect(verdict({ ...sale, status: "kickoff", last: 0 }).text).toBe("kezdéskor zárult");
    expect(verdict({ ...sale, status: "open" })).toEqual({ text: "kapható", open: true });
    expect(verdict({ ...sale, status: "nodata" }).text).toBe("nincs adat");
  });
});

describe("whole page", () => {
  it("renders the recorded events with every section and a working client", async () => {
    const { loadEvents } = await import("../src/events.ts");
    const { clientScript } = await import("../src/page.ts");
    const data = pageData(await loadEvents("test/fixtures/events"), new Date("2026-12-31T12:00:00Z"));
    const page = await renderPage(data, await clientScript());
    for (const text of [
      "808 esemény",
      "Nyitás a meccs előtt",
      "MTK – Újpest FC",
      "elfogyott 972 óra alatt",
      "kezdéskor zárult, 68 hely maradt",
      "Fenntartott szektorok",
      "lezárva → 18:04",
      'id="data"',
    ])
      expect(page).toContain(text);
    expect(page).not.toMatch(/\{\{\w+\}\}/);
    expect(page.length).toBeLessThan(150_000);
  });
});
