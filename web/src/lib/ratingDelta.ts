// How far my rating for a group of films sits from my overall average.
//
// The watchlist charts need this because their own films have no rating: nobody
// has watched them. So the deviation beside a watchlist row is not about the
// films waiting — it is about the films ALREADY SEEN that share that country,
// language or keyword, and it answers "how have I felt about this sort of thing
// so far" rather than "how will I feel about these".
//
// Means, against the mean of the same watch set. A mean moves with every film
// in the group rather than only with the middle one, so a country I rate evenly
// well separates from one with a couple of standouts — and because ratings sit
// on a half-star lattice, medians quantised the whole track to 0, ±5 and ±10.

import { ratingsByFilm } from "./stats";
import { mean } from "./statsChart";
import type { EnrichedWatch } from "./types";

/** Minimum films behind a group before its deviation is shown at all. */
export const DELTA_MIN_N = 5;

export type RatingDelta = {
  delta: number; // group mean minus overall mean, in rating points (0-100)
  n: number; // films (not watches) behind the group mean
};

/**
 * Rating deviation per group key, against the mean of the same watch set.
 *
 * The baseline moves with whatever is passed in, so under a filter the
 * deviations are measured against the films on screen rather than against a
 * library-wide number the reader can no longer see.
 *
 * Groups below `minN` are OMITTED rather than returned with a small `n`. A
 * deviation resting on two films is noise drawn at the same visual weight as
 * one resting on sixty, and the chart has no way to say so in a bar.
 */
export function ratingDeltaByKey(
  watches: EnrichedWatch[],
  keysOf: (w: EnrichedWatch) => string[],
  minN = DELTA_MIN_N,
): Map<string, RatingDelta> {
  const perFilm = ratingsByFilm(watches);
  const out = new Map<string, RatingDelta>();
  if (!perFilm.size) return out;
  const base = mean([...perFilm.values()]);

  // Collect one rating per film per key: a film contributing to several keys
  // (a co-production, a film with many keywords) votes once in each.
  const groups = new Map<string, Map<number, number>>();
  for (const w of watches) {
    const r = perFilm.get(w.tmdb_id);
    if (r == null) continue;
    for (const key of new Set(keysOf(w))) {
      if (!key) continue;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = new Map()));
      g.set(w.tmdb_id, r);
    }
  }

  for (const [key, films] of groups) {
    if (films.size < minN) continue;
    const m = mean([...films.values()]);
    out.set(key, { delta: m - base, n: films.size });
  }
  return out;
}

export function deltaLabel(delta: number): string {
  const r = Math.round(delta);
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)} pts`;
}
