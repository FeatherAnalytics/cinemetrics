"""Score every film by predicted rating and by how much it resembles what I choose to watch.

Two models, both fit on the watch log only:
  quality   predicts my rating from critic and audience scores
  interest  separates the films I chose to watch from the rest of the pool
"""

from collections import Counter
from dataclasses import dataclass

import numpy as np
import pandas as pd
import scipy.sparse as sp
from sklearn.feature_extraction.text import CountVectorizer
from sklearn.linear_model import LogisticRegression, RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

SCORE_SCALES = {"metascore": 100, "rt_rating": 100, "imdb_rating": 10}

# RT and Metacritic publish no review counts here, so IMDb votes stand in for all three.
HALF_WEIGHT_VOTES = 500

# Rating points for one standard deviation of interest.
INTEREST_POINTS = 2.0

FAME_BIN_EDGES = [0, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]


@dataclass
class Features:
    pool: np.ndarray
    scores: np.ndarray
    traits: sp.csr_matrix
    people: list[list[list[str]]]
    fame: np.ndarray


def _split(value: object) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()] if isinstance(value, str) else []


def _multi_hot(films: pd.DataFrame, column: str, min_df: int) -> sp.csr_matrix:
    comma_separated = r"[^,\s][^,]*"
    vectorizer = CountVectorizer(token_pattern=comma_separated, binary=True, min_df=min_df)
    return sp.csr_matrix(vectorizer.fit_transform(films[column].fillna("")))


def build_features(films: pd.DataFrame, pool: np.ndarray) -> Features:
    """``pool`` holds the row positions of the unwatched candidates."""
    votes = films["imdb_votes"].astype(float).fillna(0).to_numpy()
    raw = films[list(SCORE_SCALES)].astype(float).to_numpy() / list(SCORE_SCALES.values())
    pool_means = np.nanmean(raw[pool], axis=0)
    trust = (votes / (votes + HALF_WEIGHT_VOTES))[:, None]
    scores = pool_means + np.nan_to_num(trust * (raw - pool_means))

    decades = films["release_year"].astype(float).fillna(0) // 10
    traits = sp.csr_matrix(sp.hstack([
        _multi_hot(films, "keywords", min_df=60),
        _multi_hot(films, "language", min_df=50),
        sp.csr_matrix(pd.get_dummies(decades.clip(lower=192)).to_numpy(dtype=float)),
    ]))
    return Features(
        pool=pool,
        scores=np.column_stack([scores, scores.mean(axis=1)]),
        traits=traits,
        people=[[_split(v) for v in films[column]] for column in ("director", "actors")],
        fame=np.digitize(np.log10(votes + 1), FAME_BIN_EDGES),
    )


def _familiarity(people: list[list[str]], watched: np.ndarray) -> np.ndarray:
    """Most films watched by any one of a film's people, not counting the film itself."""
    seen = Counter(name for i in watched for name in people[i])
    counts = np.array([max((seen[name] for name in names), default=0) for names in people])
    counts[watched] -= 1
    return np.log1p(np.maximum(counts, 0))


def quality(features: Features, watched: np.ndarray, ratings: np.ndarray) -> np.ndarray:
    """Predicted rating, 0-100."""
    model = make_pipeline(StandardScaler(), RidgeCV(np.logspace(-1, 3, 9)))
    return model.fit(features.scores[watched], ratings).predict(features.scores)


def interest(features: Features, watched: np.ndarray) -> np.ndarray:
    """Resemblance to the films I chose, in standard deviations across the pool."""
    pool = features.pool
    familiarity = np.column_stack([_familiarity(p, watched) for p in features.people])
    traits = sp.csr_matrix(sp.hstack([features.traits, sp.csr_matrix(familiarity)]))

    # Give the pool the watched films' mix of vote counts, so this learns taste and not fame.
    bins = len(FAME_BIN_EDGES) + 1
    watched_fame = np.bincount(features.fame[watched], minlength=bins)
    pool_fame = np.bincount(features.fame[pool], minlength=bins)
    pool_weights = (watched_fame / np.maximum(pool_fame, 1))[features.fame[pool]]

    model = LogisticRegression(C=0.1, max_iter=400).fit(
        traits[np.concatenate([watched, pool])],
        np.repeat([1, 0], [len(watched), len(pool)]),
        sample_weight=np.concatenate([np.ones(len(watched)), pool_weights]),
    )
    raw = model.decision_function(traits)
    return (raw - raw[pool].mean()) / raw[pool].std()


def match(quality_scores: np.ndarray, interest_scores: np.ndarray) -> np.ndarray:
    return quality_scores + INTEREST_POINTS * interest_scores
