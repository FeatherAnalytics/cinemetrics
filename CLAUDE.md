# Cinemetrics

Personal film analytics pipeline: Letterboxd watch history → dbt/DuckDB → Next.js dashboard.

## Git

- **Branches**: Feature branches only; no direct commits to `final-cut` (except automated data updates).

## Tech Stack

- **Python**: 3.11+, managed by `uv`. Type hints on all functions. Lint with `ruff`.
- **Data**: dbt-duckdb. Seeds (committed CSVs) are the source of truth. All transformations in dbt.
- **Web**: Next.js 16 static export, React 19, D3.js, Tailwind 4, Vitest.

## Data Pipeline

- **Primary key**: `tmdb_id` (integer). `imdb_id` kept as secondary identifier.
- **Rating scale**: 0–100 (`my_rating`). `star_rating` is 0–5; the factor is exactly 20.
- **Seeds are append-only**: The auto-updater appends new rows; never modifies existing data.
  One-off repairs go in their own `scripts/` file with a `--apply` flag, never in `update.py`.
  One exception is `candidate_enrichment.csv`, which `fetch_candidates.py` rewrites in
  place. It holds no history — every column is re-derivable from TMDB and OMDb — and a row
  whose OMDb half never landed can only be finished by editing it. The rule still holds for
  the row *count*: that writer adds and fills rows, never removes one.
  `watchlist.csv` is the other: `sync_watchlist.py` replaces it, because films leave the list.
- **A candidate is finished when it has OMDb data, not when it has a `tmdb_id`.**
  `fetch_candidates.py` used to dedupe on id alone, so any row written without its OMDb half
  was never revisited. The pool is ~46k rows; growth is capped at 300 admissions per night
  (watchlist first, then similar hits, then list hits by TMDB vote count), not by pruning — the row-count
  rule stands. Doneness is now `ingest.enrich.has_omdb_data` plus `omdb_status`. Each candidate
  carries a `source` column (watchlist, similar, popular, top_rated, legacy) tracking
  how it entered the pool. Legacy rows with `omdb_status = ok_legacy` are re-verified with
  leftover OMDb budget each night (up to 500 calls); each becomes `ok` or `not_a_film`. The
  warm actions/cache from the nightly means cached rows cost no API call.
- **Candidates are films only.** TV shows that leak in through TMDB's movie endpoints
  (where the `imdb_id` points at a series) are excluded by OMDb's `Type` field — their
  `omdb_status` is set to `not_a_film` and `dim_candidate` filters them out. Do not exclude
  by `rated` or genre — TV-rated films (Netflix originals, etc.) are films.
- **Never use `csv.writer`/`csv.DictWriter` directly** — use `ingest.csvio.dict_writer`.
  The csv module defaults to CRLF line endings on *every* platform, while
  `.gitattributes` checks seeds out as LF. Mixing the two makes DuckDB's sniffer fail
  the dbt build (`Error when sniffing file`). This bug recurred for months because it
  only appeared after new rows were appended to a clean checkout.
- **Shorts are logged but not counted.** `stg_film_log` drops films of 40 minutes or less, so
  no mart, chart or embedding sees them. The seed keeps the rows.
- **Tests never assert a figure or a finding from the published data.** The nightly appends to
  it and a red test blocks the deploy, so `expect(x).toBe("1.12")` takes the site offline for
  updates the next time I watch something. Recompute the expectation from the payload, or pass
  the component fixed inputs and check both wordings.
- **Three-state `liked`**: `true`/`false`/NULL, where NULL means *unknown* (the 129
  pre-Letterboxd rows), not "not liked". Always filter `liked is not null` before
  computing an affection rate — collapsing them understates it by ~7.5 points.
- **`is_rewatch` is three-state the same way**, but the column does not say so:
  the 129 sheet-era rows are all `false` because the Google Sheet had no such
  field, not because they were first viewings.
- **Use `is_rewatch_effective`, not `is_rewatch`, to ask whether a viewing was a
  rewatch.** `fct_watches` derives it as the recorded flag OR `is_return` (an
  earlier watch of the same film exists in the data). The ordinal half is
  era-independent, so it recovers the sheet-era returns the flag misses. Neither
  half works alone — the flag is the only evidence for the 87 films whose single
  row predates their first viewing. `is_rewatch` stays raw because the published
  "flagged rewatches" figure is about it.
- **The rewatch rate divides by `liked is not null or is_return`** — the rows the
  data can answer for. Dividing by every row understates it by ~5 points. Still
  unknowable: a sheet-era row that is its film's first appearance.
- **Cut "X versus everything else" against X's immediate neighbors before
  publishing it.** This library changed character around mid-2022: the early
  years are high-volume and low-rated, so any "everything else" bucket is mostly
  them, and a contrast against it measures the era rather than the thing. The
  grad-school span looks +5.0 points against all other watches and +0.7 against
  the years either side of it. A travel day looks 5.8x likelier to hold two films
  until you notice travel days are inside the baseline too, and then it is 6.3x.
  Both figures reached a page before anyone checked what the baseline contained.
- **"Rewatches" and "returns" are different numbers.** 87 of the 206 flagged
  rewatches are films whose first viewing predates the dataset, so they appear
  once. Counting rows in the data gives 119 returns across 83 films. State which
  one a figure means.
- **Pipeline order**: RSS parse → enrich new films → dbt build → export JSON → train embeddings → upload to R2.
- **Franchise rollups**: curated in the `franchise_mapping()` macro (`transform/macros/`), keyed by collection, tmdb_id, or director.

## Commands

```
make setup    # Install all dependencies
make dev      # Start Next.js dev server
make build    # Full pipeline: dbt → export → web build
make test     # All tests: ruff + eslint + dbt + vitest
make update   # Auto-update from Letterboxd RSS
```

## Deployment

- **Host**: GitHub Pages at `featheranalytics.dev/cinemetrics`
- **Static export**: `output: "export"` with `basePath: "/cinemetrics"`
- **Auto-updates**: Daily GitHub Action fetches Letterboxd RSS, enriches new films, rebuilds, and deploys.
