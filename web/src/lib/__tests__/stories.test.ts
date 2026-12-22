import { describe, it, expect } from "vitest";
import { CHART_SECTIONS } from "@/components/ExplorerApp";
import dataset from "../../../public/data/cinemetrics.json";
import {
  chartSetFor,
  computeStoryHeadlines,
  STORIES,
  storyTeaser,
  swapsChartSet,
  TEASER_MAX,
} from "../stories";
import { FOUR_FAVS } from "../fourFavs";
import { filmHearts } from "../likedChart";
import { TRAVEL_DAYS } from "../travel";
import type { Dataset, EnrichedWatch, Film } from "../types";

function makeFilm(overrides: Partial<Film> = {}): Film {
  return {
    tmdb_id: 100, imdb_id: "tt0000001", title: "Test", year: 2020,
    genres: ["Drama"], keywords: [], runtime: 120,
    director: null, actors: null, metascore: 75,
    rt_rating: 80, imdb_rating: 70, imdb_votes: 50000,
    production_countries: [], rated: null, language: null, collection: null,
    poster: null,
    slice: null,
    ...overrides,
  };
}

function makeWatch(film: Film, overrides: Partial<EnrichedWatch> = {}): EnrichedWatch {
  const date = overrides.date ?? "2023-06-15";
  const d = new Date(date + "T00:00:00Z");
  return {
    date, tmdb_id: film.tmdb_id, rating: 70, stars: 3.5,
    rewatch: false, returned: false, liked: null, film, d, yearFrac: 0.45, ...overrides,
    heart: overrides.heart ?? overrides.liked ?? null,
  };
}

const spooktober = STORIES.find((s) => s.id === "spooktober")!;
const binges = STORIES.find((s) => s.id === "binges")!;
const franchises = STORIES.find((s) => s.id === "franchises")!;
const hiddenGems = STORIES.find((s) => s.id === "hidden-gems")!;
const runtime = STORIES.find((s) => s.id === "runtime")!;
const pickier = STORIES.find((s) => s.id === "getting-pickier")!;
const heart = STORIES.find((s) => s.id === "heart")!;

describe("runtime", () => {
  it("compares the same films once each and follows the direction of each gap", () => {
    const films = Array.from({ length: 10 }, (_, i) =>
      makeFilm({ tmdb_id: i, runtime: i < 5 ? 160 : 80, metascore: i < 5 ? 60 : 80 }),
    );
    const watches = films.map((f, i) => makeWatch(f, { rating: i < 5 ? 90 : 60 }));
    watches.push(makeWatch(films[0], { date: "2023-06-16", rating: 10 }));
    watches.push(makeWatch(makeFilm({ runtime: 160, metascore: null }), { rating: 0 }));
    const result = runtime.compute(films, watches);
    expect(result.headline).toContain("22 points above");
    expect(result.notes?.contrarian).toContain("20 points below");
    expect(result.selection!.size).toBe(7);
    for (const film of films) film.metascore = 100 - film.metascore!;
    expect(runtime.compute(films, watches).notes?.contrarian).toContain("20 points above");
  });

  it("degrades when a runtime bucket is empty", () => {
    const only = makeFilm({ tmdb_id: 1, runtime: 100 });
    const result = runtime.compute([only], [makeWatch(only, { tmdb_id: 1, rating: 70 })]);
    expect(result.headline).toBeTruthy();
    expect(result.selection).toBeUndefined();
  });
});

