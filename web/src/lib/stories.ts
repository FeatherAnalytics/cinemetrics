import type { ReactNode } from "react";
import type { Filters } from "./store";
import type { Film, EnrichedWatch, WatchlistFilm } from "./types";
import { genreBars, PRE_MILLENNIUM, watchlistSummary } from "./watchlistChart";
import { primaryGenre } from "./palette";
import { watchKey } from "./brush";
import { travelLeg, type TravelLeg } from "./travel";
import { pairedRatings } from "./stats";
import { hasKnownRewatchState, mean } from "./statsChart";
import {
  CROSSOVER_STARS,
  crossoverWatches,
  likedRate,
  type Rate,
} from "./likedChart";

export type ChartId =
  // Shown at the top of every set: the whole run in order, then the shape of the
  // scale everything else uses.
  | "posterbarcode"
  | "ratings"
  | "spiral"
  | "contrarian"
  | "countries"
  | "stripes"
  | "rolling"
  | "rewatch"
  | "keywords"
  | "franchise"
  // The stats set. These render only while the stats story is active, and when
  // they do, the eight above do not: see the `mode` field in ExplorerApp.
  | "velocity"
  | "cumulative"
  | "ytd"
  | "rewatched"
  | "monthly"
  | "weekday"
  | "genrebox"
  | "flagpole"
  | "pairing"
  // The heart set. Same arrangement as the stats set: these render only while the
  // heart story is active, and the narrative eight do not.
  | "favposters"
  | "likedcurve"
  | "heartpredictors"
  | "favtie"
  | "favdirectors"
  // The watchlist set. These plot films that have never been watched, so unlike
  // the sets above they share no data with the others at all — not a different
  // question about the same watches, a different list entirely.
  | "wlgenres"
  | "wlkeywords"
  | "wlorigin"
  | "wlbarcode"
  | "wlscores";

/**
 * Which group of charts a story puts on the page.
 *
 * "landing" is the page with no story running: the statistical charts, plus the
 * three narrative charts that carry a finding of their own. It is a READ rather
 * than an invitation, which is why it is a chart set and not a story with a chip.
 *
 * "narrative" is what every filter-driven story shows, and "heart" what the
 * favorites story shows. Both REPLACE the landing set, because their charts answer
 * a different question with a different vocabulary and two sets side by side read
 * as sixteen charts rather than one view.
 *
 * "watchlist" replaces the landing set for a harder reason than the other two:
 * its charts plot films with no viewing history at all, so every landing,
 * narrative and heart chart — all of which walk the watch log — would be empty
 * beside them rather than merely off-topic.
 *
 * Declared on the story rather than hardcoded at the render site, so adding a set
 * is a story field instead of another branch in ExplorerApp.
 */
export type ChartSet = "landing" | "narrative" | "heart" | "watchlist";

export type StoryFocus = {
  primary: ChartId;
  emphasize: ChartId[];
  dim: ChartId[];
};

export type StoryResult = {
  headline: string; // the finding, shown as the annotation on the primary chart
  /**
   * The headline cut down to chip size, for the second line of the invitation.
   *
   * MEASURED here beside the headline, from the same locals, rather than written
   * out as a second string somewhere else. Every figure in these headlines moves
   * with the data — the double-feature count grows, the leading franchise
   * changes, the watchlist is re-exported nightly — so a hand-copied teaser is a
   * copy of a number that moves, and the next update would only have to change
   * one of the two for the chip to contradict the chart it points at.
   *
   * Left off where the headline carries no figure to cut down to. `storyTeaser`
   * then falls back to the headline itself, which is already the finding at chip
   * size, rather than making every degraded path carry a duplicate of it.
   */
  teaser?: string;
  chip?: string; // short label for the invitation chip (falls back to the story label)
  subtext?: string;
  filters?: Partial<Filters>;
  selection?: Set<string>;
  extras?: ReactNode;
  rollingDimension?: string;
  monthFocus?: number; // 0–11: the swim lane spotlights this month, dims the rest
  yearMeans?: boolean; // swim lane marks each year-row's average rating
  // Per-chart prose tying the story to what each relevant chart shows. Rendered
  // in the right-hand story panel (desktop) and inline under each chart (mobile).
  notes?: Partial<Record<ChartId, string>>;
};

