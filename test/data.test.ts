import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { pageData } from "../src/data.ts";
import { loadEvents } from "../src/events.ts";

describe("page data", () => {
  it("gives the figures the first build published for the same events", async () => {
    const rows = await loadEvents("test/fixtures/events");
    // The first build also counted the boosts and listed the kickoff windows; the page shows neither.
    const {
      boosts: _boosts,
      windows: _windows,
      ...golden
    } = JSON.parse(await readFile("test/fixtures/golden.json", "utf8"));
    // Newer parts of the page data are not in the first build's output.
    const { upcoming: _upcoming, ...data } = pageData(rows, new Date("2026-12-31T12:00:00Z"));
    expect(JSON.parse(JSON.stringify(data))).toEqual(golden);
  });
});
