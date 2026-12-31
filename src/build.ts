// Builds the statistics page into public/index.html from events/*.csv, as stats.yml says.
import { mkdir, writeFile } from "node:fs/promises";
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
const html = await renderPage(
  pageData(rows, new Date(), config.timeZone),
  config,
  await clientScript(),
  await loadSellers(),
);
await mkdir("public", { recursive: true });
await writeFile("public/index.html", html);
console.log(`public/index.html: ${rows.length} events, ${Math.round(html.length / 1024)} KB`);