describe("getting-pickier", () => {
  // Eight watches in 2019, five in 2025, three so far in 2026. The volume figure
  // is 2019 against 2025 (-38%), never against the partial 2026 (-63%).
  const yearly = (year: number, n: number, rating: number, from = 0) => {
    const films: Film[] = [];
    const watches: EnrichedWatch[] = [];
    for (let i = 0; i < n; i++) {
      const f = makeFilm({ tmdb_id: from + i });
      films.push(f);
      watches.push(
        makeWatch(f, { tmdb_id: f.tmdb_id, rating, date: `${year}-0${(i % 9) + 1}-10` }),
      );
    }
    return { films, watches };
  };
  const a = yearly(2019, 8, 62, 100);
  const b = yearly(2025, 5, 85, 200);
  const c = yearly(2026, 3, 85, 300);
  const films = [...a.films, ...b.films, ...c.films];
  const watches = [...a.watches, ...b.watches, ...c.watches];

  it("reports fewer watches at a higher average over time", () => {
    const result = pickier.compute(films, watches);
    expect(result.headline).toContain("62.0 in 2019 to 85.0 in 2025");
    expect(result.chip).toBe("Pace and ratings");
    expect(result.notes).toBeDefined();
    expect(Object.keys(result.notes!).length).toBeGreaterThan(0);
  });

  it("counts volume against the last complete year, not the partial newest one", () => {
    const result = pickier.compute(films, watches);
    // 8 to 5 is -38%. 8 to 3 is -63%, and that is the number a partial year
    // manufactures out of the calendar rather than out of the watching.
    expect(result.teaser).toBe("38% fewer watches in 2025 than in 2019");
    expect(result.teaser).not.toContain("2026");
    expect(result.notes?.rolling).toContain("8 watches in 2019 against 5 in 2025, down 38%");
  });

  it("drops the volume figure when no year but the first is complete", () => {
    // One full year and one partial: there is no honest comparison to make, so
    // the chip falls back to the headline rather than quoting the partial year.
    const result = pickier.compute([...a.films, ...c.films], [...a.watches, ...c.watches]);
    expect(result.teaser).toBeUndefined();
    expect(storyTeaser("getting-pickier", result)).toBe(result.headline);
  });

  it("says more, not fewer, when the pace has risen", () => {
    const rising = yearly(2025, 12, 85, 400);
    const result = pickier.compute(
      [...a.films, ...rising.films, ...c.films],
      [...a.watches, ...rising.watches, ...c.watches],
    );
    expect(result.teaser).toBe("50% more watches in 2025 than in 2019");
    expect(result.notes?.rolling).toContain("picks up");
    expect(result.notes?.rolling).toContain("up 50%");
  });
});

describe("spooktober", () => {
  it("focuses horror in October when any October horror exists", () => {
    const horror = makeFilm({ tmdb_id: 1, genres: ["Horror"] });
    const drama = makeFilm({ tmdb_id: 2, genres: ["Drama"] });
    const watches = [
      makeWatch(horror, { tmdb_id: 1, date: "2023-10-01" }),
      makeWatch(drama, { tmdb_id: 2, date: "2023-10-20" }),
      makeWatch(horror, { tmdb_id: 1, date: "2023-06-01" }),
    ];
    const result = spooktober.compute([horror, drama], watches);
    expect(result.headline).toBe("October horror · 1 of 2 in 2023");
    expect(result.filters?.genres).toBeDefined();
    expect(result.monthFocus).toBe(9);
  });

  it("distinguishes steady, faded and returning October horror without a fixed cutoff year", () => {
    const october = (year: number, horror: number) =>
      Array.from({ length: 10 }, (_, i) => makeWatch(
        makeFilm({ tmdb_id: i, genres: [i < horror ? "Horror" : "Drama"] }),
        { date: `${year}-10-${10 + i}` },
      ));
    const steady = [...october(2012, 8), ...october(2013, 9)];
    expect(spooktober.compute([], steady).headline).toContain("each year from 2012 to 2013");
    const faded = [...steady, ...october(2014, 1)];
    expect(spooktober.compute([], faded).headline).toContain("faded in 2014");
    const revival = spooktober.compute([], [...faded, ...october(2015, 7)]);
    expect(storyTeaser(spooktober.id, revival)).toContain("returned in 2015");
    expect(revival.subtext).toContain("1 of 10 in 2014 to 7 of 10 in 2015");
  });

  it("degrades when there is no October horror", () => {
    const drama = makeFilm({ tmdb_id: 2, genres: ["Drama"] });
    const result = spooktober.compute([drama], [makeWatch(drama, { date: "2023-10-20" })]);
    expect(result.headline).toContain("No horror");
    expect(result.monthFocus).toBeUndefined();
  });
});

