import numpy as np
import pytest

from scripts.eval_recs import pair_accuracy


def test_pair_accuracy_skips_equal_ratings_and_halves_tied_scores():
    ratings = np.array([90.0, 70.0, 70.0])
    assert pair_accuracy(np.array([3.0, 1.0, 2.0]), ratings) == 1.0
    assert pair_accuracy(np.array([1.0, 1.0, 2.0]), ratings) == pytest.approx(0.25)
