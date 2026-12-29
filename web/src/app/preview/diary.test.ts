import { describe, expect, it } from "vitest";
import { buildDiary } from "./diary";

const film = (tmdb_id: number) => ({
  tmdb_id, title: String(tmdb_id), year: 2000, genres: [tmdb_id === 1 ? "Horror" : "Drama"],
  poster: null, slice: null,
});
const films = Array.from({ length: 7 }, (_, i) => film(i + 1));
const watch = (tmdb_id: number, date: string, rating: number | null = 70) => ({ tmdb_id, date, rating });

describe("film diary", () => {
  it("counts unrated watches, separates remakes and breaks cutoff ties by earliest log then ID", () => {
    const films = [1, 2, 3, 4].map(id => ({ ...film(id), title: "Remake", year: 2000 + id }));
    const watches = [
      watch(4, "2023-02-01"), watch(3, "2023-02-01"), watch(1, "2023-01-01", null),
      watch(2, "2024-04-01", 80), watch(2, "2023-03-01", null), watch(2, "2024-05-01", 90),
    ];
    const { mostWatched, cutoffTie, filmCount, years, watches: ordered } = buildDiary({ films, watches });
    expect(filmCount).toBe(4);
    expect(years).toEqual([{ year: 2023, count: 4 }, { year: 2024, count: 2 }]);
    expect(ordered.map(w => w.film.tmdb_id)).toEqual([1, 4, 3, 2, 2, 2]);
    expect(mostWatched.map(row => row.film.year)).toEqual([2002, 2001, 2003]);
    expect(mostWatched[0].ratings.map(w => [w.date, w.rating])).toEqual([
      ["2023-03-01", null], ["2024-04-01", 80], ["2024-05-01", 90],
    ]);
    expect(mostWatched.map(row => row.average)).toEqual([85, null, 70]);
    expect(cutoffTie).toBe(true);
  });

  it("keeps an unfinished October out of the comparison until the log reaches month end", () => {
    const october = (year: number, id: number, days = 6) =>
      Array.from({ length: days }, (_, i) => watch(id, year + "-10-" + String(i + 1).padStart(2, "0")));
    const log = [
      watch(1, "2021-03-01"), ...october(2021, 1), ...october(2022, 1, 20), ...october(2023, 2), ...october(2024, 1),
    ];
    const before = buildDiary({ films, watches: log });
    expect(before.months.map(p => p.october.horror)).toEqual([6, 20, 0]);
    const after = buildDiary({ films, watches: [...log, watch(2, "2024-11-01")] });
    expect(after.months.map(p => p.october.horror)).toEqual([6, 20, 0, 6]);
    expect(after.overall).toMatchObject({ october: { horror: 32, total: 38 }, other: { horror: 1, total: 2 } });
  });

  it("breaks ties by rated watches then ID and never gives a film two roles", () => {
    const series = (id: number, ratings: (number | null)[]) =>
      ratings.map((rating, i) => watch(id, "2021-01-0" + (i + 1), rating));
    const watches = [
      ...series(3, [50, 70, 70, 80]), ...series(2, [50, 90, 70, 80]),
      ...series(1, [50, 70, null, 80]), ...series(4, [70, null, 70]),
    ];
    const { histories } = buildDiary({ films, watches: watches.reverse() });
    expect(histories.map(h => h.film.tmdb_id)).toEqual([2]);
    expect(histories[0].ratings.map(r => r.rating)).toEqual([50, 90, 70, 80]);
  });

  it("keeps all seven watches on a busy day and groups five stars by film even after a lower score", () => {
    const watches = [
      watch(2, "2024-09-30"),
      ...films.map(f => watch(f.tmdb_id, "2024-10-06", f.tmdb_id === 1 ? 100 : null)),
      watch(1, "2024-10-07", 100), watch(1, "2024-10-31", 80),
    ];
    const diary = buildDiary({ films, watches });
    expect(diary.months[0].days[5]).toHaveLength(7);
    expect(diary.months[0].activeDays).toBe(3);
    expect(diary.fives.map(g => g.count)).toEqual([2]);
  });
});
