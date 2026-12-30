"""Rewrite transform/seeds/watchlist.csv from the public Letterboxd watchlist.

The seed is replaced rather than appended to because a watchlist is a current-state
list: films leave it. Letterboxd's page has no added date, so a film gets the date
this script first saw it.

If any page fails, the committed list stays as it is and the script exits 0, since a
stale badge is not worth stopping the nightly for.
"""

import csv
import os
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

import requests
from dotenv import load_dotenv

from ingest.csvio import write_rows
from ingest.letterboxd_film_page import FilmPageError, FilmPageIds, fetch_film_ids
from ingest.letterboxd_watchlist import WatchlistEntry, WatchlistError, fetch_watchlist

SEED = Path(__file__).resolve().parents[1] / "transform" / "seeds" / "watchlist.csv"
COLUMNS = ["tmdb_id", "title", "release_year", "added_date", "letterboxd_slug"]


def _warn(message: str) -> None:
    print(f"::warning title=Watchlist sync::{message}")


def merge(
    entries: list[WatchlistEntry],
    current: list[dict[str, str]],
    today: str,
    film_ids: Callable[[str], FilmPageIds],
) -> list[dict[str, str]]:
    """Build seed rows for the listed films, looking up only those not seen before."""
    known = {row["letterboxd_slug"]: row["tmdb_id"] for row in current}
    added = {row["tmdb_id"]: row["added_date"] for row in current}
    rows: dict[str, dict[str, str]] = {}
    for entry in entries:
        tmdb_id = known.get(entry.slug)
        if tmdb_id is None:
            ids = film_ids(f"https://letterboxd.com/film/{entry.slug}/")
            if not ids.is_film:
                if ids.content_type != "tv":
                    _warn(f"skipped {entry.title}: its page has no TMDB id")
                continue
            tmdb_id = str(ids.tmdb_id)
        rows[tmdb_id] = {
            "tmdb_id": tmdb_id,
            "title": entry.title,
            "release_year": entry.year,
            "added_date": added.get(tmdb_id, today),
            "letterboxd_slug": entry.slug,
        }
    return sorted(rows.values(), key=lambda row: (row["added_date"], row["title"]))


def main() -> None:
    load_dotenv()
    user = os.environ.get("LETTERBOXD_USER")
    if not user:
        raise SystemExit("LETTERBOXD_USER not set")
    with SEED.open(encoding="utf-8", newline="") as fh:
        current = list(csv.DictReader(fh))
    today = datetime.now(UTC).strftime("%Y-%m-%d")
    try:
        rows = merge(fetch_watchlist(user), current, today, fetch_film_ids)
    except (WatchlistError, FilmPageError, requests.RequestException) as err:
        _warn(f"kept the committed list: {err}")
        return
    before = {row["tmdb_id"] for row in current}
    after = {row["tmdb_id"] for row in rows}
    write_rows(SEED, rows, COLUMNS, strict=True)
    added, removed = len(after - before), len(before - after)
    print(f"watchlist: {len(rows)} films, {added} added, {removed} removed")


if __name__ == "__main__":
    main()
