# UTE jegystatisztika

808 esemény, 2026-10-06 – 2026-12-30 00:07 (Budapest idő). Nyers adatok: `events/ÉÉÉÉ-HH.csv`.

## Mikor nyit a jegyárusítás

```mermaid
xychart-beta
  title "Nyitás a meccs előtt (nap, medián)"
  x-axis ["MTK", "ZTE FC", "Szeged-Csanád Grosics Akadémia", "DVSC", "Vasas FC", "ETO FC"]
  y-axis "nap"
  bar [43.4, 31.8, 23.1, 13.2, 10.3, 4.2]
```

```mermaid
xychart-beta
  title "Nyitás órája"
  x-axis ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23"]
  y-axis "db"
  bar [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0]
```

```mermaid
xychart-beta
  title "Nyitás napja"
  x-axis ["H", "K", "Sze", "Cs", "P", "Szo", "V"]
  y-axis "db"
  bar [1, 2, 2, 0, 1, 0, 0]
```

| Hazai klub | Nyitások | Medián (nap a meccs előtt) | Legkorábban | Legkésőbb |
|---|---|---|---|---|
| MTK | 1 | 43.4 | 43.4 | 43.4 |
| ZTE FC | 1 | 31.8 | 31.8 | 31.8 |
| Szeged-Csanád Grosics Akadémia | 1 | 23.1 | 23.1 | 23.1 |
| DVSC | 1 | 13.2 | 13.2 | 13.2 |
| Vasas FC | 1 | 10.3 | 10.3 | 10.3 |
| ETO FC | 1 | 4.2 | 4.2 | 4.2 |

## Újpest idegenben: meddig volt vendégjegy

| Meccs | Először kapható (észlelve) | Elfogyott | Órák | Szabad hely (max) |
|---|---|---|---|---|
| Szeged-Csanád Grosics Akadémia – Újpest FC | 2026-10-06 18:00 | nem fogyott el: a meccs kezdetén zárult (68 hely maradt) | – | 269 |
| MTK – Újpest FC | 2026-10-16 08:18 | 2026-11-25 19:18 | 972.0 | 461 |
| ETO FC – Újpest FC | 2026-10-20 12:11 | 2026-10-21 20:20 | 32.2 | 0 |
| DVSC – Újpest FC | 2026-10-26 11:04 | nem fogyott el: a meccs kezdetén zárult (861 hely maradt) | – | 1409 |
| Vasas FC – Újpest FC | 2026-12-02 12:26 | 2026-12-08 13:11 | 144.7 | 692 |
| ZTE FC – Újpest FC | 2026-12-30 00:07 | – | még kapható / nincs adat | – |

A szabad helyek 2026-11-25 előtt a fenntartott szektorok helyeit is tartalmazták.

## Újpest idegenben: fenntartott szektorok (csak külön jogosultsággal)

| Meccs | Először kapható (észlelve) | Elfogyott | Órák | Szabad hely (max) |
|---|---|---|---|---|
| MTK – Újpest FC | 2026-11-25 20:08 | 2026-11-26 19:13 | 23.1 | 4 |

## Újpest idegenben: újranyitások (pótlólagos jegyek, visszaváltás)

| Meccs | Újra kapható (észlelve) | Szabad hely (max) | Újra elfogyott | Órák |
|---|---|---|---|---|
| ETO FC – Újpest FC | 2026-10-22 17:00 | 142 | 2026-10-24 14:07 | 45.1 |
| Vasas FC – Újpest FC | 2026-12-08 14:15 | 1 | 2026-12-08 16:17 | 2.0 |

## Meccs körüli sűrítés (zárás a kezdéshez képest)

| Meccs | Kezdés | Ablak | Állapot az elején | Változások az ablakban | Állapot a végén |
|---|---|---|---|---|---|
| DVSC – Újpest FC | 2026-11-08 15:30 | 12:30–15:45 (5 min) | open | nincs | open |
| MTK – Újpest FC | 2026-11-28 16:45 | 13:45–17:00 (5 min) | blocked | nincs | blocked |
| Vasas FC – Újpest FC | 2026-12-12 19:30 | 16:30–19:45 (5 min) | blocked | 18:04 blocked→closed (-85 perc) | closed |

## Gyorsítások

| Kimenet | db |
|---|---|
| expired | 5 |
| on_sale | 3 |

## Események típus szerint

| Esemény | db |
|---|---|
| free_seats | 644 |
| unlisted | 50 |
| listed | 35 |
| observed | 23 |
| guest_state | 16 |
| notified | 11 |
| boost_started | 9 |
| boost_ended | 8 |
| guest_baseline | 3 |
| kickoff_window_started | 3 |
| kickoff_window_ended | 3 |
| reserved_state | 2 |
| boost_cancelled | 1 |