export type StoryConfig = {
  id: string;
  label: string;
  focus: StoryFocus;
  /**
   * Charts this story does not show at all.
   *
   * A story that only makes sense for a handful of charts should REMOVE the rest
   * rather than dim them. Dimming says "this is here but not for you", which is a
   * worse answer than not being there: it keeps the scroll length of a page the
   * reader has no reason to read, and a dimmed chart still invites a click that
   * then fights the story's own filters.
   *
   * Prefer this over `focus.dim` for anything a story genuinely has nothing to say
   * about. `dim` is for de-emphasis WITHIN a set the reader should still see.
   */
  hide?: ChartId[];
  /**
   * Whether this is the page a reader lands on rather than a story they choose.
   *
   * The landing story gets no chip: it is not an invitation, it is the default
   * view. Its annotation still renders, which is the whole reason it stays a story
   * rather than becoming loose config, because the October finding is the best
   * single line on the page and it has to be computed from the filtered watches.
   */
  landing?: boolean;
  /**
   * The chart set this story shows. Defaults to "narrative".
   *
   * A story that names a set other than "narrative" also wants
   * `dismissOnFilter: false`, `scrollToPrimary: false` and
   * `recomputeOnFilter: true`, for the reasons documented on each: the rail stays
   * live, the whole page is the story's first chart, and the headline has to
   * follow the rail.
   */
  chartSet?: ChartSet;
  /**
   * `watchlist` is a third, OPTIONAL argument rather than a different signature
   * for the one story that needs it. Optional on both sides: every other compute
   * declares two parameters and stays assignable, and every caller with no
   * watchlist to give — the tests, and anything reading a payload written before
   * dim_watchlist existed — can still call with two.
   */
  compute: (
    films: Film[],
    watches: EnrichedWatch[],
    watchlist?: WatchlistFilm[],
  ) => StoryResult;
  /**
   * Whether filtering by hand drops out of this story. Defaults to true.
   *
   * For every narrative story the filters ARE the story: it selects a set of
   * watches and the charts highlight them, so once the reader filters to
   * something else the chip would be claiming a finding the page no longer
   * shows. Dropping out is right there.
   *
   * The stats story is the exception. It sets no filters at all; what it
   * carries is a different CHART SET. Cross-filtering within it is the intended
   * interaction, and dismissing on filter would swap all eight charts out from
   * under the click that caused it.
   */
  dismissOnFilter?: boolean;
  /**
   * Whether activating this story scrolls its primary chart into view.
   * Defaults to true.
   *
   * That scroll exists because the other stories leave the page's eight charts
   * exactly where they were: the reader needs taking to the one the story is
   * about. The stats story replaces the whole set, so its first chart IS the
   * top of the page, and scrolling anywhere would skip past charts the reader
   * has never seen.
   */
  scrollToPrimary?: boolean;
  /**
   * Recompute the annotation against the FILTERED watches on every filter
   * change, rather than computing it once from the whole dataset.
   *
   * Off for the narrative stories: they set the filters themselves, so their
   * headline describes a set they chose and there is nothing to track. The
   * stats story sets no filters and leaves the rail live, so its headline has
   * to move with the rail or it starts describing a view that is no longer on
   * screen. Note this is the ANNOTATION only; the chip strip is always computed
   * from the full dataset, so the invitations stay stable.
   */
  recomputeOnFilter?: boolean;
};

export function octoberStory(watches: EnrichedWatch[]): StoryResult {
  const years = new Map<number, { year: number; total: number; horror: number }>();
  for (const w of watches) {
    if (w.d.getUTCMonth() !== 9) continue;
    const year = w.d.getUTCFullYear();
    const row = years.get(year) ?? { year, total: 0, horror: 0 };
    row.total++;
    if (primaryGenre(w.film) === "Horror") row.horror++;
    years.set(year, row);
  }

  // Split the history where horror crosses half of October's watches.
  const periods: { start: number; end: number; total: number; horror: number; strong: boolean }[] = [];
  for (const row of [...years.values()].sort((a, b) => a.year - b.year)) {
    const strong = row.horror * 2 >= row.total;
    const last = periods.at(-1);
    if (last && last.strong === strong && last.end + 1 === row.year) {
      last.end = row.year;
      last.horror += row.horror;
      last.total += row.total;
    } else {
      periods.push({ start: row.year, end: row.year, total: row.total, horror: row.horror, strong });
    }
  }
  const latest = periods.at(-1);
  const prior = periods.at(-2);
  const earlier = periods.at(-3);
  if (!latest) return { headline: "No October watches in view" };
  const describe = (p: typeof latest) => {
    const span = p.start === p.end ? p.start : `${p.start}–${p.end}`;
    return `${p.horror} of ${p.total} in ${span}`;
  };
  const count = `October horror · ${describe(latest)}`;
  if (latest.total < 5) return { headline: count };
  if (!prior || prior.total < 5 || prior.end + 1 !== latest.start) {
    if (!latest.strong || latest.start === latest.end) return { headline: count };
    return {
      headline: `Horror made up at least half of my October watches each year from ${latest.start} to ${latest.end}`,
      teaser: count,
      subtext: `Horror accounted for ${describe(latest)}.`,
    };
  }
  const returned = earlier?.strong && earlier.total >= 5 && earlier.end + 1 === prior.start;
  const change = !latest.strong ? "faded" : returned ? "returned" : "picked up";
  return {
    headline: `My October horror habit ${change} in ${latest.start}`,
    subtext: `Among October watches, horror went from ${describe(prior)} to ${describe(latest)}.`,
  };
}

