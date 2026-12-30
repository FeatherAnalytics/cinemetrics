"""A watchlist sync must be complete or not happen: a gap would read as removals."""

from types import SimpleNamespace

import pytest

from ingest.letterboxd_film_page import FilmPageIds, fetch_film_ids
from ingest.letterboxd_watchlist import WatchlistEntry, WatchlistError, fetch_watchlist
from scripts import sync_watchlist
from scripts.sync_watchlist import merge


def _site(total: int | list[int], *pages: list[str]):
    def fetch(url: str, **_):
        number = int(url.rstrip("/").rsplit("/", 1)[1])
        names = pages[number - 1] if number <= len(pages) else []
        items = "".join(
            f'<div data-item-slug="{n.lower()}" data-item-name="{n} (2001)"></div>' for n in names
        )
        count = total[number - 1] if isinstance(total, list) else total
        html = f'<div class="js-watchlist-content" data-num-entries="{count}">{items}</div>'
        return SimpleNamespace(status_code=200, text=html)

    return fetch


def test_reads_every_page() -> None:
    entries = fetch_watchlist("me", fetch=_site(3, ["A", "B"], ["C"]), delay=0)
    assert entries[2] == WatchlistEntry("c", "C", "2001")
    assert len(entries) == 3


@pytest.mark.parametrize("pages", [(["A", "B"],), (["A", "B"], ["A", "B"], ["A", "B"])])
def test_rejects_a_short_or_repeating_list(pages) -> None:
    with pytest.raises(WatchlistError):
        fetch_watchlist("me", fetch=_site(3, *pages), delay=0)


def test_rejects_a_list_edited_while_it_is_read() -> None:
    with pytest.raises(WatchlistError):
        fetch_watchlist("me", fetch=_site([4, 3], ["A", "B"], ["D"]), delay=0)


def test_merge_looks_up_only_new_films() -> None:
    known = {"tmdb_id": "1", "added_date": "2020-01-01", "letterboxd_slug": "known"}
    removed = {"tmdb_id": "2", "added_date": "2020-01-02", "letterboxd_slug": "removed"}
    pages = {
        "https://letterboxd.com/film/new/": FilmPageIds(tmdb_id=3, content_type="movie"),
        "https://letterboxd.com/film/show/": FilmPageIds(tmdb_id=1, content_type="tv"),
    }
    entries = [WatchlistEntry(slug, slug, "2001") for slug in ("new", "show", "known")]
    rows = merge(entries, [known, removed], "2026-01-01", pages.__getitem__)
    assert [(r["tmdb_id"], r["added_date"]) for r in rows] == [
        ("1", "2020-01-01"),
        ("3", "2026-01-01"),
    ]


def test_a_failed_film_page_leaves_the_seed_untouched(tmp_path, monkeypatch) -> None:
    seed = tmp_path / "watchlist.csv"
    seed.write_text("tmdb_id,title,release_year,added_date,letterboxd_slug\n1,A,2001,2020-01-01,a\n")
    before = seed.read_bytes()

    def error_page(url: str, **_):
        response = SimpleNamespace(status_code=200, text="maintenance")
        return fetch_film_ids(url, fetch=lambda *_, **__: response, delay=0)

    monkeypatch.setenv("LETTERBOXD_USER", "me")
    monkeypatch.setattr(sync_watchlist, "SEED", seed)
    monkeypatch.setattr(sync_watchlist, "fetch_watchlist", lambda _: [WatchlistEntry("b", "B", "")])
    monkeypatch.setattr(sync_watchlist, "fetch_film_ids", error_page)
    sync_watchlist.main()
    assert seed.read_bytes() == before
