import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { pageData } from "../src/data.ts";
import { loadEvents } from "../src/events.ts";

describe("page data", () => {
  it("gives the figures the first build published for the same events", async () => {
    const rows = await loadEvents("test/fixtures/events");
    const golden = JSON.parse(await readFile("test/fixtures/golden.json", "utf8"));
    const now = new Date("2026-12-31T12:00:00Z");
    expect(JSON.parse(JSON.stringify(pageData(rows, now)))).toEqual(golden);
  });
});
