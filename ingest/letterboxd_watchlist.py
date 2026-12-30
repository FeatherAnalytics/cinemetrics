"""Read a public Letterboxd watchlist, which lists film pages but no TMDB ids."""

import re
import time
from dataclasses import dataclass

import requests
from bs4 import BeautifulSoup

from ingest.letterboxd_film_page import BROWSER_HEADERS, Fetch

NAME_AND_YEAR = re.compile(r"^(.*?)(?: \((\d{4})\))?$")


class WatchlistError(RuntimeError):
    """The watchlist could not be read in full."""


@dataclass(frozen=True)
class WatchlistEntry:
    slug: str
    title: str
    year: str


def parse_page(html: str) -> tuple[int, list[WatchlistEntry]]:
    """Return the size of the whole list and the entries on this page."""
    soup = BeautifulSoup(html, "lxml")
    container = soup.select_one(".js-watchlist-content[data-num-entries]")
    if container is None:
        raise WatchlistError("page has no watchlist count")
    entries = []
    try:
        for item in container.select("[data-item-slug]"):
            match = NAME_AND_YEAR.match(str(item["data-item-name"]))
            title, year = match.groups() if match else ("", None)
            entries.append(WatchlistEntry(str(item["data-item-slug"]), title, year or ""))
        return int(str(container["data-num-entries"])), entries
    except (KeyError, ValueError) as err:
        raise WatchlistError(f"unexpected page markup: {err!r}") from err


def fetch_watchlist(
    user: str, *, fetch: Fetch = requests.get, delay: float = 1.0
) -> list[WatchlistEntry]:
    """Read every page, or raise: a partial list would look like removed films."""
    entries: dict[str, WatchlistEntry] = {}
    expected = None
    page = 1
    while True:
        url = f"https://letterboxd.com/{user}/watchlist/page/{page}/"
        response = fetch(url, headers=BROWSER_HEADERS, timeout=30)
        if response.status_code != 200:
            raise WatchlistError(f"HTTP {response.status_code} for watchlist page {page}")
        total, found = parse_page(response.text)
        # An edit mid-read shifts films between pages, so one can be missed.
        if expected not in (None, total):
            raise WatchlistError(f"list changed from {expected} to {total} while reading")
        expected = total
        before = len(entries)
        entries.update((entry.slug, entry) for entry in found)
        if len(entries) == before or len(entries) >= total:
            break
        page += 1
        time.sleep(delay)
    if not entries or len(entries) != total:
        raise WatchlistError(f"read {len(entries)} of {total} watchlist entries")
    return list(entries.values())
