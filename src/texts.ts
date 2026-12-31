// Every text the page shows, in each language a configuration can choose.

export const LANGUAGES = ["hu", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/**
 * The texts the browser script needs too (the event list and the seat chart), as plain strings:
 * "{name}" marks where a value goes.
 */
export interface ClientTexts {
  events: Record<string, string>;
  states: Record<string, string>;
  allEvents: string;
  allSellers: string;
  seats: string;
  listInfo: string;
  /** The language of these texts, for Intl.DurationFormat in the browser. */
  locale: Language;
  seatTitle: string;
  noSeats: string;
  kickoff: string;
  /** A point of the sell-through chart: {seats}, {sold} (percent) and {after} (time since opening). */
  sellPoint: string;
  /** An axis tick of days since opening: {n}. */
  dayTick: string;
  play: string;
  /** The countdown to the next match's kickoff: {left} is the time left, in words. */
  countdown: string;
  started: string;
  share: string;
  copied: string;
  loading: string;
  loadFailed: string;
  retry: string;
}

export interface Texts extends ClientTexts {
  days: string[];
  noEvents: string;
  meta: (count: number, first: string, last: string, zone: string) => string;
  tiles: {
    matches: string;
    sales: string;
    hoursToSellOut: string;
    daysBefore: string;
  };
  openings: {
    heading: string;
    byClub: string;
    heatmap: string;
    histogram: string;
    spread: string;
    /** A histogram bin: from `from` to `to` days before the match. */
    bin: (from: number, to: number) => string;
    table: string;
    columns: string[];
  };
  /** `before`: how long before kickoff, in words. */
  opening: (club: string, n: number, before: string) => string;
  openingsAt: (label: string, n: number) => string;
  sales: {
    heading: string;
    competitionKickoff: (competition: string, kickoff: string, opened: string) => string;
    most: (n: number) => string;
    sellOutTimes: string;
    outcomes: string;
    outcome: Record<"sold" | "kickoff" | "open" | "nodata", string>;
    count: (n: number) => string;
    scatter: string;
    daysBefore: string;
    hoursToSellOut: string;
  };
  verdict: {
    /** `took`: from the first open to sold out, in words. */
    sold: (took: string) => string;
    kickoff: (left: number | null) => string;
    open: string;
    noData: string;
  };
  reserved: { heading: string; columns: string[] };
  reopenings: { heading: string; columns: string[]; stillOn: string };
  nextMatch: { heading: string; notOnSale: string; seats: (n: number) => string };
  expected: { heading: string; row: (date: string, before: string) => string; note: string };
  timeline: {
    heading: string;
    sold: string;
    kickoff: string;
    tip: (match: string, opened: string, end: string) => string;
  };
  season: { heading: string; tip: (date: string, n: number) => string };
  nav: string;
  eventsHeading: string;
  searchMatch: string;
  eventFilter: string;
  sellerFilter: string;
  previous: string;
  next: string;
  footer: (generated: string) => string;
}

/** "Europe/Budapest" -> "Budapest". */
const city = (zone: string) => (zone.split("/").at(-1) ?? zone).replaceAll("_", " ");

const EVENT_NAMES_HU: Record<string, string> = {
  free_seats: "Szabad helyek",
  guest_state: "Vendégszektor állapota",
  listed: "Új meccs a listán",
  reserved_state: "Fenntartott szektor állapota",
  reserved_free_seats: "Fenntartott szabad helyek",
  sale_started: "Árusítás indult",
};

const EVENT_NAMES_EN: Record<string, string> = {
  free_seats: "Free seats",
  guest_state: "Away sector state",
  listed: "Match listed",
  reserved_state: "Reserved sector state",
  reserved_free_seats: "Reserved free seats",
  sale_started: "Sale started",
};

const SALE_COLUMNS_HU = ["Meccs", "Először kapható", "Elfogyott", "Időtartam", "Szabad hely (max)"];
const SALE_COLUMNS_EN = ["Match", "First on sale", "Sold out", "Lasted", "Free seats (max)"];

export const TEXTS: Record<Language, Texts> = {
  hu: {
    events: EVENT_NAMES_HU,
    states: { open: "kapható", blocked: "lezárva", closed: "zárva", expired: "lejárt", on_sale: "árusítás" },
    allEvents: "Minden esemény",
    allSellers: "Minden jegyoldal",
    seats: "{n} szabad hely",
    listInfo: "{count} esemény · {page}/{pages}. oldal",
    locale: "hu",
    seatTitle: "Eladott hányad a nyitás óta",
    sellPoint: "{seats} szabad hely · {sold}% eladva · {after} a nyitás után",
    dayTick: "{n}. nap",
    play: "Lejátszás",
    countdown: "{left} a kezdésig",
    started: "a meccs elkezdődött",
    share: "Link megosztása",
    copied: "Link másolva",
    noSeats: "Még nincs helyszám.",
    loading: "Betöltés…",
    loadFailed: "Nem sikerült betölteni.",
    retry: "Újra",
    kickoff: "kezdés",
    days: ["H", "K", "Sze", "Cs", "P", "Szo", "V"],
    noEvents: "Még nincs esemény.",
    meta: (count, first, last, zone) => `${count} esemény · ${first} – ${last} · ${city(zone)} idő`,
    tiles: {
      matches: "figyelt meccs",
      sales: "idegenbeli árusítás",
      hoursToSellOut: "medián idő az elfogyásig",
      daysBefore: "medián nyitás a meccs előtt",
    },
    openings: {
      heading: "Mikor nyit a jegyárusítás",
      byClub: "Nyitás a meccs előtt (medián, hazai klub szerint)",
      heatmap: "Nyitás napja és órája",
      histogram: "Nyitások eloszlása a meccs előtt",
      spread: "Nyitás a meccs előtt klubonként – szórás",
      bin: (from, to) => `${from}–${to}. nap`,
      table: "Táblázat",
      columns: ["Meccs", "Nyitás (észlelve)", "A meccs előtt"],
    },
    opening: (club, n, before) => `${club}: ${n} nyitás, medián ${before} a meccs előtt`,
    openingsAt: (label, n) => `${label}: ${n} nyitás`,
    sales: {
      heading: "Vendégjegy idegenben",
      competitionKickoff: (competition, kickoff, opened) =>
        `${competition} · kezdés ${kickoff} · először kapható ${opened}`,
      most: (n) => ` · legtöbb szabad hely ${n}`,
      sellOutTimes: "Elfogyásig eltelt idő",
      outcomes: "Az árusítások kimenete",
      outcome: { sold: "elfogyott", kickoff: "kezdéskor zárult", open: "kapható", nodata: "nincs adat" },
      count: (n) => `${n} árusítás`,
      scatter: "Nyitás a meccs előtt és az elfogyás ideje",
      daysBefore: "nap a meccs előtt",
      hoursToSellOut: "óra az elfogyásig",
    },
    verdict: {
      sold: (took) => `elfogyott ${took} alatt`,
      kickoff: (left) => `kezdéskor zárult${left ? `, ${left} hely maradt` : ""}`,
      open: "kapható",
      noData: "nincs adat",
    },
    reserved: { heading: "Fenntartott szektorok", columns: SALE_COLUMNS_HU },
    reopenings: {
      heading: "Újranyitások",
      columns: ["Meccs", "Újra kapható", "Szabad hely (max)", "Újra elfogyott", "Időtartam"],
      stillOn: "még kapható",
    },
    nextMatch: {
      heading: "Következő idegenbeli meccs",
      notOnSale: "még nem árulják",
      seats: (n) => `${n} szabad hely`,
    },
    expected: {
      heading: "Várható nyitás",
      row: (date, before) => `kb. ${date} (${before} a meccs előtt)`,
      note: "Becslés a hazai klub eddigi nyitásaiból.",
    },
    timeline: {
      heading: "Árusítási idővonal",
      sold: "elfogyott",
      kickoff: "kezdés",
      tip: (match, opened, end) => `${match}: ${opened} – ${end}`,
    },
    season: {
      heading: "Események napról napra",
      tip: (date, n) => `${date}: ${n} esemény`,
    },
    nav: "Szakaszok",
    eventsHeading: "Események",
    searchMatch: "Meccs keresése",
    eventFilter: "Esemény",
    sellerFilter: "Jegyoldal",
    previous: "Előző oldal",
    next: "Következő oldal",
    footer: (generated) =>
      `Minden új eseménnyel frissül · utoljára ${generated} · nyers adatok: events/ÉÉÉÉ-HH.csv`,
  },
  en: {
    events: EVENT_NAMES_EN,
    states: { open: "on sale", blocked: "locked", closed: "closed", expired: "expired", on_sale: "on sale" },
    allEvents: "All events",
    allSellers: "All ticket sites",
    seats: "{n} free seats",
    listInfo: "{count} events · page {page}/{pages}",
    locale: "en",
    seatTitle: "Share sold since opening",
    sellPoint: "{seats} free seats · {sold}% sold · {after} after opening",
    dayTick: "day {n}",
    play: "Play",
    countdown: "{left} to kickoff",
    started: "the match has started",
    share: "Share link",
    copied: "Link copied",
    noSeats: "No seat counts yet.",
    loading: "Loading…",
    loadFailed: "Could not load.",
    retry: "Retry",
    kickoff: "kickoff",
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    noEvents: "No events yet.",
    meta: (count, first, last, zone) => `${count} events · ${first} – ${last} · ${city(zone)} time`,
    tiles: {
      matches: "matches watched",
      sales: "away sales",
      hoursToSellOut: "median time to sell out",
      daysBefore: "median opening before the match",
    },
    openings: {
      heading: "When ticket sales open",
      byClub: "Opening before the match (median, by home club)",
      heatmap: "Day and hour of opening",
      histogram: "How long before the match sales open",
      spread: "Opening before the match by club – spread",
      bin: (from, to) => `days ${from}–${to}`,
      table: "Table",
      columns: ["Match", "Opened (seen)", "Before the match"],
    },
    opening: (club, n, before) => `${club}: ${n} openings, median ${before} before the match`,
    openingsAt: (label, n) => `${label}: ${n} openings`,
    sales: {
      heading: "Away tickets",
      competitionKickoff: (competition, kickoff, opened) =>
        `${competition} · kickoff ${kickoff} · first on sale ${opened}`,
      most: (n) => ` · most free seats ${n}`,
      sellOutTimes: "Time to sell out",
      outcomes: "How the sales ended",
      outcome: { sold: "sold out", kickoff: "closed at kickoff", open: "on sale", nodata: "no data" },
      count: (n) => `${n} ${n === 1 ? "sale" : "sales"}`,
      scatter: "Opening before the match and time to sell out",
      daysBefore: "days before the match",
      hoursToSellOut: "hours to sell out",
    },
    verdict: {
      sold: (took) => `sold out in ${took}`,
      kickoff: (left) => `closed at kickoff${left ? `, ${left} seats left` : ""}`,
      open: "on sale",
      noData: "no data",
    },
    reserved: { heading: "Reserved sectors", columns: SALE_COLUMNS_EN },
    reopenings: {
      heading: "Back on sale",
      columns: ["Match", "On sale again", "Free seats (max)", "Sold out again", "Lasted"],
      stillOn: "still on sale",
    },
    nextMatch: {
      heading: "Next away match",
      notOnSale: "not on sale yet",
      seats: (n) => `${n} free seats`,
    },
    expected: {
      heading: "Expected opening",
      row: (date, before) => `around ${date} (${before} before the match)`,
      note: "Estimated from the home club's earlier openings.",
    },
    timeline: {
      heading: "Sales timeline",
      sold: "sold out",
      kickoff: "kickoff",
      tip: (match, opened, end) => `${match}: ${opened} – ${end}`,
    },
    season: {
      heading: "Events day by day",
      tip: (date, n) => `${date}: ${n} events`,
    },
    nav: "Sections",
    eventsHeading: "Events",
    searchMatch: "Search a match",
    eventFilter: "Event",
    sellerFilter: "Ticket site",
    previous: "Previous page",
    next: "Next page",
    footer: (generated) => `Updated with every new event · last ${generated} · raw data: events/YYYY-MM.csv`,
  },
};
