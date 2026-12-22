import { STORIES } from "./stories";
import type { Filters } from "./store";
import type { GenreKey } from "./palette";
import { GENRE_KEYS } from "./palette";

/**
 * Filters ⇄ query-string codec so filtered views and stories are shareable
 * links. Only non-default values are encoded; the brush selection is
 * deliberately left out (hundreds of watch keys don't belong in a URL).
 */

export type UrlState = {
  story: string | null;
  filters: Partial<Filters>;
};

type FilmBounds = {
  votesBounds: [number, number];
  releaseYearBounds: [number, number];
  runtimeBounds: [number, number];
};

type Bounds = FilmBounds & {
  yearBounds: [number, number];
  watchlistOptions: FilmBounds;
};

const STRING_FILTERS = [
  "title", "director", "actor", "country", "language", "rated", "franchise", "genreTag", "keyword",
] as const;

// Narrative stories reconstruct their own filters and brush from the path.
function ownsFilters(id: string | null) {
  return id && STORIES.find((s) => s.id === id)?.dismissOnFilter !== false;
}

// My-rating scale is fixed, not data-derived.
const RATING_BOUNDS: [number, number] = [0, 100];

function encodeRange(range: [number, number] | null, bounds: [number, number]): string | null {
  if (!range) return null;
  if (range[0] === bounds[0] && range[1] === bounds[1]) return null;
  return `${range[0]}-${range[1]}`;
}

function parseRange(raw: string | null, bounds: [number, number]): [number, number] | null {
  if (!raw) return null;
  const m = /^(\d{1,10})-(\d{1,10})$/.exec(raw);
  if (!m) return null;
  const lo = Math.max(bounds[0], Number(m[1]));
  const hi = Math.min(bounds[1], Number(m[2]));
  if (lo > hi) return null;
  return [lo, hi];
}

/** Encode active story + filters as a query string ("" when all defaults). */
export function encodeUrlState(
  filters: Filters,
  activeStory: string | null,
  bounds: Bounds,
): string {
  const p = new URLSearchParams();
  if (ownsFilters(activeStory)) return "";
  const scope = activeStory === "watchlist" ? bounds.watchlistOptions : bounds;
  for (const key of STRING_FILTERS) {
    const value = filters[key];
    if (value) p.set(key, value);
  }
  const votes = encodeRange(filters.votesRange, scope.votesBounds);
  if (votes) p.set("votes", votes);
  if (filters.genres.size > 0) p.set("genres", [...filters.genres].sort().join(","));
  const watched = encodeRange(filters.yearRange, bounds.yearBounds);
  if (watched) p.set("watched", watched);
  const released = encodeRange(filters.releaseYearRange, scope.releaseYearBounds);
  if (released) p.set("released", released);
  if (filters.rewatch !== "all") p.set("rewatch", filters.rewatch);
  const runtime = encodeRange(filters.runtimeRange, scope.runtimeBounds);
  if (runtime) p.set("runtime", runtime);
  const rating = encodeRange(filters.ratingRange, RATING_BOUNDS);
  if (rating) p.set("rating", rating);
  return p.toString();
}

/** Story paths take precedence over legacy ?story= links. */
export function parseUrlState(params: URLSearchParams, bounds: Bounds, pathStory?: string): UrlState {
  const id = pathStory ?? params.get("story");
  const story = STORIES.find((s) => s.id === id)?.id ?? null;
  const filters: Partial<Filters> = {};
  if (ownsFilters(story)) return { story, filters };
  const scope = story === "watchlist" ? bounds.watchlistOptions : bounds;
  for (const key of STRING_FILTERS) {
    const value = params.get(key);
    if (value) filters[key] = value;
  }
  const votes = parseRange(params.get("votes"), scope.votesBounds);
  if (votes) filters.votesRange = votes;
  const genresRaw = params.get("genres");
  if (genresRaw) {
    const valid = genresRaw
      .split(",")
      .filter((g): g is GenreKey => (GENRE_KEYS as string[]).includes(g));
    if (valid.length > 0) filters.genres = new Set(valid);
  }
  const watched = parseRange(params.get("watched"), bounds.yearBounds);
  if (watched) filters.yearRange = watched;
  const released = parseRange(params.get("released"), scope.releaseYearBounds);
  if (released) filters.releaseYearRange = released;
  const rewatch = params.get("rewatch");
  if (rewatch === "first" || rewatch === "rewatch") filters.rewatch = rewatch;
  const runtime = parseRange(params.get("runtime"), scope.runtimeBounds);
  if (runtime) filters.runtimeRange = runtime;
  const rating = parseRange(params.get("rating"), RATING_BOUNDS);
  if (rating) filters.ratingRange = rating;
  return { story, filters };
}
