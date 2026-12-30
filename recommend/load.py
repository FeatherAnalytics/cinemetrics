"""Load the films the recommender works on from the built marts."""

import duckdb
import numpy as np
import pandas as pd


def _load_films(con: duckdb.DuckDBPyConnection) -> tuple[list[dict], dict[int, float]]:
    rows = con.execute("""
        select
            f.tmdb_id, f.imdb_id, f.title, f.release_year,
            f.genres, f.keywords, f.runtime_min as runtime,
            f.director, f.actors, f.metascore, f.rt_rating, f.imdb_rating, f.imdb_votes,
            f.production_countries, f.rated, f.original_language as language,
            f.poster_path, f.collection
        from marts.dim_film f
    """).fetchdf().to_dict("records")

    ratings_rows = con.execute("""
        select tmdb_id, avg(rating_100) as rating
        from marts.fct_watches
        where rating_100 is not null
        group by tmdb_id
    """).fetchdf().to_dict("records")
    ratings = {int(r["tmdb_id"]): float(r["rating"]) for r in ratings_rows}

    return rows, ratings


def _load_candidates(con: duckdb.DuckDBPyConnection, rated_ids: set[int]) -> list[dict]:
    rows = con.execute("""
        select
            c.tmdb_id, c.imdb_id, c.title, c.release_year,
            c.genres, c.keywords, c.runtime_min as runtime,
            c.director, c.actors, c.metascore, c.rt_rating, c.imdb_rating, c.imdb_votes,
            c.production_countries, c.rated, c.original_language as language,
            c.poster_path, c.collection
        from marts.dim_candidate c
    """).fetchdf().to_dict("records")
    return [r for r in rows if int(r["tmdb_id"]) not in rated_ids]


def load_all_films(
    con: duckdb.DuckDBPyConnection,
) -> tuple[pd.DataFrame, np.ndarray, dict[int, float]]:
    """Watched films then candidates, the candidates' row positions, and my ratings."""
    watched, ratings = _load_films(con)
    candidates = _load_candidates(con, set(ratings))
    films = pd.DataFrame(watched + candidates)
    return films, np.arange(len(watched), len(films)), ratings
