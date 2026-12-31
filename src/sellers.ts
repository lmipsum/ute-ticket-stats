import { readdir, readFile } from "node:fs/promises";
import { extname } from "node:path";

/** A ticket site as the event list shows it: its name, and its icon as a data URI. */
export interface Seller {
  label: string;
  icon: string;
}

const MIME: Record<string, string> = { ".png": "image/png", ".ico": "image/x-icon", ".svg": "image/svg+xml" };
const DIR = new URL("./page/sellers/", import.meta.url);

/**
 * The ticket sites of src/page/sellers/: sellers.json names them by the events' seller key, and
 * each has an icon file named after its key. A site without an icon is left out (shown by name).
 */
export async function loadSellers(): Promise<Record<string, Seller>> {
  const labels = JSON.parse(await readFile(new URL("sellers.json", DIR), "utf8")) as Record<string, string>;
  const files = await readdir(DIR);
  const sellers: Record<string, Seller> = {};
  for (const [key, label] of Object.entries(labels)) {
    const file = files.find((f) => f.slice(0, -extname(f).length) === key && MIME[extname(f)]);
    if (!file) continue;
    const bytes = await readFile(new URL(file, DIR));
    sellers[key] = { label, icon: `data:${MIME[extname(file)]};base64,${bytes.toString("base64")}` };
  }
  return sellers;
}
