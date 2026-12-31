"""Builds the statistics page (public/index.html) from events/*.csv, written by
the ticket watcher.

Stdlib only; run by .github/workflows/page.yml, which publishes public/ on
GitHub Pages. The figures go into the page as JSON; page/index.html draws them.
Times are shown in Budapest time.
"""

import csv
import glob
import json
import os
from collections import Counter, defaultdict
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    LOCAL = ZoneInfo("Europe/Budapest")
except ZoneInfoNotFoundError:  # no time zone data (e.g. Windows without tzdata): UTC then
    LOCAL = timezone.utc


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


def stamp(t):
    """A time as the page shows it: Budapest wall clock, to the minute."""
    return local(t).strftime("%Y-%m-%dT%H:%M") if t else None


def match_name(r):
    return f"{r.get('home')} – {r.get('away')}"


def sales(rows, events, now):
    """Per sale (sell_outs): the outcome and the free seats seen, for the page."""
    seats_event = events[1]
    series = defaultdict(list)
    for r in rows:
        if r["event"] == seats_event and num(r.get("free_seats")) is not None:
            series[(r.get("club"), r.get("fixture_id"))].append([stamp(r["t"]), num(r.get("free_seats"))])
    result = []
    for opened, gone, seats, last in sell_outs(rows, events):
        k = kickoff(opened)
        if gone and sale_ended_at_kickoff(gone):
            status, end = "kickoff", None
        elif gone:
            status, end = "sold", gone["t"]
        elif k is not None and k <= now:
            status, end = "nodata", None
        else:
            status, end = "open", None
        result.append({
            "match": match_name(opened), "competition": opened.get("competition"),
            "kickoff": stamp(k), "opened": stamp(opened["t"]), "gone": stamp(end),
            "hours": round((end - opened["t"]).total_seconds() / 3600, 1) if end else None,
            "max": seats, "last": last, "status": status,
            "series": series[(opened.get("club"), opened.get("fixture_id"))],
        })
    return result


def page_data(rows, now):
    """Everything the page shows, as plain JSON values."""
    openings = [{"club": club_name(r), "match": match_name(r), "at": stamp(r["t"]),
                 "days": num(r.get("days_before")), "hour": local(r["t"]).hour,
                 "weekday": local(r["t"]).weekday()} for r in sale_openings(rows)]
    reopened = [{"match": match_name(x["row"]), "at": stamp(x["row"]["t"]), "max": x["seats"],
                 "gone": stamp(x["gone"]["t"]) if x["gone"] else None,
                 "hours": round((x["gone"]["t"] - x["row"]["t"]).total_seconds() / 3600, 1) if x["gone"] else None}
                for x in reopenings(rows)]
    windows = [dict(zip(["match", "kickoff", "window", "start", "changes", "end"], w)) for w in kickoff_windows(rows)]
    boosts = Counter(r.get("state") or "?" for r in rows if r["event"] == "boost_ended")
    return {
        "generated": stamp(now),
        "first": stamp(rows[0]["t"]) if rows else None,
        "last": stamp(rows[-1]["t"]) if rows else None,
        "count": len(rows),
        "matches": len({(r.get("club"), r.get("fixture_id")) for r in rows if r.get("fixture_id")}),
        "openings": openings,
        "away": sales(rows, ("guest_state", "free_seats"), now),
        "reserved": sales(rows, ("reserved_state", "reserved_free_seats"), now),
        "reopenings": reopened,
        "windows": windows,
        "boosts": sorted(boosts.items()),
        "events": [[stamp(r["t"]), r["event"], r.get("seller") or "", match_name(r) if r.get("home") else "",
                    r.get("state") or "", r.get("free_seats") or ""] for r in rows],
    }


def main():
    data = json.dumps(page_data(load(), datetime.now(timezone.utc)), ensure_ascii=False)
    with open("page/index.html", encoding="utf-8") as f:
        # "</" inside the JSON would end the script element early.
        html = f.read().replace("/*DATA*/null", data.replace("</", "<\\/"))
    os.makedirs("public", exist_ok=True)
    with open("public/index.html", "w", encoding="utf-8") as f:
        f.write(html)


if __name__ == "__main__":
    main()
