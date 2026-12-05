"""Builds README.md from events/*.csv (written by notixy, internal/stats).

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
    and the watched team's away sectors open for the first time (every site),
    from closed or from blocked: a sector locked before its sale reads blocked.
    Rows are in time order (load)."""
    openings, opened = [], set()
    for r in rows:
        if r["event"] == "sale_started":
            openings.append(r)
        elif r["event"] == "guest_state" and r.get("state") == "open":
            match = (r.get("club"), r.get("fixture_id"))
            if match not in opened:
                opened.add(match)
                openings.append(r)
    return openings


def kickoff(r):
    return utc(r["kickoff_utc"]) if r.get("kickoff_utc") else None


def sell_outs(rows, events=("guest_state", "free_seats")):
    """Per watched away match: first open, first gone (blocked, or closed after
    open), most free seats. "Gone" can also be the sale closing at kickoff with
    seats left (see sale_ended_at_kickoff). events are the state and free-seat
    rows of the sale: the public away sectors', or the reserved ones'."""
    by_match = defaultdict(list)
    for r in rows:
        if r["event"] in events:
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
        last = seats[-1] if seats else None
        result.append((opened, gone, max(seats) if seats else None, last))
    return sorted(result, key=lambda x: x[0]["t"])


# A sale that closes this close to kickoff, or after it, ended with the match,
# not with the tickets (the check after kickoff sees the sector closed).
KICKOFF_CLOSE_MARGIN_S = 30 * 60


def sale_ended_at_kickoff(gone):
    k = kickoff(gone)
    return (gone.get("state") == "closed" and k is not None
            and (gone["t"] - k).total_seconds() >= -KICKOFF_CLOSE_MARGIN_S)


def sell_out_row(opened, gone, seats, last, now):
    """(match, first open, sold out, hours, most free seats) for the table."""
    match = "%s – %s" % (opened.get("home"), opened.get("away"))
    first = local(opened["t"]).strftime("%Y-%m-%d %H:%M")
    most = "%d" % seats if seats is not None else "–"
    k = kickoff(opened)
    if gone and sale_ended_at_kickoff(gone):
        left = " (%d hely maradt)" % last if last else ""
        return match, first, "nem fogyott el: a meccs kezdetén zárult" + left, "–", most
    if gone:
        return (match, first, local(gone["t"]).strftime("%Y-%m-%d %H:%M"),
                round((gone["t"] - opened["t"]).total_seconds() / 3600, 1), most)
    if k is not None and k <= now:
        return match, first, "–", "nincs adat (a meccs lement)", most
    return match, first, "–", "még kapható / nincs adat", most


def reopenings(rows):
    """Away tickets on sale again after an earlier sale (an extra batch, returned
    tickets): per match, every open after a sell-out or close, with the most free
    seats seen while open and when they were gone again. Nothing is sold before
    the first open, so a match first seen "blocked" opens, as in sale_openings."""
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
                is_open = False
    return sorted(result, key=lambda x: x["row"]["t"])


def kickoff_windows(rows):
    """Per kickoff window (kickoff_window_started; detail "<start> - <end> every N min"):
    the away state at its start and end, and every state change inside it, with
    minutes relative to kickoff. These changes are measured at the window's
    interval, those outside it only at the club's own (often daily) interval."""
    changes = defaultdict(list)
    ended = {}
    for r in rows:
        key = (r.get("club"), r.get("fixture_id"))
        if r["event"] == "guest_state":
            changes[key].append(r)
        elif r["event"] == "kickoff_window_ended":
            ended[key] = r
    result = []
    for r in rows:
        if r["event"] != "kickoff_window_started":
            continue
        key = (r.get("club"), r.get("fixture_id"))
        span, _, every = r.get("detail", "").partition(" every ")
        start, _, end = span.partition(" - ")
        try:
            start, end = utc(start), utc(end)
        except ValueError:
            continue
        k = kickoff(r)
        inside = []
        for c in changes[key]:
            if start <= c["t"] <= end:
                rel = " (%+d perc)" % round((c["t"] - k).total_seconds() / 60) if k else ""
                inside.append("%s %s→%s%s" % (local(c["t"]).strftime("%H:%M"), c.get("prev_state") or "?", c.get("state"), rel))
        last = ended.get(key)
        result.append(("%s – %s" % (r.get("home"), r.get("away")),
                       local(k).strftime("%Y-%m-%d %H:%M") if k else "–",
                       "%s–%s (%s)" % (local(start).strftime("%H:%M"), local(end).strftime("%H:%M"), every or "?"),
                       r.get("state") or "–",
                       ", ".join(inside) or "nincs",
                       (last.get("state") or "–") if last else "fut"))
    return result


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
        now = datetime.now(timezone.utc)
        sold = [sell_out_row(*s, now) for s in sell_outs(rows)]
        lines.append(table(["Meccs", "Először kapható (észlelve)", "Elfogyott", "Órák", "Szabad hely (max)"], sold))
        lines += ["A szabad helyek 2026-11-25 előtt a fenntartott szektorok helyeit is tartalmazták.", ""]

        lines += ["## Újpest idegenben: fenntartott szektorok (csak külön jogosultsággal)", ""]
        reserved = [sell_out_row(*s, now) for s in sell_outs(rows, ("reserved_state", "reserved_free_seats"))]
        lines.append(table(["Meccs", "Először kapható (észlelve)", "Elfogyott", "Órák", "Szabad hely (max)"], reserved))

        lines += ["## Újpest idegenben: újranyitások (pótlólagos jegyek, visszaváltás)", ""]
        again = []
        for r in reopenings(rows):
            row, gone = r["row"], r["gone"]
            again.append(("%s – %s" % (row.get("home"), row.get("away")), local(row["t"]).strftime("%Y-%m-%d %H:%M"),
                          "%d" % r["seats"] if r["seats"] is not None else "–",
                          local(gone["t"]).strftime("%Y-%m-%d %H:%M") if gone else "–",
                          round((gone["t"] - row["t"]).total_seconds() / 3600, 1) if gone else "még kapható / nincs adat"))
        lines.append(table(["Meccs", "Újra kapható (észlelve)", "Szabad hely (max)", "Újra elfogyott", "Órák"], again))

        lines += ["## Meccs körüli sűrítés (zárás a kezdéshez képest)", ""]
        lines.append(table(["Meccs", "Kezdés", "Ablak", "Állapot az elején", "Változások az ablakban", "Állapot a végén"],
                           kickoff_windows(rows)))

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
