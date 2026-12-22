import { hasKnownRewatchState } from "./statsChart";
import type { EnrichedWatch, Film } from "./types";

export function computeScreenTime(watches: EnrichedWatch[]): number {
  let total = 0;
  for (const w of watches) total += w.film?.runtime ?? 0;
  return total;
}

export type AvgRatingResult = {
  mean: number | null;
  ci: number | null;
  /** Standard deviation: the spread of ratings, not the precision of the mean. */
  sd: number | null;
  n: number;
};

export function computeAvgRating(watches: EnrichedWatch[]): AvgRatingResult {
  const rated = watches.filter((w) => w.rating != null).map((w) => w.rating!);
  const n = rated.length;
  if (n === 0) return { mean: null, ci: null, sd: null, n: 0 };
  const mean = rated.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { mean, ci: null, sd: null, n };
  const variance = rated.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (n - 1);
  const sd = Math.sqrt(variance);
  const ci = Math.round(1.96 * Math.sqrt(variance / n));
  return { mean, ci, sd, n };
}

/**
 * Share of watches that were rewatches, 0..1. Null when nothing recorded the field.
 *
 * Divides by the rows the data can answer for, per `hasKnownRewatchState`, not by
 * every row. The predicate is imported rather than restated: this file held its
 * own copy once, the two drifted apart, and the page rendered both answers at the
 * same time.
 *
 * Sweeping all 129 sheet-era rows into the denominator understates the rate by
 * 5.0 points (27.3% against 32.3%), the same way collapsing three-state `liked`
 * understated the affection rate by 7.5.
 */
export function computeRewatchShare(watches: EnrichedWatch[]): number | null {
  const known = watches.filter(hasKnownRewatchState);
  if (known.length === 0) return null;
  return known.filter((w) => w.rewatch).length / known.length;
}

/**
 * Mean runtime of the films watched, in minutes.
 *
 * Averaged over WATCHES rather than distinct films, so a film seen three times
 * counts three times: this describes a typical sitting, matching how the
 * neighboring screen-time total is built.
 */
export function computeAvgRuntime(watches: EnrichedWatch[]): number | null {
  const runtimes: number[] = [];
  for (const w of watches) {
    const r = w.film?.runtime;
    if (r != null && r > 0) runtimes.push(r);
  }
  if (runtimes.length === 0) return null;
  return runtimes.reduce((a, b) => a + b, 0) / runtimes.length;
}

export function computeMedianRating(watches: EnrichedWatch[]): number | null {
  const rated = watches
    .filter((w) => w.rating != null)
    .map((w) => w.rating as number)
    .sort((a, b) => a - b);
  if (rated.length === 0) return null;
  const mid = Math.floor(rated.length / 2);
  return rated.length % 2 ? rated[mid] : (rated[mid - 1] + rated[mid]) / 2;
}

export function formatScreenTime(minutes: number): { value: string; unit: string } {
  if (minutes >= 1440) {
    const days = Math.round(minutes / 1440);
    return { value: days.toString(), unit: days === 1 ? "day" : "days" };
  }
  const hours = Math.round(minutes / 60);
  return { value: hours.toString(), unit: hours === 1 ? "hour" : "hours" };
}

export type FilmResidual = {
  tmdb_id: number;
  me: number;
  predicted: number;
  residual: number;
  metascore: number;
  rt_rating: number;
  imdb_rating: number;
};

export type RegressionResult = {
  films: FilmResidual[];
  r2: number;
  coefficients: { intercept: number; metascore: number; rt: number; imdb: number };
};

const EMPTY_REGRESSION: RegressionResult = {
  films: [],
  r2: 0,
  coefficients: { intercept: 0, metascore: 0, rt: 0, imdb: 0 },
};

function solveOLS(X: number[][], y: number[]): number[] {
  const p = X[0].length;
  const n = X.length;
  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < p; j++)
      for (let k = 0; k < p; k++)
        XtX[j][k] += X[i][j] * X[i][k];
  const Xty: number[] = Array(p).fill(0);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < p; j++)
      Xty[j] += X[i][j] * y[i];
  const aug: number[][] = XtX.map((row, i) => [...row, Xty[i]]);
  for (let col = 0; col < p; col++) {
    let maxRow = col;
    for (let row = col + 1; row < p; row++)
      if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) maxRow = row;
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];
    if (Math.abs(aug[col][col]) < 1e-12) return Array(p).fill(0);
    for (let row = col + 1; row < p; row++) {
      const factor = aug[row][col] / aug[col][col];
      for (let j = col; j <= p; j++) aug[row][j] -= factor * aug[col][j];
    }
  }
  const beta = Array(p).fill(0);
  for (let i = p - 1; i >= 0; i--) {
    beta[i] = aug[i][p];
    for (let j = i + 1; j < p; j++) beta[i] -= aug[i][j] * beta[j];
    beta[i] /= aug[i][i];
  }
  return beta;
}

// Each film has one external score, even if I logged several ratings.
export function ratingsByFilm(watches: EnrichedWatch[]) {
  const agg = new Map<number, { sum: number; n: number }>();
  for (const w of watches) {
    if (w.rating == null) continue;
    const a = agg.get(w.tmdb_id) ?? { sum: 0, n: 0 };
    a.sum += w.rating;
    a.n += 1;
    agg.set(w.tmdb_id, a);
  }

  return new Map([...agg].map(([id, { sum, n }]) => [id, sum / n]));
}

export function pairedRatings(watches: EnrichedWatch[]) {
  const scores = new Map(watches.map((w) => [w.tmdb_id, w.film?.metascore]));
  let me = 0;
  let meta = 0;
  let n = 0;
  for (const [id, rating] of ratingsByFilm(watches)) {
    const score = scores.get(id);
    if (score == null) continue;
    me += rating;
    meta += score;
    n++;
  }
  return n ? { me: me / n, meta: meta / n, n } : null;
}

export function computeResiduals(
  watches: EnrichedWatch[],
  byId: Map<number, Film>,
): RegressionResult {
  const rows: { tmdb_id: number; me: number; meta: number; rt: number; imdb: number }[] = [];
  for (const [id, me] of ratingsByFilm(watches)) {
    const film = byId.get(id);
    if (!film || film.metascore == null || film.rt_rating == null || film.imdb_rating == null)
      continue;
    rows.push({
      tmdb_id: id,
      me,
      meta: film.metascore,
      rt: film.rt_rating,
      imdb: film.imdb_rating,
    });
  }

  if (rows.length < 5) return EMPTY_REGRESSION;

  const X = rows.map((r) => [1, r.meta, r.rt, r.imdb]);
  const y = rows.map((r) => r.me);
  const beta = solveOLS(X, y);

  const yMean = y.reduce((a, b) => a + b, 0) / y.length;
  let ssTot = 0;
  let ssRes = 0;

  const films: FilmResidual[] = rows.map((r, i) => {
    const predicted = beta[0] + beta[1] * r.meta + beta[2] * r.rt + beta[3] * r.imdb;
    const residual = r.me - predicted;
    ssTot += (y[i] - yMean) ** 2;
    ssRes += residual ** 2;
    return {
      tmdb_id: r.tmdb_id,
      me: r.me,
      predicted,
      residual,
      metascore: r.meta,
      rt_rating: r.rt,
      imdb_rating: r.imdb,
    };
  });

  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;

  return {
    films,
    r2,
    coefficients: { intercept: beta[0], metascore: beta[1], rt: beta[2], imdb: beta[3] },
  };
}