function computeSpooktober(_films: Film[], watches: EnrichedWatch[]): StoryResult {
  // Filters to horror watched IN OCTOBER, not merely to horror. The story is the
  // intersection, and a genre filter alone left every chart describing my horror
  // habit year-round while the copy talked about a month. Done as a `selection` of
  // watch keys because the rail has no month control: it is the one filter that
  // reaches every chart without inventing a dimension nobody can then clear.
  const octoberHorrorWatches = watches.filter(
    (w) => w.d.getUTCMonth() === 9 && primaryGenre(w.film) === "Horror",
  );

  if (!octoberHorrorWatches.length) return { headline: "No horror watches in October" };
  return {
    ...octoberStory(watches),
    chip: "Spooktober",
    filters: { genres: new Set(["Horror"]) },
    selection: new Set(octoberHorrorWatches.map(watchKey)),
    rollingDimension: "genre",
    monthFocus: 9,
  };
}

/**
 * What makes a film a hidden gem. Exported so the barcode can color by the same
 * rule rather than inventing a second definition of the term the story defines.
 */
export const GEM_MIN_RATING = 80;
export const GEM_MAX_VOTES = 10_000;

function computeHiddenGems(films: Film[], watches: EnrichedWatch[]): StoryResult {
  const filmMap = new Map(films.map((f) => [f.tmdb_id, f]));
  const byFilm = new Map<number, { latest: EnrichedWatch | null; watches: EnrichedWatch[] }>();
  for (const w of watches) {
    const entry = byFilm.get(w.tmdb_id) ?? { latest: null, watches: [] };
    entry.watches.push(w);
    // A gem is judged by where I landed on it, so the most recent rating wins
    // (a rewatch that grew on me counts; an early lukewarm score doesn't).
    if (w.rating != null && (entry.latest == null || w.d > entry.latest.d)) entry.latest = w;
    byFilm.set(w.tmdb_id, entry);
  }

  const gems: Array<{ film: Film; rating: number; watches: EnrichedWatch[] }> = [];
  for (const [tmdb_id, { latest, watches: ws }] of byFilm) {
    if (latest?.rating == null) continue;
    const film = filmMap.get(tmdb_id);
    if (!film) continue;
    if (
      latest.rating >= GEM_MIN_RATING &&
      film.imdb_votes != null &&
      film.imdb_votes < GEM_MAX_VOTES
    ) {
      gems.push({ film, rating: latest.rating, watches: ws });
    }
  }

  gems.sort((a, b) => b.rating - a.rating);

  if (gems.length === 0) {
    return { headline: "No hidden gems found (yet!)" };
  }

  const selection = new Set<string>();
  for (const { watches: ws } of gems) {
    for (const w of ws) {
      selection.add(watchKey(w));
    }
  }

  // The residual chart only plots films with all three critic scores, and by
  // definition gems are films critics barely covered — say so instead of
  // letting the counts silently disagree.
  const withCritics = gems.filter(
    ({ film }) =>
      film.metascore != null && film.rt_rating != null && film.imdb_rating != null,
  ).length;
  return {
    headline: `Hidden gem: ${gems[0].film.title}`,
    // The headline names one film, whose title can be any length; the count and
    // the rating bar are the parts of this finding that fit a chip either way.
    teaser: `${gems.length} films I rated ${GEM_MIN_RATING}+ with few IMDb votes`,
    chip: "Hidden gems",
    // Matches the rule at the top of this function exactly: 80 or above, under ten
    // thousand IMDB votes. A definition that rounds off the threshold is a
    // definition the chart can be caught contradicting.
    subtext: `A hidden gem is a film I rated ${GEM_MIN_RATING} or above that fewer than ${GEM_MAX_VOTES.toLocaleString()} people have rated on IMDb.`,
    selection,
    notes: {
      contrarian: `${withCritics} of the ${gems.length} gems have all three scores the model needs.`,
    },
  };
}

