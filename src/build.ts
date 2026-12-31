// Builds the statistics page into public/index.html from events/*.csv, as stats.yml says.
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Config, ConfigError, loadConfig } from "./config.ts";
import { pageData } from "./data.ts";
import { loadEvents } from "./events.ts";
import { clientScript, renderPage } from "./page.ts";
import { loadSellers } from "./sellers.ts";

let config: Config;
try {
  config = await loadConfig("stats.yml");
} catch (e) {
  if (!(e instanceof ConfigError)) throw e;
  console.error(`stats.yml: ${e.message}`);
  process.exit(1);
}
const rows = await loadEvents("events");
const { html, files } = await renderPage(
  pageData(rows, new Date(), config.timeZone, config.team),
  config,
  await clientScript(),
  await loadSellers(),
);
// Emptied first: files of earlier builds have names no page refers to any more. Its contents go,
// not the directory itself, which a process may hold open (a local preview server).
await mkdir("public", { recursive: true });
for (const entry of await readdir("public"))
  await rm(join("public", entry), { recursive: true, force: true });
for (const { path, content } of [{ path: "index.html", content: html }, ...files]) {
  await mkdir(dirname(join("public", path)), { recursive: true });
  await writeFile(join("public", path), content);
}
console.log(
  `public/: ${rows.length} events, index.html ${Math.round(html.length / 1024)} KB, ${files.length} data files`,
);
