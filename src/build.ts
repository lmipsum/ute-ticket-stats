// Builds the statistics page into public/index.html from events/*.csv.
import { mkdir, writeFile } from "node:fs/promises";
import { pageData } from "./data.ts";
import { loadEvents } from "./events.ts";
import { clientScript, renderPage } from "./page.ts";

const rows = await loadEvents("events");
const html = await renderPage(pageData(rows, new Date()), await clientScript());
await mkdir("public", { recursive: true });
await writeFile("public/index.html", html);
console.log(`public/index.html: ${rows.length} events, ${Math.round(html.length / 1024)} KB`);
