import numpy as np
import pandas as pd

from recommend.rank import build_features, interest, quality

WATCHED = np.arange(100)
POOL = np.arange(100, 500)


def films() -> pd.DataFrame:
    """A hundred watched films, all about witches, and a pool that is half about villains."""
    imdb = np.tile([5.0, 6.0, 7.0, 8.0], 125)
    return pd.DataFrame({
        "keywords": ["witch"] * 300 + ["villain"] * 200,
        "language": "en",
        "release_year": 2020,
        "director": "",
        "actors": "",
        "metascore": imdb * 10,
        "rt_rating": imdb * 10,
        "imdb_rating": imdb,
        "imdb_votes": 50_000,
    })


def test_interest_prefers_films_like_the_ones_watched():
    scores = interest(build_features(films(), POOL), WATCHED)
    assert scores[100:300].min() > scores[300:].max()


def test_a_perfect_score_from_a_few_voters_loses_to_a_good_one_from_many():
    pool = films()
    pool.loc[100, ["metascore", "rt_rating", "imdb_rating", "imdb_votes"]] = [None, None, 10, 5]
    pool.loc[101, ["metascore", "rt_rating", "imdb_rating"]] = [80, 80, 8]
    ratings = pool["imdb_rating"].to_numpy()[WATCHED] * 10
    predicted = quality(build_features(pool, POOL), WATCHED, ratings)
    assert predicted[101] > predicted[100]
