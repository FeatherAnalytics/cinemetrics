"""Train film embeddings and export for the recommendation engine.

Loads rated films from marts.dim_film, candidates from marts.dim_candidate.
The mart applies canonical_genres(), so the encoder sees the same genre
vocabulary as the rated films.

Skips training if source data hasn't changed (hash check).
"""
import hashlib
import json
import sys
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from recommend.encode import FeatureEncoder
from recommend.load import load_all_films
from recommend.model import (
    build_embeddings_export,
    build_filter_index,
    build_v3_binary,
    build_v3_metadata,
)
from recommend.rank import build_features, interest, match, quality

ROOT = Path(__file__).resolve().parents[1]
SEEDS_DIR = ROOT / "transform" / "seeds"
DB = ROOT / "data" / "movies.duckdb"
OUT_DIR = ROOT / "data" / "ml"
LAST_TRAIN = OUT_DIR / ".last_train"
# The seeds alone miss a change to the pool, the ranking or the exported fields. Bump for any.
EXPORT_FORMAT = "5-filter-index"
VERSION_FILE = ROOT / "web" / "public" / "data" / "embeddings-version.json"


def _file_hash(path: Path) -> str:
    if not path.exists():
        return ""
    return hashlib.md5(path.read_bytes()).hexdigest()


def _data_hash() -> str:
    film_hash = _file_hash(SEEDS_DIR / "film_log.csv")
    cand_hash = _file_hash(SEEDS_DIR / "candidate_enrichment.csv")
    enrich_hash = _file_hash(SEEDS_DIR / "film_enrichment.csv")
    inputs = f"{EXPORT_FORMAT}:{film_hash}:{cand_hash}:{enrich_hash}"
    return hashlib.md5(inputs.encode()).hexdigest()


def _should_train(force: bool = False) -> bool:
    if force:
        return True
    current = _data_hash()
    return not (LAST_TRAIN.exists() and LAST_TRAIN.read_text().strip() == current)


def _add_scores(films: pd.DataFrame, pool: np.ndarray, ratings: dict[int, float]) -> None:
    features = build_features(films, pool)
    rows = pd.Series(films.index, index=films["tmdb_id"])
    watched = rows.loc[list(ratings)].to_numpy()
    predicted = quality(features, watched, np.array(list(ratings.values())))
    films["quality"] = predicted.round(2)
    films["match"] = match(predicted, interest(features, watched)).round(2)


def _write_version(data_hash: str) -> None:
    VERSION_FILE.write_text(
        json.dumps({"version": data_hash}, sort_keys=True) + "\n", encoding="utf-8"
    )


def main(force: bool = False) -> None:
    if not _should_train(force):
        print("source data unchanged — skipping training")
        if not VERSION_FILE.exists():
            _write_version(_data_hash())
        return

    print("loading films from DuckDB...")
    con = duckdb.connect(str(DB), read_only=True)
    films, pool, ratings = load_all_films(con)
    con.close()
    _add_scores(films, pool, ratings)

    all_films = films.to_dict("records")
    print(f"encoding {len(films)} films, {len(pool)} of them candidates")

    encoder = FeatureEncoder()
    matrix = encoder.fit_transform(all_films)
    ids = [f["tmdb_id"] for f in all_films]

    print("building export...")
    export = build_embeddings_export(matrix, ids, all_films)

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # v2: kept for one release so stale browser caches still resolve.
    emb_v2 = OUT_DIR / "embeddings-v2.json"
    emb_v2.write_text(json.dumps(export), encoding="utf-8")

    # v3: binary-packed vectors, separate metadata and feature names.
    v3_bin = OUT_DIR / "embeddings-v3.bin"
    v3_bin.write_bytes(build_v3_binary(matrix, ids))

    ndims = matrix.shape[1]  # type: ignore[index]
    v3_features = OUT_DIR / "features-v3.json"
    v3_features.write_text(
        json.dumps({"dims": int(ndims), "names": encoder.feature_names()}, sort_keys=True),
        encoding="utf-8",
    )

    v3_meta = OUT_DIR / "metadata-v3.json"
    v3_meta.write_text(json.dumps(build_v3_metadata(all_films)), encoding="utf-8")

    filter_index = build_filter_index(all_films, len(films) - len(pool))
    (OUT_DIR / "filters-v1.json").write_text(
        json.dumps(filter_index, separators=(",", ":")), encoding="utf-8"
    )

    data_hash = _data_hash()
    LAST_TRAIN.write_text(data_hash, encoding="utf-8")
    _write_version(data_hash)

    v2_kb = emb_v2.stat().st_size / 1024
    v3_kb = v3_bin.stat().st_size / 1024
    meta_kb = v3_meta.stat().st_size / 1024
    print(f"wrote v2 ({v2_kb:.0f} KB), v3 bin ({v3_kb:.0f} KB) + meta ({meta_kb:.0f} KB)")
    print(f"embeddings: {matrix.shape[1]} dimensions, {len(ids)} films")  # type: ignore


if __name__ == "__main__":
    force = "--force" in sys.argv
    main(force=force)