describe("hidden-gems", () => {
  it("finds high-rated films with low IMDB votes", () => {
    const gem = makeFilm({ tmdb_id: 1, title: "Hidden One", imdb_votes: 500 });
    const popular = makeFilm({ tmdb_id: 2, title: "Popular", imdb_votes: 200000 });
    const watches = [
      makeWatch(gem, { tmdb_id: 1, rating: 90 }),
      makeWatch(popular, { tmdb_id: 2, rating: 90 }),
    ];
    const result = hiddenGems.compute([gem, popular], watches);
    expect(result.headline).toContain("Hidden One");
    expect(result.selection).toBeDefined();
    expect(result.selection!.size).toBe(1);
  });

  it("returns fallback when no gems found", () => {
    const popular = makeFilm({ tmdb_id: 1, imdb_votes: 200000 });
    const watches = [makeWatch(popular, { tmdb_id: 1, rating: 90 })];
    const result = hiddenGems.compute([popular], watches);
    expect(result.headline).toBeTruthy();
  });

  it("judges a rewatched film by its latest rating, not the average", () => {
    // Rated 60 first, 90 on rewatch: average (75) would miss the 80 bar, but
    // the latest score is what counts.
    const grower = makeFilm({ tmdb_id: 1, title: "Grower", imdb_votes: 500 });
    const watches = [
      makeWatch(grower, { tmdb_id: 1, rating: 60, date: "2019-06-21" }),
      makeWatch(grower, { tmdb_id: 1, rating: 90, date: "2020-09-20", rewatch: true }),
    ];
    const result = hiddenGems.compute([grower], watches);
    expect(result.headline).toContain("Grower");
    // Both watches of the gem are selected, not just the qualifying one.
    expect(result.selection!.size).toBe(2);
  });

  it("drops a film whose latest rating fell below the bar", () => {
    const fader = makeFilm({ tmdb_id: 1, title: "Fader", imdb_votes: 500 });
    const watches = [
      makeWatch(fader, { tmdb_id: 1, rating: 90, date: "2019-06-21" }),
      makeWatch(fader, { tmdb_id: 1, rating: 60, date: "2020-09-20", rewatch: true }),
    ];
    const result = hiddenGems.compute([fader], watches);
    expect(result.headline).not.toContain("Fader");
  });

  it("notes how many gems lack full critic coverage", () => {
    const covered = makeFilm({ tmdb_id: 1, title: "Covered", imdb_votes: 500 });
    const uncovered = makeFilm({
      tmdb_id: 2, title: "Uncovered", imdb_votes: 500,
      metascore: null, rt_rating: null, imdb_rating: null,
    });
    const watches = [
      makeWatch(covered, { tmdb_id: 1, rating: 90 }),
      makeWatch(uncovered, { tmdb_id: 2, rating: 85 }),
    ];
    const result = hiddenGems.compute([covered, uncovered], watches);
    expect(result.notes?.contrarian).toContain("1 of the 2");
  });
});

