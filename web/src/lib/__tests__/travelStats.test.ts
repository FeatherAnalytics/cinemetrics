import { describe, expect, it } from "vitest";
import dataset from "../../../public/data/cinemetrics.json";
import { computeTravelStats, signedLabel, TRIP_GAP_DAYS } from "../travelStats";
import { TRAVEL_DAYS } from "../travel";
import type { Dataset } from "../types";

const data = dataset as unknown as Dataset;
const s = computeTravelStats(data);

/** The ordinary side rebuilt from the payload, independently of `computeTravelStats`. */
const ordinaryDates = new Set(
  data.watches.filter((w) => !TRAVEL_DAYS[w.date]).map((w) => w.date),
);
const ordinaryRatings = data.watches
  .filter((w) => !TRAVEL_DAYS[w.date] && w.rating != null)
  .map((w) => w.rating as number);

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const travelWatches = data.watches.filter((w) => TRAVEL_DAYS[w.date]);

/**
 * Every expectation is recomputed from the payload or from `TRAVEL_DAYS`. A
 * nightly job appends to this log, so a literal here fails on the next watch.
 */
describe("the travel split against the shipped watch log", () => {
  it("counts every recorded travel day and the watches on it", () => {
    expect(s.travel.days).toBe(Object.keys(TRAVEL_DAYS).length);
    expect(s.travel.watches).toBe(travelWatches.length);
  });

  it("puts every other viewing day on the ordinary side, and none twice", () => {
    // The slip this catches is comparing the flights against the WHOLE log, which
    // would leave the travel days on both sides of every ratio.
    //
    // EXHAUSTIVE: the two sides account for every viewing day and every watch.
    expect(s.travel.days + s.ordinary.days).toBe(new Set(data.watches.map((w) => w.date)).size);
    expect(s.travel.watches + s.ordinary.watches).toBe(data.watches.length);
    // DISJOINT, recomputed from `TRAVEL_DAYS` rather than inferred from the sums
    // above. A split that counted the travel days on both sides would still add
    // up if the travel side were then dropped from the total; this would not.
    expect(s.ordinary.days).toBe(ordinaryDates.size);
    expect(s.ordinary.watches).toBe(data.watches.filter((w) => !TRAVEL_DAYS[w.date]).length);
    for (const d of s.days) expect(ordinaryDates.has(d.date), d.date).toBe(false);
  });

  it("divides each side by its own days", () => {
    expect(s.travel.filmsPerDay).toBeCloseTo(s.travel.watches / s.travel.days, 10);
    expect(s.ordinary.filmsPerDay).toBeCloseTo(s.ordinary.watches / s.ordinary.days, 10);
    expect(s.filmsPerDayRatio).toBeCloseTo(s.travel.filmsPerDay / s.ordinary.filmsPerDay, 10);
  });

  it("counts multi-film days on each side", () => {
    expect(s.travel.multiFilmDays).toBe(s.days.filter((d) => d.films.length > 1).length);
    const ordinaryCounts = new Map<string, number>();
    for (const w of data.watches) {
      if (TRAVEL_DAYS[w.date]) continue;
      ordinaryCounts.set(w.date, (ordinaryCounts.get(w.date) ?? 0) + 1);
    }
    expect(s.ordinary.multiFilmDays).toBe(
      [...ordinaryCounts.values()].filter((n) => n > 1).length,
    );
    expect(s.ordinary.multiFilmShare).toBeCloseTo(s.ordinary.multiFilmDays / s.ordinary.days, 10);
    expect(s.multiFilmRatio).toBeCloseTo(s.travel.multiFilmShare / s.ordinary.multiFilmShare, 10);
  });
});

describe("the rating gap", () => {
  it("takes each mean over its own side of the split", () => {
    expect(s.travel.meanRating).toBeCloseTo(
      mean(travelWatches.filter((w) => w.rating != null).map((w) => w.rating as number)),
      10,
    );
    expect(s.ordinary.meanRating).toBeCloseTo(mean(ordinaryRatings), 10);
  });

  it("calls the gap noise exactly when its 95% interval spans zero", () => {
    expect(s.ratingDiff).toBeCloseTo(s.travel.meanRating - s.ordinary.meanRating, 10);
    expect(s.ratingDiffSe).toBeCloseTo(Math.hypot(s.travel.seRating, s.ordinary.seRating), 10);
    expect((s.ratingDiffCi[0] + s.ratingDiffCi[1]) / 2).toBeCloseTo(s.ratingDiff, 10);
    expect(s.ratingDiffCi[1] - s.ratingDiffCi[0]).toBeCloseTo(2 * 1.96 * s.ratingDiffSe, 10);
    expect(s.ratingGapIsNoise).toBe(s.ratingDiffCi[0] <= 0 && s.ratingDiffCi[1] >= 0);
  });

  it("labels the gap with a true minus sign, not a hyphen", () => {
    expect(signedLabel(-1.5707)).toBe("−1.6");
    expect(signedLabel(0)).toBe("0.0");
    expect(signedLabel(2.25)).toBe("+2.3");
  });

});

describe("the days and trips the prototypes name", () => {
  it("keeps the ten days in date order with the leg each was recorded on", () => {
    expect(s.days.map((d) => d.date)).toEqual(Object.keys(TRAVEL_DAYS).sort());
    for (const d of s.days) expect(d.leg, d.date).toBe(TRAVEL_DAYS[d.date]);
  });

  it("names every film it draws", () => {
    // The placeholder branch. A watch whose film is missing from `films` is a
    // broken export, and the page should say `#12345` rather than draw a nameless
    // cell, so nothing here should be reaching that branch today.
    for (const d of s.days) {
      for (const f of d.films) expect(f.title, d.date).not.toMatch(/^#\d+$/);
    }
  });

  it("groups the ten days into four trips", () => {
    expect(s.trips.map((t) => t.label)).toEqual([
      "September 2019",
      "October 2019",
      "December 2021",
      "October 2023",
    ]);
    expect(s.trips.map((t) => t.days.length)).toEqual([3, 3, 2, 2]);
    expect(s.trips.reduce((a, t) => a + t.watches, 0)).toBe(s.travel.watches);
  });

  it("splits the trips on a gap no threshold from 8 to 18 days would move", () => {
    // Asserts the MARGIN rather than trusting the comment on TRIP_GAP_DAYS. If the
    // widest within-trip gap ever meets the narrowest between-trip gap, the
    // threshold has become a fitted value and needs a real rule instead.
    const gaps = (ds: string[]) =>
      ds.slice(1).map((d, i) => (Date.parse(d) - Date.parse(ds[i])) / 86_400_000);
    const within = s.trips.flatMap((t) => gaps(t.days.map((d) => d.date)));
    const between = s.trips
      .slice(1)
      .map(
        (t, i) =>
          (Date.parse(t.days[0].date) -
            Date.parse(s.trips[i].days[s.trips[i].days.length - 1].date)) /
          86_400_000,
      );
    expect(Math.max(...within)).toBeLessThan(TRIP_GAP_DAYS);
    expect(Math.min(...between)).toBeGreaterThan(TRIP_GAP_DAYS);
  });
});

describe("the rating ramp domain", () => {
  it("spans the whole library, not only the travel watches", () => {
    const all = data.watches.map((w) => w.rating).filter((r): r is number => r != null);
    expect(s.ratingDomain).toEqual([Math.min(...all), Math.max(...all)]);
  });
});
