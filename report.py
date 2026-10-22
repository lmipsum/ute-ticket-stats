"""Builds README.md from events/*.csv (written by ute-ticket-watch, app/stats.py).

Stdlib only; run by .github/workflows/report.yml. GitHub renders the Mermaid
charts and tables of the README itself. Times are shown in Budapest time.
"""

import csv
import glob
import statistics
from collections import Counter, defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    LOCAL = ZoneInfo("Europe/Budapest")
except ZoneInfoNotFoundError:  # no time zone data (e.g. Windows without tzdata): UTC then
    LOCAL = timezone.utc
DAYS = ["H", "K", "Sze", "Cs", "P", "Szo", "V"]


def load():
    rows = []
    for path in sorted(glob.glob("events/*.csv")):
        with open(path, encoding="utf-8", newline="") as f:
            rows += list(csv.DictReader(f))
    for r in rows:
        r["t"] = utc(r["time_utc"])
    return sorted(rows + baseline_openings(rows), key=lambda r: r["t"])


def utc(text):
    return datetime.strptime(text, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)


def baseline_openings(rows):
    """A match already on sale when the statistics began (guest_baseline) carries
    the time its sale opened (detail "on_sale_at=..."): counted as an opening then."""
    out = []
    for r in rows:
        if r["event"] != "guest_baseline" or not r.get("detail", "").startswith("on_sale_at="):
            continue
        opened = utc(r["detail"].split("=", 1)[1])
        kickoff = utc(r["kickoff_utc"]) if r.get("kickoff_utc") else None
        out.append(dict(r, event="guest_state", prev_state="closed", state="open", t=opened, free_seats="",
                        days_before="%.2f" % ((kickoff - opened).total_seconds() / 86400) if kickoff else ""))
    return out


