"""Evaluate the recommendation engine two ways, neither of which it trains on.

  ratings    Walk the watch log in blocks. Fit on everything before a block, then
             check each pair of films I rated differently inside it: did the ranker
             put the one I rated higher first? A coin flip gets half of them.
  watchlist  Rank the whole pool and count how many films from my Letterboxd
             watchlist land near the top. The watchlist is never a model input.
"""

import json
from datetime import UTC, datetime
from itertools import pairwise
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from recommend.load import load_all_films
from recommend.rank import build_features, interest, match, quality

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "public" / "data" / "recs-eval.json"

BLOCK_STARTS = (0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0)
TOP_N = 500

# The weight IMDb gives the average in its own Top 250 formula.
IMDB_HALF_WEIGHT_VOTES = 25_000


def pair_accuracy(scores: np.ndarray, ratings: np.ndarray) -> float:
    """Share of differently rated pairs the scores order correctly. Ties count half."""
    i, j = np.triu_indices(len(ratings), k=1)
    rated = np.sign(ratings[i] - ratings[j])
    scored = np.sign(scores[i] - scores[j])
    differs = rated != 0
    return float(np.mean((rated[differs] * scored[differs] + 1) / 2))


def weighted_imdb(films: pd.DataFrame, pool: np.ndarray) -> np.ndarray:
    """IMDb ratings pulled toward the pool mean when few people voted: the ranking to beat."""
    rating = films["imdb_rating"].astype(float)
    votes = films["imdb_votes"].astype(float).fillna(0)
    mean = rating.iloc[pool].mean()
    trust = votes / (votes + IMDB_HALF_WEIGHT_VOTES)
    return (mean + trust * (rating.fillna(mean) - mean)).to_numpy()


def main() -> None:
    con = duckdb.connect(str(ROOT / "data" / "movies.duckdb"), read_only=True)
    films, pool, ratings_by_id = load_all_films(con)
    first_ratings = con.execute("""
        select tmdb_id, arg_min(rating_100, watched_date) as rating
        from marts.fct_watches
        where rating_100 is not null
        group by tmdb_id
        order by min(watched_date), tmdb_id
    """).fetchdf()
    watchlist = con.execute("select tmdb_id from marts.dim_watchlist").fetchdf()["tmdb_id"]
    con.close()

    features = build_features(films, pool)
    position = pd.Series(films.index, index=films["tmdb_id"])
    imdb = weighted_imdb(films, pool)

    def rankers(watched: np.ndarray, ratings: np.ndarray) -> dict[str, np.ndarray]:
        predicted = quality(features, watched, ratings)
        return {
            "balanced": match(predicted, interest(features, watched)),
            "safe": predicted,
            "imdb": imdb,
        }

    watched = position.loc[first_ratings["tmdb_id"]].to_numpy()
    ratings = first_ratings["rating"].to_numpy(dtype=float)
    starts = [int(len(watched) * share) for share in BLOCK_STARTS]
    accuracy: dict[str, list[float]] = {}
    sizes = np.diff(starts)
    for start, end in pairwise(starts):
        for name, scores in rankers(watched[:start], ratings[:start]).items():
            accuracy.setdefault(name, []).append(
                pair_accuracy(scores[watched[start:end]], ratings[start:end])
            )

    def found(scores: np.ndarray) -> int:
        top = pool[np.argsort(-scores[pool], kind="stable")[:TOP_N]]
        return int(np.isin(top, listed).sum())

    listed = np.intersect1d(position.reindex(watchlist).dropna().astype(int), pool)
    all_watched = position.loc[list(ratings_by_id)].to_numpy()
    full = rankers(all_watched, np.array(list(ratings_by_id.values())))
    result = {
        "films": int(sizes.sum()),
        "pair_accuracy": {
            name: round(float(np.average(shares, weights=sizes)), 3)
            for name, shares in accuracy.items()
        },
        "watchlist": {
            "films": len(listed),
            "pool": len(pool),
            "top": TOP_N,
            "found": {name: found(scores) for name, scores in full.items()},
        },
        "date": datetime.now(UTC).strftime("%Y-%m-%d"),
    }
    OUT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
