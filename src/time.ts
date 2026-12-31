/** The time zone of a configuration that names none. */
export const TIME_ZONE = "Europe/Budapest";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    formatters.set(zone, f);
  }
  return f;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The wall-clock parts of an instant in `zone`; weekday 0 is Monday. */
export function localParts(
  t: Date,
  zone = TIME_ZONE,
): {
  date: string;
  time: string;
  hour: number;
  weekday: number;
} {
  const p = Object.fromEntries(
    formatter(zone)
      .formatToParts(t)
      .map((x) => [x.type, x.value]),
  );
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${p.hour}:${p.minute}`,
    hour: Number(p.hour),
    weekday: WEEKDAYS.indexOf(p.weekday ?? ""),
  };
}

/** A local "YYYY-MM-DDTHH:MM" stamp read as if it were UTC: right for distances and order between stamps. */
export const stampInstant = (stamp: string) => new Date(`${stamp}:00Z`);

/** A stamp as text: "YYYY-MM-DD HH:MM", or a dash when there is none. */
export const shown = (t: string | null | undefined) => (t ? t.replace("T", " ") : "–");

/** An instant as the page data carries it: the local wall clock to the minute, "YYYY-MM-DDTHH:MM". */
export function stamp(t: Date | null, zone = TIME_ZONE): string | null {
  if (!t) return null;
  const { date, time } = localParts(t, zone);
  return `${date}T${time}`;
}

const UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/;

/** A "YYYY-MM-DDTHH:MM:SSZ" time as an instant; null for anything else. */
export function parseUtc(text: string | undefined): Date | null {
  const m = UTC_RE.exec(text ?? "");
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m.map(Number) as number[];
  return new Date(Date.UTC(y ?? 0, (mo ?? 1) - 1, d ?? 1, h ?? 0, mi ?? 0, s ?? 0));
}

/**
 * `value` rounded to `digits` decimals, an exact tie to the even neighbour: the figures were
 * first published by a Python build, whose round() and "%.Nf" do the same.
 */
export function roundHalfEven(value: number, digits = 0): number {
  const scale = 10 ** digits;
  const scaled = value * scale;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  if (diff === 0.5) return (floor % 2 === 0 ? floor : floor + 1) / scale;
  return Math.round(scaled) / scale;
}
