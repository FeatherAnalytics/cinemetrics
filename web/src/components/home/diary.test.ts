import { describe, expect, it } from "vitest";
import { calendarMonths } from "@/components/spooktober/months";
import { FOUR_FAVS } from "@/lib/fourFavs";
import { busiestWindow, buildDiary, drawDirectors, drawFilms, runtimeFigure } from "./diary";

const film = (tmdb_id: number) => ({
  tmdb_id, title: String(tmdb_id), year: 2000, genres: [tmdb_id === 1 ? "Horror" : "Drama"],
  poster: null, slice: null, director: null, runtime: null,
});
const films = Array.from({ length: 7 }, (_, i) => film(i + 1));
const watch = (tmdb_id: number, date: string, rating: number | null = 70) => ({
  tmdb_id, date, rating, stars: rating == null ? null : rating / 20, rewatch: false, returned: false, liked: null,
});

describe("film diary", () => {
  it("rounds runtime before splitting days and hours", () => {
    expect(runtimeFigure(60)).toEqual({ value: 1, label: "hour" });
    expect(runtimeFigure(24 * 60 - 1)).toEqual({ value: 1, label: "day" });
    expect(runtimeFigure(49 * 60)).toEqual({ value: 2, label: "days, 1 hour" });
  });

  it("counts runtime and half-star ratings independently on every watch", () => {
    const diary = buildDiary({
      films: [{ ...film(1), runtime: 90 }, film(2)],
      watches: [watch(1, "2025-01-01", 10), watch(1, "2025-01-02", null), watch(2, "2025-01-03", 100)],
    });
    expect(diary.runtimeMinutes).toBe(180);
    expect(diary.missingRuntimes).toBe(1);
    expect(diary.ratingCounts).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it("counts same-day rewatches and excludes the next window’s first day", () => {
    const times = [0, 0, 29, 30, 59, 59].map(day => day * 86_400_000);
    expect(busiestWindow(times)).toEqual({ best: 0, count: 3 });
  });

  it("counts unrated watches, separates remakes and draws only from ties at the cutoff", () => {
    const films = [1, 2, 3, 4].map(id => ({ ...film(id), title: "Remake", year: 2000 + id }));
    const watches = [
      watch(4, "2023-02-01"), watch(3, "2023-02-01"), watch(1, "2023-01-01", null),
      watch(4, "2023-02-02"), watch(3, "2023-02-02"), watch(1, "2023-01-02", null),
      watch(2, "2024-04-01", 80), watch(2, "2023-03-01", null), watch(2, "2024-05-01", 90),
    ];
    const { ranked, filmCount, years, watches: ordered } = buildDiary({ films, watches });
    const { most } = drawFilms(ranked, () => 0);
    expect(filmCount).toBe(4);
    expect(years).toEqual([{ year: 2023, count: 7 }, { year: 2024, count: 2 }]);
    expect(ordered.map(w => w.film.tmdb_id)).toEqual([1, 1, 4, 3, 4, 3, 2, 2, 2]);
    expect(most.map(row => row.film.year)).toEqual([2002, 2001, 2003]);
    expect(most[0].ratings.map(w => [w.date, w.rating])).toEqual([
      ["2023-03-01", null], ["2024-04-01", 80], ["2024-05-01", 90],
    ]);
    expect(most.map(row => row.average)).toEqual([85, null, 70]);
    expect(drawFilms(ranked, () => .99).most.map(row => row.film.year)).toEqual([2002, 2004, 2003]);
  });

  it("keeps an unfinished October out of the comparison until the log reaches month end", () => {
    const october = (year: number, id: number, days = 6) =>
      Array.from({ length: days }, (_, i) => watch(id, year + "-10-" + String(i + 1).padStart(2, "0")));
    const log = [
      watch(1, "2021-03-01"), ...october(2021, 1), ...october(2022, 1, 20), ...october(2023, 2), ...october(2024, 1),
    ];
    const calendar = (rows: typeof log) => calendarMonths(rows.map(w => ({ ...w, film: film(w.tmdb_id) })));
    const before = calendar(log);
    expect(before.months.map(p => p.october.horror)).toEqual([6, 20, 0]);
    const after = calendar([...log, watch(2, "2024-11-01")]);
    expect(after.months.map(p => p.october.horror)).toEqual([6, 20, 0, 6]);
    expect(after.overall).toMatchObject({ october: { horror: 32, total: 38 }, other: { horror: 1, total: 2 } });
  });

  it("reserves favorites in profile order and samples full-star changes in both directions without repeats", () => {
    const series = (id: number, ratings: number[]) =>
      ratings.map((rating, i) => watch(id, "2021-01-0" + (i + 1), rating));
    const favorites = FOUR_FAVS.slice(0, 2).map(f => film(f.tmdb_id));
    const watches = [
      ...favorites.flatMap(f => series(f.tmdb_id, [80, 70, 50, 60, 80])),
      ...series(1, [50, 60, 80, 90]), ...series(2, [90, 90, 90, 90]),
      ...series(3, [60, 60, 80]), ...series(4, [80, 90, 70]),
      ...series(5, [50, 70]), ...series(6, [70, 80]), ...series(7, [60, 100]),
    ];
    const diary = buildDiary({ films: [...films, ...favorites], watches: watches.reverse() });
    expect(diary.favorites.map(r => r.film.tmdb_id)).toEqual(favorites.map(f => f.tmdb_id));
    const { most, changed } = drawFilms(diary.ranked, () => 0);
    expect(most.map(row => row.film.tmdb_id)).toEqual([1, 2, 3]);
    expect(changed.map(row => row.film.tmdb_id)).toEqual([5, 4, 7]);
    expect(drawFilms(diary.ranked, () => .99).changed.map(row => row.film.tmdb_id)).toEqual([7, 5, 3]);
  });

  it("keeps outright leaders in both groups and samples only ties at each cutoff", () => {
    const row = (name: string, average: number, count: number) => ({
      name, average, films: Array.from({ length: count }, (_, id) => ({
        film: film(id), rating: average, count: 8, heart: null,
      })),
    });
    const directors = [row("Short", 100, 2), row("A", 90, 8), row("B", 85, 4),
      row("C", 80, 4), row("D", 80, 4), row("E", 70, 7), row("F", 70, 4)];
    for (const [random, high, watched] of [
      [0, ["A", "B", "C"], ["A", "E", "D"]],
      [.99, ["A", "B", "D"], ["A", "E", "F"]],
    ] as const) {
      const groups = drawDirectors(directors, () => random);
      expect(groups.rated.rows.map(d => d.name)).toEqual(high);
      expect(groups.watched.rows.map(d => d.name)).toEqual(watched);
    }
  });

  it("counts films once by latest rating and known heart and combines identical director credits", () => {
    const log = [
      { ...watch(1, "2020-03-05", 90), liked: true }, { ...watch(1, "2019-03-06", 40), liked: false },
      watch(2, "2020-03-06", 90), { ...watch(3, "2020-03-07", 90), liked: false },
      watch(4, "2020-03-08", 70), watch(4, "2020-03-09", null),
    ];
    const { directors } = buildDiary({
      films: films.map(f => ({ ...f, director: "One, Two" })), watches: log,
    });
    expect(directors[0].films.map(f => [f.rating, f.heart])).toEqual([[90, true], [90, null], [90, false], [70, null]]);
    expect(directors).toMatchObject([{ name: "One & Two", average: 85 }]);
  });

  it("keeps all seven watches on a busy day and shrinks a sparse selection", () => {
    const watches = [
      watch(2, "2024-09-30"),
      ...films.map(f => watch(f.tmdb_id, "2024-10-06", f.tmdb_id === 1 ? 100 : null)),
      watch(1, "2024-10-07", 100), watch(1, "2024-10-31", 80),
    ];
    const diary = buildDiary({ films, watches });
    const { months } = calendarMonths(watches.map(w => ({ ...w, film: film(w.tmdb_id) })));
    expect(months[0].days[5]).toHaveLength(7);
    expect(months[0].activeDays).toBe(3);
    const { most, changed } = drawFilms(diary.ranked, () => 0);
    expect(most.map(r => r.film.tmdb_id)).toEqual([1, 2]);
    expect(changed).toEqual([]);
  });
});