describe("binges", () => {
  it("selects every watch on days with two or more films and names the peak day", () => {
    const a = makeFilm({ tmdb_id: 1 });
    const b = makeFilm({ tmdb_id: 2 });
    const c = makeFilm({ tmdb_id: 3 });
    const solo = makeFilm({ tmdb_id: 4 });
    const watches = [
      makeWatch(a, { tmdb_id: 1, date: "2023-06-15" }),
      makeWatch(b, { tmdb_id: 2, date: "2023-06-15" }),
      makeWatch(c, { tmdb_id: 3, date: "2023-06-15" }),
      makeWatch(solo, { tmdb_id: 4, date: "2023-06-20" }),
    ];
    const result = binges.compute([a, b, c, solo], watches);
    expect(result.headline).toContain("1 double-feature day");
    expect(result.headline).toContain("peaking at 3 watches on June 15, 2023");
    expect(result.selection!.size).toBe(3); // the solo day is excluded
  });

  it("degrades when every day has a single watch", () => {
    const a = makeFilm({ tmdb_id: 1 });
    const result = binges.compute([a], [makeWatch(a, { tmdb_id: 1, date: "2023-06-15" })]);
    expect(result.headline).toContain("No double-feature");
    expect(result.selection).toBeUndefined();
  });
});

describe("franchises", () => {
  it("headlines the most-watched collection and selects all franchise watches", () => {
    const hp1 = makeFilm({ tmdb_id: 1, collection: "Wizard Collection" });
    const hp2 = makeFilm({ tmdb_id: 2, collection: "Wizard Collection" });
    const bond = makeFilm({ tmdb_id: 3, collection: "Spy Collection" });
    const standalone = makeFilm({ tmdb_id: 4 });
    const watches = [
      makeWatch(hp1, { tmdb_id: 1, date: "2021-12-25" }),
      makeWatch(hp2, { tmdb_id: 2, date: "2021-12-26" }),
      makeWatch(hp1, { tmdb_id: 1, date: "2022-12-25", rewatch: true }),
      // Only one Spy film watched, so it isn't a franchise run yet.
      makeWatch(bond, { tmdb_id: 3, date: "2022-01-01" }),
      makeWatch(standalone, { tmdb_id: 4, date: "2022-02-01" }),
    ];
    const result = franchises.compute([hp1, hp2, bond, standalone], watches);
    expect(result.headline).toBe("Wizard: 3 watches across 2 films");
    expect(result.selection!.size).toBe(3);
    expect(result.notes?.rewatch).toBeUndefined();
  });

  it("degrades when no collection has two watched films", () => {
    const solo = makeFilm({ tmdb_id: 1, collection: "Lonely Collection" });
    const result = franchises.compute([solo], [makeWatch(solo, { tmdb_id: 1 })]);
    expect(result.headline).toContain("No franchise runs");
  });
});

describe("chart sets", () => {
  it("shows the landing set with no story selected", () => {
    expect(chartSetFor(null)).toBe("landing");
    // Nothing is being swapped away from, so no story is dismissing anything.
    expect(swapsChartSet(null)).toBe(false);
  });

  it("falls back to narrative for an id that is not a story", () => {
    expect(chartSetFor("no-such-story")).toBe("narrative");
  });

  it("reads the set off the story rather than off its id", () => {
    expect(chartSetFor("heart")).toBe("heart");
    expect(swapsChartSet("heart")).toBe(true);
  });

  it("includes the stats story in the chip strip", () => {
    const chips = computeStoryHeadlines([], []).map((c) => c.id);
    expect(chips).toContain("stats");
  });

  it("falls back to the stats chart set when no story is active", () => {
    expect(chartSetFor(null)).toBe("landing");
  });

  it("leaves the filter-driven stories on the narrative page", () => {
    for (const id of ["spooktober", "binges", "franchises", "runtime"]) {
      expect(chartSetFor(id)).toBe("narrative");
      expect(swapsChartSet(id)).toBe(false);
    }
  });

  it("opens the landing, narrative and heart sets with the poster barcode", () => {
    // Order within a set comes from CHART_SECTIONS' own order: the render site
    // filters that array and never sorts it, so index 0 of a set is the first
    // chart the reader meets.
    for (const set of ["landing", "narrative", "heart"] as const) {
      const ids = CHART_SECTIONS.filter((s) => s.sets.includes(set)).map((s) => s.id);
      expect(ids[0], set).toBe("posterbarcode");
    }
    // Not the watchlist. Its films have never been watched, so there is no watch
    // to give the barcode a stripe.
    const watchlist = CHART_SECTIONS.filter((s) => s.sets.includes("watchlist"));
    expect(watchlist.map((s) => s.id)).not.toContain("posterbarcode");
  });

  it("gives every set-swapping story the three flags that make a swap work", () => {
    // A swap with the defaults would collapse the rail it depends on, scroll past
    // charts the reader has not seen, and freeze its headline while the rail moves.
    for (const s of STORIES.filter((s) => s.chartSet && s.chartSet !== "narrative")) {
      expect(s.dismissOnFilter, s.id).toBe(false);
      expect(s.scrollToPrimary, s.id).toBe(false);
      expect(s.recomputeOnFilter, s.id).toBe(true);
      expect(s.focus.dim, s.id).toEqual([]);
    }
  });
});

