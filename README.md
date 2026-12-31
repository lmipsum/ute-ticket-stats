# UTE jegystatisztika

[![CI](https://img.shields.io/github/actions/workflow/status/lmipsum/ute-ticket-stats/ci.yml?branch=main&label=ci&style=plastic)](https://github.com/lmipsum/ute-ticket-stats/actions/workflows/ci.yml)
[![Secrets scan](https://img.shields.io/github/actions/workflow/status/lmipsum/ute-ticket-stats/secrets-scan.yml?branch=main&label=secrets%20scan&style=plastic)](https://github.com/lmipsum/ute-ticket-stats/actions/workflows/secrets-scan.yml)
[![License](https://img.shields.io/github/package-json/license/lmipsum/ute-ticket-stats?style=plastic)](LICENSE)
[![Node](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Flmipsum%2Fute-ticket-stats%2Fmain%2Fpackage.json&query=%24.engines.node&label=node&color=339933&logo=nodedotjs&logoColor=white&style=plastic)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/github/package-json/dependency-version/lmipsum/ute-ticket-stats/dev/typescript?style=plastic&logo=typescript&logoColor=white&color=3178C6)](https://www.typescriptlang.org/)
[![Biome](https://img.shields.io/github/package-json/dependency-version/lmipsum/ute-ticket-stats/dev/%40biomejs%2Fbiome?style=plastic&label=biome&logo=biome&logoColor=white&color=60A5FA)](https://biomejs.dev/)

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

Havonta egy fájl: `events/ÉÉÉÉ-HH.csv`, egy sor egy esemény. Az oszlopok és az eseményfajták:
[SCHEMA.md](SCHEMA.md).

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
