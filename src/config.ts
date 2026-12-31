import { readFile } from "node:fs/promises";
import { parse } from "yaml";
import { LANGUAGES, type Language } from "./texts.ts";
import { TIME_ZONE } from "./time.ts";

export interface Config {
  /** The page's title. */
  title: string;
  /** The team whose matches the events are about. */
  team: string;
  /** The IANA time zone the page shows its times in. */
  timeZone: string;
  language: Language;
  /** The page's accent colour, #rrggbb: bars, lines and what is on sale. */
  color: string;
}

export class ConfigError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`invalid configuration:\n  ${problems.join("\n  ")}`);
    this.name = "ConfigError";
    this.problems = problems;
  }
}

const KEYS = new Set(["title", "team", "time_zone", "language", "color"]);
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
/** The accent of a configuration that names none. */
export const DEFAULT_COLOR = "#0969da";

function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The configuration from a YAML text; ConfigError lists every problem. */
export function parseConfig(text: string): Config {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    throw new ConfigError([`not valid YAML: ${e instanceof Error ? e.message : String(e)}`]);
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    throw new ConfigError(["expected a mapping"]);
  const r = raw as Record<string, unknown>;
  const problems = Object.keys(r)
    .filter((k) => !KEYS.has(k))
    .map((k) => `unknown key "${k}"`);
  const str = (key: string) =>
    typeof r[key] === "string" && (r[key] as string).trim() ? (r[key] as string).trim() : null;
  const team = str("team");
  if (!team) problems.push("team: expected a non-empty text");
  const timeZone = str("time_zone") ?? TIME_ZONE;
  if (!isTimeZone(timeZone)) problems.push("time_zone: expected an IANA time zone, e.g. Europe/Budapest");
  const language = r.language ?? "hu";
  if (!(LANGUAGES as readonly unknown[]).includes(language))
    problems.push(`language: one of ${LANGUAGES.join(", ")}`);
  if (r.title !== undefined && !str("title")) problems.push("title: expected a non-empty text");
  const color = str("color") ?? DEFAULT_COLOR;
  if (!COLOR_RE.test(color)) problems.push("color: expected #rrggbb");
  if (problems.length) throw new ConfigError(problems);
  return {
    title: str("title") ?? (team as string),
    team: team as string,
    timeZone,
    language: language as Language,
    color,
  };
}

export async function loadConfig(path = "stats.yml"): Promise<Config> {
  return parseConfig(await readFile(path, "utf8"));
}
