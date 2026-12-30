from recommend.encode import FeatureEncoder
from recommend.model import build_embeddings_export, build_filter_index

FILMS = [
    {"tmdb_id": 1, "genres": "Drama, Sci-Fi", "keywords": "dystopia, future, android",
     "director": "Ridley Scott", "actors": "Harrison Ford", "production_countries": "US",
     "metascore": 84, "rt_rating": 89, "imdb_rating": 8.1},
    {"tmdb_id": 2, "genres": "Drama, Sci-Fi", "keywords": "dystopia, totalitarianism",
     "director": "Terry Gilliam", "actors": "Jonathan Pryce", "production_countries": "GB",
     "metascore": 88, "rt_rating": 98, "imdb_rating": 7.9},
    {"tmdb_id": 3, "genres": "Comedy", "keywords": "wedding, romance",
     "director": "Rob Reiner", "actors": "Billy Crystal", "production_countries": "US",
     "metascore": 76, "rt_rating": 96, "imdb_rating": 7.7},
]


class TestBuildExport:
    def test_export_structure(self):
        enc = FeatureEncoder()
        matrix = enc.fit_transform(FILMS)
        ids = [f["tmdb_id"] for f in FILMS]
        export = build_embeddings_export(matrix, ids, FILMS)
        assert "vectors" in export
        assert "metadata" in export
        assert export["dims"] == int(matrix.shape[1])
        assert len(export["vectors"]) == 3
        assert all(tmdb_id in export["vectors"] for tmdb_id in [1, 2, 3])
        # Sparse [indices, values] pairs with matching lengths and no zeros.
        for indices, values in export["vectors"].values():
            assert len(indices) == len(values)
            assert all(0 <= j < matrix.shape[1] for j in indices)
            assert all(v != 0 for v in values)

    def test_sparse_roundtrip_matches_dense(self):
        enc = FeatureEncoder()
        matrix = enc.fit_transform(FILMS)
        dense_matrix = matrix.toarray()
        ids = [f["tmdb_id"] for f in FILMS]
        export = build_embeddings_export(matrix, ids, FILMS)
        for i, tid in enumerate(ids):
            indices, values = export["vectors"][tid]
            dense = [0.0] * export["dims"]
            for j, v in zip(indices, values, strict=True):
                dense[j] = v
            for j, expected in enumerate(dense_matrix[i]):
                assert abs(dense[j] - float(expected)) < 5e-4


def test_filter_index_lists_candidates_only_under_names_from_watched_films():
    watched = {"tmdb_id": 1, "actors": "Toni Collette", "keywords": "witch", "collection": "A, B"}
    candidates = [
        {"tmdb_id": 2, "actors": "Toni Collette, Someone Else", "keywords": "witch, cat",
         "collection": "A, B"},
        {"tmdb_id": 3, "actors": None, "keywords": float("nan"), "collection": None},
    ]
    assert build_filter_index([watched, *candidates], n_watched=1) == {
        "actors": {"Toni Collette": [2]},
        "keywords": {"witch": [2]},
        "franchises": {"A, B": [2]},
    }
