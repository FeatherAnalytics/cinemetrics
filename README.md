# cinemetrics

<!--stat:watches-->837<!--/stat--> viewings of <!--stat:films-->700<!--/stat--> films across <!--stat:years_word-->eight<!--/stat--> years, from a single Letterboxd account. Enriched via TMDB and OMDb, modeled with dbt in DuckDB, served as a static Next.js film diary with an ML-powered recommendation engine.

**Live:** [featheranalytics.dev/cinemetrics](https://featheranalytics.dev/cinemetrics)

![Cross-filtered dashboard: the poster barcode hero and the first chart row](docs/images/hero.png)

## Why this exists

A personal film analytics project that started as a spreadsheet and became an end-to-end pipeline: ingest, model, export, deploy, recommend. The interesting part is not the stack — it is what the data says when you stop lying to it about what it recorded.

The home page shows my favorite films, viewing histories and directors. [Explore the diary](https://featheranalytics.dev/cinemetrics/explore/) for filters, stories and recommendations.

## What it does

- Cross-filtered dashboard: every chart responds to every filter in real time, and every view is a shareable URL (filters, stories, and per-chart deep links).
- Guided stories: one-tap findings (Spooktober, hidden gems, double features, franchise runs) that filter the charts and annotate what they show.
- Viewing habits over time: pace, seasonality, genre drift.
- Taste alignment with critics (Metascore, Rotten Tomatoes, IMDb).
- Rewatch patterns, rating changes, and franchise runs (TMDB collections rolled up into umbrella franchises like the MCU via a dbt macro).
- Recommendation engine: candidates ranked by predicted rating and by how much they resemble the films I choose to watch, with EN/Non-EN toggle, dashboard filter integration, and card captions connecting picks to films I rated highly.

## Data lessons

- **Three-state `liked`** — the <!--stat:sheet_era-->129<!--/stat--> pre-Letterboxd rows never recorded `liked` or `is_rewatch`. Collapsing the unknowns into `false` understates the affection rate by <!--stat:affection_delta-->7.2<!--/stat--> points. Always filter `liked is not null` first.
- **Rewatch versus return** — <!--stat:flagged_rewatches-->224<!--/stat--> rows are flagged as rewatches, but <!--stat:flagged_once-->88<!--/stat--> of those are films whose first viewing predates the dataset. Counting return visits in the data gives <!--stat:returns-->137<!--/stat--> across <!--stat:films_with_returns-->92<!--/stat--> films. State which one a figure means.
- **The factor of 20 is measured, not assumed** — `star_rating × 20 = rating_100` holds across the <!--stat:seed_rows_both-->712<!--/stat--> rows that arrived carrying both values. Derived in `stg_film_log.sql`.
- **Cut a contrast against its neighbors** — this library changed character around mid-2022. Any "everything else" bucket is mostly the high-volume, low-rated early years, so a contrast against it measures the era, not the thing.

## How it fits together

```mermaid
flowchart LR
  subgraph Sources
    letterboxd[Letterboxd RSS]
    tmdb[TMDB]
    omdb[OMDb]
  end
  subgraph Ingest
    update[update.py]
    fetch[fetch_candidates.py]
  end
  subgraph Model
    seeds[(seed CSVs)]
    dbt[dbt: staging → marts]
    db[(DuckDB)]
  end
  subgraph Publish
    export[export_web.py]
    train[train_embeddings.py]
    json[cinemetrics.json]
    r2[Cloudflare R2]
    site[GitHub Pages]
    drawer[Recommendation drawer]
  end

  letterboxd --> update
  tmdb --> update
  tmdb --> fetch
  omdb --> update
  omdb --> fetch
  update --> seeds
  fetch --> seeds
  seeds --> dbt
  dbt --> db
  db --> export
  db --> train
  export --> json
  train --> r2
  json --> site
  r2 --> drawer
  drawer --> site

  nightly{{Nightly Action}} -.-> update
  nightly -.-> fetch
  nightly -.-> dbt
  nightly -.-> export
  nightly -.-> train
```

- **Seeds**: committed CSVs — [`film_log.csv`](transform/seeds/film_log.csv) (watch history), [`film_enrichment.csv`](transform/seeds/film_enrichment.csv) (rated films), [`candidate_enrichment.csv`](transform/seeds/candidate_enrichment.csv) (recommendation pool from TMDB similar + popular).
- **Staging**: cleaned, typed views over the seeds ([`transform/models/staging/`](transform/models/staging/)).
- **Marts**: [`dim_film`](transform/models/marts/dim_film.sql), [`fct_watches`](transform/models/marts/fct_watches.sql), [`dim_candidate`](transform/models/marts/dim_candidate.sql). The [`franchise_mapping()`](transform/macros/franchise_mapping.sql) macro rolls TMDB collections up into umbrella franchises by collection, film, or director rules.
- **ML pipeline**: [`recommend/rank.py`](recommend/rank.py) fits two models on the watch log: a ridge regression that predicts my rating from critic and audience scores, trusting them less when few people voted, and a logistic regression that learns what I choose to watch from keywords, language, era and people. [`train_embeddings.py`](scripts/train_embeddings.py) publishes the scores to R2 along with sparse vectors, which the browser ([`web/src/lib/recommend.ts`](web/src/lib/recommend.ts)) uses for "more like this" and finding the closest diary film with a shared credit, series or subject. Two checks compare it with IMDb ratings weighted by vote count. On films it had not seen yet, it puts the one I rated higher first <!--stat:eval_pairs_balanced-->70.7<!--/stat-->% of the time, against <!--stat:eval_pairs_imdb-->70.6<!--/stat-->%. Of the <!--stat:eval_watchlist_films-->192<!--/stat--> watchlist films it can recommend, which it is never told are on the list, <!--stat:eval_watchlist_balanced-->44<!--/stat--> reach its top <!--stat:eval_watchlist_top-->500<!--/stat-->, against <!--stat:eval_watchlist_imdb-->39<!--/stat-->. Both gaps are small: most of the ranking's strength comes from good scores with enough votes behind them.
- **Auto-updates**: a daily GitHub Action ([`update-data.yml`](.github/workflows/update-data.yml)) fetches Letterboxd RSS, enriches new films, retrains if data changed, uploads to R2, deploys.

## Layout

| Path | Contents |
|---|---|
| [`recommend/`](recommend/) | Python: ML pipeline (feature encoding, model, explainability) |
| [`ingest/`](ingest/) | Python: TMDB + OMDb enrichment |
| [`transform/`](transform/) | dbt project (seeds → staging → marts) |
| [`scripts/`](scripts/) | export, candidate fetch, training, R2 upload |
| [`tests/`](tests/) | pytest: encoding, model, ingest, taste eval |
| [`web/`](web/) | Next.js dashboard + recommendation drawer |
| `data/` | `movies.duckdb`, `ml/` (gitignored) |

## Setup

```bash
make setup                # install Python (uv) + Node dependencies
cp .env.example .env      # add your TMDB, OMDb, and R2 keys
make build                # full pipeline: dbt → export → train → web build
make dev                  # start Next.js dev server at localhost:3000
```

See [`.env.example`](.env.example) for the full list of keys.

### Commands

All targets are defined in the [`Makefile`](Makefile).

| Command | What it does |
|---------|-------------|
| `make build` | Full pipeline: dbt build → export JSON → train embeddings → web build |
| `make dev` | Start Next.js dev server |
| `make test` | Run all tests: ruff + eslint + dbt + vitest |
| `make candidates` | Fetch candidate films from TMDB (similar + popular) |
| `make train` | Train embeddings (skips if data unchanged) |
| `make retrain` | Force retrain regardless of data changes |
| `make upload` | Upload embeddings to Cloudflare R2 |
| `make update` | Auto-update from Letterboxd RSS |
| `make docs` | Generate the dbt docs site into `web/public/dbt/` |
| `make doc-stats` | Refresh the docs' figures and lineage diagram from the built marts |

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how the pipeline and infrastructure fit together, plus the data conventions that are easy to get wrong.
- [Data model docs](https://featheranalytics.dev/cinemetrics/dbt/) — generated dbt catalog, column descriptions, and lineage graph. The dashboard footer links here too.

## Data sources

Letterboxd for the watch log ([`ingest/letterboxd.py`](ingest/letterboxd.py)), TMDB for genres/keywords/runtime/budget/revenue/similar films, OMDb for critic scores, box office, and cast. API clients live in [`ingest/http.py`](ingest/http.py). Primary key: `tmdb_id`.

## License

The code is MIT-licensed. The seed CSVs under `transform/seeds/` are personal data shared for reproducibility, not relicensed.