describe("heart", () => {
  const rated = (tmdb_id: number, rating: number, liked: boolean | null, date = "2023-06-15") =>
    makeWatch(makeFilm({ tmdb_id }), { tmdb_id, rating, liked, date });

  it("measures the crossover band rather than quoting it", () => {
    const watches = [
      rated(1, 60, false),
      rated(2, 70, true),
      rated(3, 70, false),
      rated(4, 80, true),
      rated(5, 100, true),
      rated(6, 70, false),
      rated(7, 80, true),
      rated(8, 80, true),
    ];
    const r = heart.compute([], watches);
    expect(r.headline).toContain("67%");
    expect(r.headline).toContain("6 watches");
  });

  it("says so plainly when nothing in view recorded a heart", () => {
    const r = heart.compute([], [rated(1, 80, null)]);
    expect(r.headline).toMatch(/No watch in view/);
    expect(r.subtext).toBeUndefined();
  });

  it("states no subtext: the tie chart shows the tie", () => {
    const fav = FOUR_FAVS[0].tmdb_id;
    const r = heart.compute([], [rated(fav, 100, true), rated(2, 100, true)]);
    // It used to name the most-rewatched film to argue the rating cannot single the
    // four out, and got it wrong: at the ceiling the most-rewatched film IS one.
    expect(r.subtext).toBeUndefined();
  });

  it("annotates only the charts that cannot speak for themselves", () => {
    const watches = [rated(1, 60, false), rated(2, 80, true), rated(3, 100, true)];
    const r = heart.compute([], watches);
    // The curve, the tie and the cohort charts print their own numbers, so a note
    // on any of them is the same finding twice.
    expect(Object.keys(r.notes ?? {}).sort()).toEqual(["favposters", "heartpredictors"]);
  });
});

describe("storyTeaser", () => {
  it("gives every story a teaser short enough to sit on a chip", () => {
    for (const s of STORIES) {
      const teaser = storyTeaser(s.id);
      expect(teaser, `${s.id} has no teaser`).toBeTruthy();
      expect(teaser!.length, `${s.id} teaser is too long`).toBeLessThanOrEqual(48);
    }
  });

  it("has no teaser for an id that is not a story", () => {
    expect(storyTeaser("no-such-story")).toBeUndefined();
  });
});

/**
 * The teasers a reader actually sees, measured off the committed dataset.
 *
 * The test above runs every story against NO data, so it only ever sees the
 * degraded headlines. Those are short by construction and prove nothing about
 * the real ones — "84 double-feature days, 4 films at peak" is the string that
 * has to fit a chip, and it exists only once there are watches to count.
 */