/**
 * The keyword whose heart rate sits furthest from my overall one, among a set.
 *
 * Mirrors what `KeywordBars` draws, including its evidence floor, so a note about
 * that chart cannot describe a row the chart declined to plot. Measured rather than
 * asserted because the story's own filter decides which films are in scope, and a
 * hardcoded keyword would be a claim the rail could falsify.
 */
const KEYWORD_MIN_FILMS = 10;

function topKeywordHeartGap(
  watches: EnrichedWatch[],
): { keyword: string; pp: number } | null {
  const hearts = new Map<number, boolean>();
  for (const w of watches) if (w.heart != null) hearts.set(w.tmdb_id, w.heart);
  if (hearts.size === 0) return null;

  const films = new Map<number, Film>();
  for (const w of watches) if (w.film) films.set(w.tmdb_id, w.film);

  let baseLiked = 0;
  for (const v of hearts.values()) if (v) baseLiked += 1;
  const base = baseLiked / hearts.size;

  const byKeyword = new Map<string, { liked: number; n: number }>();
  for (const [id, heart] of hearts) {
    for (const kw of films.get(id)?.keywords ?? []) {
      const e = byKeyword.get(kw) ?? { liked: 0, n: 0 };
      e.n += 1;
      if (heart) e.liked += 1;
      byKeyword.set(kw, e);
    }
  }

  let best: { keyword: string; pp: number } | null = null;
  for (const [keyword, e] of byKeyword) {
    if (e.n < KEYWORD_MIN_FILMS) continue;
    const pp = (e.liked / e.n - base) * 100;
    if (best == null || Math.abs(pp) > Math.abs(best.pp)) best = { keyword, pp };
  }
  return best;
}

/** Exported for the same reason as the gem thresholds. */
export const LONG_MIN = 150; // minutes
const SHORT_MAX = 90; // minutes; the headline names it, so it may not be typed twice

function computeRuntime(_films: Film[], watches: EnrichedWatch[]): StoryResult {
  const long = watches.filter((w) => (w.film?.runtime ?? 0) >= LONG_MIN);
  const short = watches.filter((w) => w.film?.runtime != null && w.film.runtime < SHORT_MAX);
  const longScores = pairedRatings(long);
  const shortScores = pairedRatings(short);
  if (!longScores || !shortScores || Math.min(longScores.n, shortScores.n) < 5) {
    return { headline: "Too few films with both scores to compare" };
  }

  const describe = (d: number) =>
    d === 0 ? "about the same as" :
      `${Math.abs(d)} ${Math.abs(d) === 1 ? "point" : "points"} ${d > 0 ? "above" : "below"}`;
  const mine = Math.round(longScores.me - shortScores.me);
  const critics = Math.round(longScores.meta - shortScores.meta);
  const topKeyword = topKeywordHeartGap(long);
  return {
    headline: `I rate ${LONG_MIN}-min+ films ${describe(mine)} sub-${SHORT_MAX}s`,
    teaser: mine === 0
      ? "Similar ratings for long and short films"
      : `${LONG_MIN}-min+ vs under ${SHORT_MAX} min · ${mine > 0 ? "+" : ""}${mine} points`,
    chip: "Runtime and ratings",
    selection: new Set(long.map(watchKey)),
    subtext: `I compared ${longScores.n} long films and ${shortScores.n} short films with both scores, averaging my repeat ratings for each film.`,
    notes: {
      spiral: `The highlighted watches run ${LONG_MIN} minutes or more.`,
      contrarian: `On those same films, the average Metascore for long films is ${describe(critics)} the short-film average. The dots show deviations from the full-library model.`,
      ...(topKeyword && Math.abs(topKeyword.pp) >= 1
        ? {
            keywords: `Among long films, my heart rate for “${topKeyword.keyword}” is ${Math.round(Math.abs(topKeyword.pp))} percentage points ${topKeyword.pp < 0 ? "below" : "above"} my long-film average.`,
          }
        : {}),
    },
  };
}