def num(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def local(t):
    return t.astimezone(LOCAL)


def club_name(r):
    """The home club, which opens the sale - not the listing it was seen on
    (jegymester-3017, Újpest's own list, shows every away match)."""
    return r.get("home") or r.get("club_label") or r.get("club") or "?"


def chart(title, labels, values, y_title):
    if not labels or not any(values):
        return "_nincs még adat_\n"
    quoted = ", ".join('"%s"' % l.replace('"', "'") for l in labels)
    return ("```mermaid\nxychart-beta\n  title \"%s\"\n  x-axis [%s]\n  y-axis \"%s\"\n  bar [%s]\n```\n"
            % (title, quoted, y_title, ", ".join("%g" % v for v in values)))


def table(header, rows):
    if not rows:
        return "_nincs még adat_\n"
    out = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    out += ["| " + " | ".join(str(c) for c in row) + " |" for row in rows]
    return "\n".join(out) + "\n"


def sale_openings(rows):
    """When a sale opened: jegymester.hu's sale flag (every listed match of a club),
    and the watched team's away sectors turning open (every site)."""
    openings = []
    for r in rows:
        if r["event"] == "sale_started" or (r["event"] == "guest_state" and r.get("state") == "open"
                                            and r.get("prev_state") in ("", "closed", "None")):
            openings.append(r)
    return openings


def sell_outs(rows):
    """Per watched away match: first open, first sold out (blocked, or closed after open)."""
    by_match = defaultdict(list)
    for r in rows:
        if r["event"] in ("guest_state", "free_seats"):
            by_match[(r.get("club"), r.get("fixture_id"))].append(r)
    result = []
    for (_, fid), events in by_match.items():
        opened = next((r for r in events if r.get("state") == "open"), None)
        if not opened:
            continue
        gone = next((r for r in events if r["t"] > opened["t"] and r.get("state") in ("blocked", "closed")), None)
        # Only this sale's seats: an extra batch after the sell-out is a reopening (below).
        seats = [num(r.get("free_seats")) for r in events
                 if num(r.get("free_seats")) is not None and (not gone or r["t"] <= gone["t"])]
        result.append((opened, gone, max(seats) if seats else None))
    return sorted(result, key=lambda x: x[0]["t"])


def reopenings(rows):
    """Away tickets on sale again after an earlier sale (an extra batch, returned
    tickets): per match, every open after a sell-out or close, with the most free
    seats seen while open and when they were gone again. A match first seen
    "blocked" counts as sold out, as in sale_openings."""
    by_match = defaultdict(list)
    for r in rows:
        if r["event"] in ("guest_state", "guest_baseline", "free_seats"):
            by_match[(r.get("club"), r.get("fixture_id"))].append(r)
    result = []
    for events in by_match.values():
        sold, is_open, current = False, False, None
        for r in events:  # load() sorted them by time
            state, seats = r.get("state"), num(r.get("free_seats"))
            if r["event"] == "free_seats":
                if current and not current["gone"] and seats is not None:
                    current["seats"] = max(current["seats"] or 0, seats)
            elif state == "open":
                if sold and not is_open:
                    current = {"row": r, "seats": seats, "gone": None}
                    result.append(current)
                sold = is_open = True
            elif state in ("blocked", "closed"):
                if is_open and current and not current["gone"]:
                    current["gone"] = r
                sold = sold or state == "blocked"
                is_open = False
    return sorted(result, key=lambda x: x["row"]["t"])


def opening_charts(openings):
    lines = []
    per_club = defaultdict(list)
    for r in openings:
        d = num(r.get("days_before"))
        if d is not None:
            per_club[club_name(r)].append(d)
    clubs = sorted(per_club, key=lambda c: statistics.median(per_club[c]), reverse=True)
    lines.append(chart("Nyitás a meccs előtt (nap, medián)", clubs,
                       [round(statistics.median(per_club[c]), 1) for c in clubs], "nap"))
    hours = Counter(local(r["t"]).hour for r in openings)
    lines.append(chart("Nyitás órája", ["%d" % h for h in range(24)], [hours.get(h, 0) for h in range(24)], "db"))
    days = Counter(local(r["t"]).weekday() for r in openings)
    lines.append(chart("Nyitás napja", DAYS, [days.get(i, 0) for i in range(7)], "db"))
    lines.append(table(["Hazai klub", "Nyitások", "Medián (nap a meccs előtt)", "Legkorábban", "Legkésőbb"],
                       [(c, len(per_club[c]), round(statistics.median(per_club[c]), 1),
                         round(max(per_club[c]), 1), round(min(per_club[c]), 1)) for c in clubs]))

    return lines


def main():
    rows = load()
    lines = ["# UTE jegystatisztika", ""]
    if not rows:
        lines += ["Még nincs adat: az első események az `events/` mappába érkeznek.", ""]
    else:
        last = local(rows[-1]["t"]).strftime("%Y-%m-%d %H:%M")
        lines += ["%d esemény, %s – %s (%s). Nyers adatok: `events/ÉÉÉÉ-HH.csv`."
                  % (len(rows), local(rows[0]["t"]).strftime("%Y-%m-%d"), last,
                     "UTC" if LOCAL is timezone.utc else "Budapest idő"), ""]

        openings = sale_openings(rows)
        lines += ["## Mikor nyit a jegyárusítás", ""]
        if not openings:
            lines.append("_nincs még adat_\n")
        else:
            lines += opening_charts(openings)

        lines += ["## Újpest idegenben: meddig volt vendégjegy", ""]
        sold = []
        for opened, gone, seats in sell_outs(rows):
            hours_open = round((gone["t"] - opened["t"]).total_seconds() / 3600, 1) if gone else "még kapható / nincs adat"
            sold.append(("%s – %s" % (opened.get("home"), opened.get("away")), local(opened["t"]).strftime("%Y-%m-%d %H:%M"),
                         local(gone["t"]).strftime("%Y-%m-%d %H:%M") if gone else "–", hours_open,
                         "%d" % seats if seats is not None else "–"))
        lines.append(table(["Meccs", "Először kapható (észlelve)", "Elfogyott", "Órák", "Szabad hely (max)"], sold))

        lines += ["## Újpest idegenben: újranyitások (pótlólagos jegyek, visszaváltás)", ""]
        again = []
        for r in reopenings(rows):
            row, gone = r["row"], r["gone"]
            again.append(("%s – %s" % (row.get("home"), row.get("away")), local(row["t"]).strftime("%Y-%m-%d %H:%M"),
                          "%d" % r["seats"] if r["seats"] is not None else "–",
                          local(gone["t"]).strftime("%Y-%m-%d %H:%M") if gone else "–",
                          round((gone["t"] - row["t"]).total_seconds() / 3600, 1) if gone else "még kapható / nincs adat"))
        lines.append(table(["Meccs", "Újra kapható (észlelve)", "Szabad hely (max)", "Újra elfogyott", "Órák"], again))

        lines += ["## Gyorsítások", ""]
        boosts = [r for r in rows if r["event"] in ("boost_started", "boost_ended", "boost_cancelled")]
        outcome = Counter(r.get("state") or "?" for r in boosts if r["event"] == "boost_ended")
        lines.append(table(["Kimenet", "db"], sorted(outcome.items())))

        lines += ["## Események típus szerint", ""]
        lines.append(table(["Esemény", "db"], Counter(r["event"] for r in rows).most_common()))
    with open("README.md", "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


if __name__ == "__main__":
    main()
