import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type { KickoffWindow } from "../src/aggregate.ts";
import { pageData } from "../src/data.ts";
import { loadEvents } from "../src/events.ts";
import { shown } from "../src/time.ts";

/** A kickoff window in the text form the first (Python) build published. */
const firstBuildForm = (w: KickoffWindow) => ({
  match: w.match,
  kickoff: shown(w.kickoff),
  window: `${w.from}–${w.to} (${w.every || "?"})`,
  start: w.startState || "–",
  changes:
    w.changes
      .map(
        (c) =>
          `${c.at} ${c.from || "?"}→${c.to}${c.minutes === null ? "" : ` (${c.minutes >= 0 ? "+" : ""}${c.minutes} perc)`}`,
      )
      .join(", ") || "nincs",
  end: w.endState === null ? "fut" : w.endState || "–",
});

describe("page data", () => {
  it("gives the figures the first build published for the same events", async () => {
    const rows = await loadEvents("test/fixtures/events");
    // The first build also counted the boosts, which the page never showed.
    const { boosts: _boosts, ...golden } = JSON.parse(await readFile("test/fixtures/golden.json", "utf8"));
    const data = pageData(rows, new Date("2026-12-31T12:00:00Z"));
    const json = JSON.parse(JSON.stringify({ ...data, windows: data.windows.map(firstBuildForm) }));
    expect(json).toEqual(golden);
  });
});