function computePickier(films: Film[], watches: EnrichedWatch[]): StoryResult {
  const byYear = new Map<number, { n: number; sum: number; rated: number }>();
  for (const w of watches) {
    const y = w.d.getUTCFullYear();
    const e = byYear.get(y) ?? { n: 0, sum: 0, rated: 0 };
    e.n += 1;
    if (w.rating != null) {
      e.sum += w.rating;
      e.rated += 1;
    }
    byYear.set(y, e);
  }
  const years = [...byYear.keys()].sort((a, b) => a - b);
  if (years.length < 2) {
    return { headline: "Not enough years to see a trend" };
  }
  // Keep both measures on the same years, excluding the unfinished last one.
  const start = years[0];
  const end = years[years.length - 2];
  const first = byYear.get(start)!;
  const last = byYear.get(end)!;
  if (start === end || Math.min(first.n, last.n) < 5) {
    return { headline: "Too few full years to compare", yearMeans: true };
  }
  const pct = Math.round((100 * (first.n - last.n)) / first.n);
  const pace = pct > 0 ? "slows" : "picks up";
  const volume = pct === 0
    ? `${first.n} watches in both ${start} and ${end}`
    : `${Math.abs(pct)}% ${pct > 0 ? "fewer" : "more"} watches in ${end} than in ${start}`;
  const rated = Math.min(first.rated, last.rated) >= 5;
  const avg = (row: typeof first) => (row.sum / row.rated).toFixed(1);
  return {
    headline: rated
      ? `My average rating went from ${avg(first)} in ${start} to ${avg(last)} in ${end}`
      : volume,
    teaser: volume,
    chip: "Pace and ratings",
    yearMeans: true,
    notes: {
      spiral: "The dashed line marks each year’s average rating.",
      rolling: pct === 0 ? volume : `The pace ${pace} between these years. ${first.n} watches in ${start} against ${last.n} in ${end}, ${pct > 0 ? "down" : "up"} ${Math.abs(pct)}%.`,
    },
  };
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function prettyDate(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function computeBinges(films: Film[], watches: EnrichedWatch[]): StoryResult {
  const byDay = new Map<string, EnrichedWatch[]>();
  for (const w of watches) {
    const list = byDay.get(w.date) ?? [];
    list.push(w);
    byDay.set(w.date, list);
  }
  const bingeDays = [...byDay.entries()].filter(([, ws]) => ws.length >= 2);
  if (bingeDays.length === 0) {
    return { headline: "No double-feature days yet" };
  }
  let peak = bingeDays[0];
  for (const d of bingeDays) if (d[1].length > peak[1].length) peak = d;

  const selection = new Set<string>();
  for (const [, ws] of bingeDays) for (const w of ws) selection.add(watchKey(w));

  // Whether the peak day was a flight is LOOKED UP, not written down. The peak
  // moves with the data, and a sentence that hardcoded the answer would go on
  // claiming it about whichever day took over. Asked of one of the day's own
  // watches, since `travelLeg` reads only the date.
  const peakLeg = travelLeg(peak[1][0]);
  const LEG_PROSE: Record<TravelLeg, string> = {
    depart: "an outbound flight",
    return: "the flight home",
    level: "a flight between two stops of one trip",
  };

  return {
    headline: `${bingeDays.length} double-feature ${bingeDays.length === 1 ? "day" : "days"}, peaking at ${peak[1].length} watches on ${prettyDate(peak[0])}`,
    // Same two counts as the headline, minus the date: the date is the part a
    // reader can only use once they are looking at the barcode.
    teaser: `${bingeDays.length} double-feature ${bingeDays.length === 1 ? "day" : "days"}, ${peak[1].length} watches at peak`,
    chip: "Double features",
    selection,
    notes: {
      spiral:
        "Each highlighted day has at least two watches." +
        (peakLeg
          ? ` The peak day included ${LEG_PROSE[peakLeg]}.`
          : ""),
      stripes: "The color shows how many watches I logged on the same day.",
    },
  };
}

function computeCollections(films: Film[], watches: EnrichedWatch[]): StoryResult {
  const byCollection = new Map<string, { watches: EnrichedWatch[]; filmIds: Set<number> }>();
  for (const w of watches) {
    const c = w.film?.collection;
    if (!c) continue;
    const e = byCollection.get(c) ?? { watches: [], filmIds: new Set() };
    e.watches.push(w);
    e.filmIds.add(w.tmdb_id);
    byCollection.set(c, e);
  }
  // A franchise "counts" once I've watched at least two entries of it.
  const franchises = [...byCollection.entries()].filter(([, e]) => e.filmIds.size >= 2);
  if (franchises.length === 0) {
    return { headline: "No franchise runs yet" };
  }
  franchises.sort((a, b) => b[1].watches.length - a[1].watches.length);
  const [topName, topEntry] = franchises[0];

  // Densest run: the most watches of one collection inside any 7-day window.
  let run = { name: "", count: 0, start: "", end: "" };
  for (const [name, e] of franchises) {
    const ds = e.watches.map((w) => w.d.getTime()).sort((a, b) => a - b);
    for (let i = 0; i < ds.length; i++) {
      let j = i;
      while (j + 1 < ds.length && ds[j + 1] - ds[i] <= 7 * 86400_000) j++;
      if (j - i + 1 > run.count) {
        run = {
          name,
          count: j - i + 1,
          start: new Date(ds[i]).toISOString().slice(0, 10),
          end: new Date(ds[j]).toISOString().slice(0, 10),
        };
      }
    }
  }

  const selection = new Set<string>();
  for (const [, e] of franchises) for (const w of e.watches) selection.add(watchKey(w));

  const shortName = topName.replace(/ Collection$/, "");
  // The headline already names the leading franchise, so the chart note only
  // carries what the headline doesn't: the densest week-long run.
  const runNote =
    run.count >= 3
      ? `The densest run has ${run.count} watches from ${run.name.replace(/ Collection$/, "")} between ${prettyDate(run.start)} and ${prettyDate(run.end)}.`
      : "";

  // Share of returned-to films that belong to any collection, for the rewatch note.
  const watchCounts = new Map<number, number>();
  for (const w of watches) watchCounts.set(w.tmdb_id, (watchCounts.get(w.tmdb_id) ?? 0) + 1);
  const filmById = new Map(films.map((f) => [f.tmdb_id, f]));
  const rewatched = [...watchCounts.entries()].filter(([, n]) => n >= 2);
  const rewatchedInCollection = rewatched.filter(
    ([id]) => filmById.get(id)?.collection != null,
  ).length;
  const rewatchPct = rewatched.length
    ? Math.round((100 * rewatchedInCollection) / rewatched.length)
    : 0;

  return {
    headline: `${shortName}: ${topEntry.watches.length} watches across ${topEntry.filmIds.size} films`,
    // Drops the film count rather than the watch count, because the collection
    // name is unbounded and the headline in full leaves too little room for it.
    teaser: `${shortName} leads with ${topEntry.watches.length} watches`,
    chip: "Franchise runs",
    selection,
    notes: {
      ...(runNote ? { franchise: runNote } : {}),
      spiral: "Highlighted dots are franchise entries, meaning collections where I've watched two or more films.",
      ...(rewatched.length >= 5
        ? { rewatch: `${rewatchPct}% of the films I've returned to belong to a franchise.` }
        : {}),
    },
  };
}

function computeHeart(films: Film[], watches: EnrichedWatch[]): StoryResult {
  const overall = likedRate(watches);
  if (overall.n === 0) {
    return {
      headline: "No watch in view recorded the Letterboxd heart",
      chip: "The heart",
    };
  }

  const band = likedRate(crossoverWatches(watches));
  const pct = (r: Rate) => Math.round(r.rate * 100);

  const headline = band.n >= 5
    ? `I hearted ${pct(band)}% of ${band.n} watches rated ${CROSSOVER_STARS[0]}★ to ${CROSSOVER_STARS[1]}★`
    : `${overall.liked} of ${overall.n} watches with known likes got a heart`;

  return {
    headline,
    ...(band.n >= 5
      ? {
          teaser: `${pct(band)}% hearted between ${CROSSOVER_STARS[0]}★ and ${CROSSOVER_STARS[1]}★`,
        }
      : {}),
    chip: "Favs and likes",
    notes: {
      // One note per chart at most, and only where the chart cannot say it. The
      // curve, the tie and the cohorts all restated percentages the bars already
      // print, which put one finding on screen three times over.
      favposters:
        "My four favorites, in order.",
      heartpredictors:
        "The groups include all ratings with a recorded heart status.",
    },
  };
}

export function ratingBand(watches: EnrichedWatch[]) {
  const rated = watches.flatMap((w) => w.rating == null ? [] : [w.rating]);
  if (rated.length < 10) return null;
  const mid = rated.filter((r) => r >= 60 && r <= 80).length;
  return `${Math.round(100 * mid / rated.length)}% of ${rated.length} ratings fall between 60 and 80`;
}

function computeStats(_films: Film[], watches: EnrichedWatch[]): StoryResult {
  const headline = ratingBand(watches);
  if (!headline) return { headline: "Too few ratings to summarize" };

  // The two heaviest years, for the velocity note. Measured, so it follows the
  // filter instead of asserting 2020 and 2021 about a set that may not contain
  // them.
  const perYear = new Map<number, number>();
  for (const w of watches) {
    const y = Number(w.date.slice(0, 4));
    perYear.set(y, (perYear.get(y) ?? 0) + 1);
  }
  const peakYears = [...perYear.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 2)
    .map(([y]) => y)
    .sort((a, b) => a - b);

  /**
   * Do I rate a film higher on the way back than the first time through?
   *
   * D5: `rewatch` is three-state. A sheet-era row records `false` because the
   * Google Sheet had no such field, not because it was a first viewing, so
   * `hasKnownRewatchState` keeps it out of BOTH sides rather than letting it be
   * counted as a first watch, which would drag the first-watch mean toward the
   * sheet era. The 6 sheet-era rows the data can see are returns do count: the
   * same predicate the StatBar rate uses, so this comparison and that rate never
   * disagree about which rows are answerable.
   */
  const firstRatings: number[] = [];
  const rewatchRatings: number[] = [];
  for (const w of watches) {
    if (w.rating == null || !hasKnownRewatchState(w)) continue;
    (w.rewatch ? rewatchRatings : firstRatings).push(w.rating);
  }
  const rewatchNote =
    firstRatings.length >= 10 && rewatchRatings.length >= 10
      ? `I rate rewatches ${(mean(rewatchRatings) / 20).toFixed(1)}★ and first watches ${(mean(firstRatings) / 20).toFixed(1)}★.`
      : null;

  return {
    headline,
    chip: "The shape of it",
    notes: {
      ...(perYear.size > 2
        ? { velocity: `The two years with the most watches in view are ${peakYears.join(" and ")}.` }
        : {}),
      ...(rewatchNote ? { rewatched: rewatchNote } : {}),
    },
  };
}

// Letterboxd keeps films on the watchlist until the owner removes them.
function computeWatchlist(
  _films: Film[],
  _watches: EnrichedWatch[],
  watchlist: WatchlistFilm[] = [],
): StoryResult {
  if (watchlist.length === 0) {
    return { headline: "No watchlist data", chip: "Watchlist" };
  }

  const { total, watched, preMillenniumShare } = watchlistSummary(watchlist);
  const topGenre = genreBars(watchlist, 1)[0];
  const pct = Math.round(100 * preMillenniumShare);

  // Both numbers are measured here rather than written down, so the line cannot
  // drift from the charts underneath it.
  const headline = `${total} films on the list, ${pct}% of them from before ${PRE_MILLENNIUM}`;

  return {
    headline,
    teaser: `${pct}% of the ${total} films predate ${PRE_MILLENNIUM}`,
    chip: "Watchlist",
    subtext: watched ? `I’ve seen ${watched} of them. ${total - watched} remain.` : undefined,
    notes: {
      // A SHARE, not the raw count: the bar already carries the count, so
      // repeating it says the same number twice, while the share against the
      // list is the part the chart cannot show — genres overlap, so the bars
      // do not sum to anything a reader could divide by.
      ...(topGenre
        ? {
            wlgenres: `${topGenre.label} makes up ${Math.round(
              (100 * topGenre.count) / watchlist.length,
            )}% of the watchlist.`,
          }
        : {}),
    },
  };
}

export const STORIES: StoryConfig[] = [
  // Chip order is this array's order, most inviting first. `stats` is the landing
  // story and is filtered out of the strip, so it sits last.
  {
    id: "heart",
    label: "Favs and likes",
    // `dim` is empty, but for a different reason than on the stats story. This one
    // does NOT replace the narrative charts: it adds five of its own and recolors
    // the eight through the heart lens. A dimmed chart would be one the story
    // reached into and then told the reader to ignore.
    focus: {
      primary: "likedcurve",
      emphasize: ["likedcurve", "heartpredictors", "favtie"],
      dim: [],
    },
    chartSet: "heart",
    compute: computeHeart,
    dismissOnFilter: false,
    scrollToPrimary: false,
    recomputeOnFilter: true,
  },
  {
    id: "spooktober",
    label: "Spooktober",
    focus: { primary: "spiral", emphasize: ["spiral", "rolling"], dim: [] },
    compute: computeSpooktober,
  },
  {
    id: "hidden-gems",
    label: "Hidden Gems",
    // Primary is the chart at the top of every set, so the definition of a hidden
    // gem lands before the reader meets a chart that assumes it. The critics chart
    // was primary before, which put the annotation two screens down and left the
    // term undefined until then.
    focus: { primary: "ratings", emphasize: ["contrarian", "spiral"], dim: [] },
    hide: ["pairing", "franchise"],
    compute: computeHiddenGems,
  },
  {
    id: "runtime",
    label: "Runtime and ratings",
    focus: { primary: "spiral", emphasize: ["spiral", "contrarian"], dim: [] },
    hide: ["pairing"],
    compute: computeRuntime,
  },
  {
    id: "getting-pickier",
    label: "Pace and ratings",
    focus: { primary: "spiral", emphasize: ["spiral", "stripes", "rolling"], dim: [] },
    compute: computePickier,
  },
  {
    id: "binges",
    label: "Double features",
    focus: { primary: "spiral", emphasize: ["spiral", "stripes"], dim: [] },
    // A double feature is a fact about DAYS. Nothing about rewatching, critics,
    // genre pairs, keywords, countries or a rolling average speaks to it.
    hide: ["rewatch", "contrarian", "pairing", "keywords", "countries", "rolling"],
    compute: computeBinges,
  },
  {
    id: "franchises",
    label: "Franchise runs",
    focus: { primary: "franchise", emphasize: ["franchise", "spiral", "rewatch"], dim: [] },
    hide: ["pairing"],
    compute: computeCollections,
  },
  {
    id: "stats",
    label: "The shape of it",
    // `dim` is empty by design. The narrative charts are ABSENT while this story
    // runs, not faded, so there is nothing left on screen to dim.
    focus: { primary: "ratings", emphasize: ["ratings", "velocity", "genrebox"], dim: [] },
    chartSet: "landing",
    compute: computeStats,
    dismissOnFilter: false,
    scrollToPrimary: false,
    recomputeOnFilter: true,
  },
  {
    id: "watchlist",
    label: "Watchlist",
    // `dim` is empty for the same reason the landing story's is: the other
    // charts are ABSENT here, not faded.
    focus: { primary: "wlbarcode", emphasize: ["wlbarcode", "wlgenres"], dim: [] },
    chartSet: "watchlist",
    compute: computeWatchlist,
    // The three flags a non-narrative chart set wants, for the reasons on each:
    // the rail stays live, the whole page is this story's first chart, and the
    // headline has to follow the rail or it keeps claiming all 136 films over
    // charts showing the 19 that survived a filter.
    dismissOnFilter: false,
    scrollToPrimary: false,
    recomputeOnFilter: true,
  },
];

/**
 * The chart set an active story asks for, or "narrative" when none is active.
 *
 * The single place that answers the question, so a new set never needs a second
 * branch at a render site to be added.
 */
export function chartSetFor(activeStory: string | null): ChartSet {
  if (!activeStory) return LANDING_STORY?.chartSet ?? "landing";
  return STORIES.find((s) => s.id === activeStory)?.chartSet ?? "narrative";
}

/**
 * The story that renders with nothing selected. There is exactly one.
 *
 * Held as a lookup rather than an id constant so removing the `landing` flag is
 * enough to turn it back into an ordinary story.
 */
export const LANDING_STORY: StoryConfig | undefined = STORIES.find((s) => s.id === "stats");

/** The charts an active story suppresses entirely. */
export function hiddenCharts(activeStory: string | null): ChartId[] {
  if (!activeStory) return [];
  return STORIES.find((s) => s.id === activeStory)?.hide ?? [];
}

/**
 * Whether an ACTIVE story replaces the page's charts rather than highlighting them.
 *
 * False with no story, and that is the point: the landing set is not something a
 * story swapped in. Its two callers both want "did a story just change the page
 * under the reader" - one collapses the rail, the other scrolls to the top - and on
 * first load neither should fire. Scrolling there would also fight the `#chart-`
 * deep links the copy-link buttons hand out.
 */
export function swapsChartSet(activeStory: string | null): boolean {
  if (!activeStory) return false;
  return chartSetFor(activeStory) !== "narrative";
}

/**
 * The longest a teaser can be and still sit on one line under a chip label at
 * the narrowest layout the page supports.
 */
export const TEASER_MAX = 48;

/**
 * A story's finding, at chip size.
 *
 * Reads the teaser off a result the caller already computed, so the chip and the
 * annotation are two views of one measurement rather than two measurements.
 *
 * Falls back to the headline where a story has no separate teaser, which is the
 * right answer twice over: the degraded headlines ("No franchise runs yet") are
 * already the finding at chip size, and so is any headline short enough to print
 * whole. Passing no result at all measures the story against no data, so a caller
 * holding nothing but an id still gets a printable line.
 */
export function storyTeaser(id: string, result?: StoryResult): string | undefined {
  const story = STORIES.find((s) => s.id === id);
  if (!story) return undefined;
  const r = result ?? story.compute([], [], []);
  return r.teaser ?? r.headline;
}

// All story headlines computed once from the full dataset, for the chip strip.
export function computeStoryHeadlines(
  films: Film[],
  watches: EnrichedWatch[],
  watchlist: WatchlistFilm[] = [],
): { id: string; label: string; headline: string; chip: string; teaser?: string }[] {
  return STORIES.filter((s) => !s.landing).map((s) => {
    const r = s.compute(films, watches, watchlist);
    return {
      id: s.id,
      label: s.label,
      headline: r.headline,
      chip: r.chip ?? s.label,
      teaser: storyTeaser(s.id, r),
    };
  });
}
