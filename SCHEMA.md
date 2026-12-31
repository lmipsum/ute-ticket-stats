# Eseményfájlok

Havonta egy fájl: `events/ÉÉÉÉ-HH.csv`, UTF-8, fejléccel; a sorok időrendben. Egy sor egy esemény.
A `schema` oszlop a sor formátumának verziója: most `1`. A build más verziójú sort nem olvas be,
hanem hibával leáll; új oszlop csak új verzióval jöhet.

## Oszlopok

| Oszlop                 | Tartalom                                                           |
| ---------------------- | ------------------------------------------------------------------ |
| `time_utc`             | az esemény ideje, UTC (`2026-10-21T18:20:22Z`)                     |
| `schema`               | a sor formátumának verziója                                        |
| `event`                | az esemény fajtája (lent)                                          |
| `seller`               | a jegyoldal kulcsa                                                 |
| `club`, `club_label`   | a lista azonosítója és neve, amelyen a meccs megjelent             |
| `fixture_id`           | a meccs azonosítója a jegyoldalon                                  |
| `home`, `away`         | hazai és vendégcsapat                                              |
| `competition`, `venue` | sorozat és helyszín                                                |
| `kickoff_utc`          | a kezdés, UTC                                                      |
| `days_before`          | hány nappal a kezdés előtt történt                                 |
| `on_sale`              | `True`, ha az árusítás elindult; különben üres                     |
| `state`, `prev_state`  | a vendégszektor állapota és az előző (`open`, `blocked`, `closed`) |
| `free_seats`           | szabad helyek száma                                                |
| `detail`               | kiegészítés, pl. `on_sale_at=…`                                    |

Az üres mező üres szöveg.

## Eseményfajták

Az oldal ezekből számol, és ezeket listázza:

| `event`               | Jelentés                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `listed`              | új meccs jelent meg egy listán                                                                        |
| `sale_started`        | egy meccs árusítása elindult                                                                          |
| `guest_state`         | a vendégszektor állapota változott (`state`, `prev_state`)                                            |
| `free_seats`          | a vendégszektor szabad helyeinek száma (`free_seats`)                                                 |
| `reserved_state`      | a fenntartott szektor állapota változott                                                              |
| `reserved_free_seats` | a fenntartott szektor szabad helyeinek száma                                                          |
| `guest_baseline`      | a meccs állapota a statisztika indulásakor; a `detail` `on_sale_at=<UTC idő>` értéke nyitásnak számít |

A fájlokban más fajták is lehetnek (a figyelő saját működéséről); az oldal ezeket kihagyja.
