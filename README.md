# UTE jegystatisztika

Az Újpest FC idegenbeli meccseinek jegyárusítása számokban: mikor nyit az árusítás, meddig kapható
vendégjegy, mikor nyílik újra.

## Beállítás

`stats.yml`:

| Kulcs       | Alapérték         | Jelentés                                  |
| ----------- | ----------------- | ----------------------------------------- |
| `team`      |                   | a csapat, amelynek a meccseiről szól      |
| `title`     | a `team`          | az oldal címe                             |
| `time_zone` | `Europe/Budapest` | az oldal időinek időzónája (IANA)         |
| `language`  | `hu`              | az oldal nyelve: `hu` vagy `en`           |
| `color`     | `#0969da`         | az ábrák és a kiemelések színe, `#rrggbb` |

Az oldal csak azokat a szakaszokat mutatja, amelyekhez van esemény.

A jegyoldalak ikonjai: [`src/page/sellers/`](src/page/sellers/). A `sellers.json` a `seller` oszlop
értékéhez rendeli a jegyoldal nevét, az ikon a `<seller>.png`, `.ico` vagy `.svg` fájl. Ikon nélkül
a `seller` értéke jelenik meg.

## Adatok

Havonta egy fájl: `events/ÉÉÉÉ-HH.csv` (UTF-8, fejléccel). Egy sor egy esemény:

| Oszlop                 | Tartalom                                                                  |
| ---------------------- | ------------------------------------------------------------------------- |
| `time_utc`             | az esemény ideje, UTC (`2026-10-21T18:20:22Z`)                            |
| `schema`               | a sor formátumának verziója (most `1`)                                    |
| `event`                | az esemény fajtája, pl. `guest_state`, `free_seats`, `listed`, `notified` |
| `seller`               | a jegyoldal                                                               |
| `club`, `club_label`   | a lista azonosítója és neve, amelyen a meccs megjelent                    |
| `fixture_id`           | a meccs azonosítója a jegyoldalon                                         |
| `home`, `away`         | hazai és vendégcsapat                                                     |
| `competition`, `venue` | sorozat és helyszín                                                       |
| `kickoff_utc`          | a kezdés, UTC                                                             |
| `days_before`          | hány nappal a kezdés előtt történt                                        |
| `on_sale`              | `True`, ha az árusítás elindult; különben üres                            |
| `state`, `prev_state`  | a vendégszektor állapota és az előző (`open`, `blocked`, `closed`)        |
| `free_seats`           | szabad helyek száma                                                       |
| `detail`               | kiegészítés, pl. `on_sale_at=…` vagy egy sűrítés ablaka                   |

## Fejlesztés

Node 24 kell hozzá.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build   # public/index.html az events/*.csv-ből
```

Az oldal váza és stílusa: [`src/page/`](src/page/); a közzététel:
[`.github/workflows/page.yml`](.github/workflows/page.yml).

## Licenc

A kód GPL-3.0-or-later ([LICENSE](LICENSE)); az `events/` adatai CC BY 4.0 ([events/LICENSE](events/LICENSE)).