describe("storyTeaser against the real dataset", () => {
  const data = dataset as unknown as Dataset;
  const byId = new Map(data.films.map((f) => [f.tmdb_id, f]));
  const hearts = filmHearts(data.watches);
  // Mirrors the enrichment in `ExplorerProvider`. `yearFrac` is only read by the
  // swim lane's x position, never by a story, so it is not reproduced here.
  const all: EnrichedWatch[] = data.watches.map((w) => ({
    ...w,
    film: byId.get(w.tmdb_id),
    d: new Date(w.date + "T00:00:00Z"),
    yearFrac: 0,
    heart: w.liked ?? hearts.get(w.tmdb_id) ?? null,
  }));

  const results = STORIES.map((s) => ({
    id: s.id,
    result: s.compute(data.films, all, data.watchlist ?? []),
  }));

  const figures = (s: string) => (s.match(/\d+(?:\.\d+)?/g) ?? []);

  it("fits every real teaser on a chip", () => {
    for (const { id, result } of results) {
      const teaser = storyTeaser(id, result);
      expect(teaser, `${id} has no teaser`).toBeTruthy();
      expect(teaser!.length, `${id}: ${teaser}`).toBeLessThanOrEqual(TEASER_MAX);
    }
  });

  it("states a finding rather than selling the click", () => {
    // A teaser that says "see", "find out" or "explore" is an invitation, and the
    // chip is already the invitation. The second line has to carry the answer.
    for (const { id, result } of results) {
      expect(storyTeaser(id, result), id).not.toMatch(
        /\b(see|explore|discover|find out|check out|take a look)\b/i,
      );
    }
  });

  it("measures the pickier volume drop against the shipped watch log", () => {
    // The fixture above proves the rule; this proves the number a reader sees.
    // The payload runs to July of its newest year, so first-to-newest on raw
    // counts is a figure the calendar produced, not the watching.
    const perYear = new Map<number, number>();
    for (const w of all) {
      const y = w.d.getUTCFullYear();
      perYear.set(y, (perYear.get(y) ?? 0) + 1);
    }
    const years = [...perYear.keys()].sort((x, y) => x - y);
    const firstYear = years[0];
    const newest = years[years.length - 1];
    const lastComplete = years[years.length - 2];
    const honest = Math.round(
      (100 * (perYear.get(firstYear)! - perYear.get(lastComplete)!)) / perYear.get(firstYear)!,
    );
    const artifact = Math.round(
      (100 * (perYear.get(firstYear)! - perYear.get(newest)!)) / perYear.get(firstYear)!,
    );
    expect(honest, "the two figures must differ or this proves nothing").not.toBe(artifact);

    const result = results.find((r) => r.id === "getting-pickier")!.result;
    expect(result.teaser).toBe(
      `${honest}% fewer watches in ${lastComplete} than in ${firstYear}`,
    );
    expect(result.teaser).not.toContain(String(newest));
    expect(result.teaser).not.toContain(String(artifact));
  });

  it("tells the double-feature reader that the peak day was flown", () => {
    // The note is conditional on the peak actually being a travel day, so this
    // asserts the condition holds for the shipped log as well as the wording.
    const result = results.find((r) => r.id === "binges")!.result;
    const peakDate = result.headline.match(/on (.+)$/)![1];
    const iso = new Date(peakDate + " UTC").toISOString().slice(0, 10);
    expect(TRAVEL_DAYS[iso], `${iso} is the peak day and is not recorded as a flight`).toBe(
      "depart",
    );
    expect(result.notes?.spiral).toContain("an outbound flight");
  });

  it("quotes no figure the story's own annotations do not carry", () => {
    // The guard against the two drifting apart. Every number on the chip has to
    // appear in the headline, subtext or chart notes computed in the same pass,
    // so a teaser cannot be edited into disagreeing with the chart it points at.
    for (const { id, result } of results) {
      const annotated = figures(
        [result.headline, result.subtext ?? "", ...Object.values(result.notes ?? {})].join(" "),
      );
      for (const n of figures(storyTeaser(id, result)!)) {
        expect(annotated, `${id} teaser quotes ${n}, which no annotation states`).toContain(n);
      }
    }
  });
});
