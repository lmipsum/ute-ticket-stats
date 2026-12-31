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
  seatTitle: string;
  noSeats: string;
  kickoff: string;
}

export interface Texts extends ClientTexts {
  /** The language these texts are in, for the formats Intl says in it. */
  locale: Language;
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
    byHour: string;
    byDay: string;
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
  observed: "Észlelve",
  notified: "Értesítés",
  boost_started: "Gyorsítás indult",
  boost_ended: "Gyorsítás vége",
  boost_cancelled: "Gyorsítás törölve",
  guest_baseline: "Kezdőállapot",
  reserved_state: "Fenntartott szektor állapota",
  reserved_free_seats: "Fenntartott szabad helyek",
  sale_started: "Árusítás indult",
};

const EVENT_NAMES_EN: Record<string, string> = {
  free_seats: "Free seats",
  guest_state: "Away sector state",
  listed: "Match listed",
  observed: "Seen",
  notified: "Notification",
  boost_started: "Boost started",
  boost_ended: "Boost ended",
  boost_cancelled: "Boost cancelled",
  guest_baseline: "Starting state",
  reserved_state: "Reserved sector state",
  reserved_free_seats: "Reserved free seats",
  sale_started: "Sale started",
};

const SALE_COLUMNS_HU = ["Meccs", "Először kapható", "Elfogyott", "Időtartam", "Szabad hely (max)"];
const SALE_COLUMNS_EN = ["Match", "First on sale", "Sold out", "Lasted", "Free seats (max)"];

export const TEXTS: Record<Language, Texts> = {
  hu: {
    locale: "hu",
    events: EVENT_NAMES_HU,
    states: { open: "kapható", blocked: "lezárva", closed: "zárva", expired: "lejárt", on_sale: "árusítás" },
    allEvents: "Minden esemény",
    allSellers: "Minden jegyoldal",
    seats: "{n} szabad hely",
    listInfo: "{count} esemény · {page}/{pages}. oldal",
    seatTitle: "Szabad vendéghelyek",
    noSeats: "Ehhez a meccshez még nincs helyszám.",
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
      byClub: "Nyitás a meccs előtt (nap, medián, hazai klub szerint)",
      byHour: "Nyitás órája",
      byDay: "Nyitás napja",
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
    locale: "en",
    events: EVENT_NAMES_EN,
    states: { open: "on sale", blocked: "locked", closed: "closed", expired: "expired", on_sale: "on sale" },
    allEvents: "All events",
    allSellers: "All ticket sites",
    seats: "{n} free seats",
    listInfo: "{count} events · page {page}/{pages}",
    seatTitle: "Free away seats",
    noSeats: "No seat counts for this match yet.",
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
      byClub: "Opening before the match (days, median, by home club)",
      byHour: "Hour of opening",
      byDay: "Day of opening",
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
    eventsHeading: "Events",
    searchMatch: "Search a match",
    eventFilter: "Event",
    sellerFilter: "Ticket site",
    previous: "Previous page",
    next: "Next page",
    footer: (generated) => `Updated with every new event · last ${generated} · raw data: events/YYYY-MM.csv`,
  },
};
