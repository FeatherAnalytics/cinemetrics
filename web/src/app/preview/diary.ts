import { fmt1 } from "@/lib/format";
import { mean } from "@/lib/statsChart";
import type { Film, Watch } from "@/lib/types";

export type Title = Pick<Film, "tmdb_id" | "title" | "year" | "poster" | "slice">;
type Entry = Pick<Watch, "tmdb_id" | "date" | "rating">;
type Log = { films: (Title & Pick<Film, "genres">)[]; watches: Entry[] };
type Tally = { horror: number; total: number };
type Screening = { film: Title; horror: boolean; date: string; rating: number | null };
export type Month = { year: number; days: Screening[][]; activeDays: number; october: Tally; other: Tally };

export function ratingLabel(rating: number | null) {
  return rating == null ? "Unrated" : fmt1(rating) + "/100";
}

function tally(rows: Screening[]): Tally {
  return { horror: rows.filter(w => w.horror).length, total: rows.length };
}

function summarize(rows: Month[]) {
  function sum(key: "october" | "other") {
    return rows.reduce((acc, row) => ({
      horror: acc.horror + row[key].horror, total: acc.total + row[key].total,
    }), { horror: 0, total: 0 });
  }
  return { october: sum("october"), other: sum("other") };
}

function filmHistories(log: Map<Title, Screening[]>) {
  const candidates = Array.from(log, ([film, ratings]) => {
    const scores = ratings.flatMap(r => r.rating == null ? [] : [r.rating]);
    const first = scores[0];
    const last = scores[scores.length - 1];
    const peak = Math.max(...scores.slice(1, -1));
    return {
      film, ratings, n: scores.length,
      rise: last - first,
      fall: first - last,
      reversal: peak > first ? peak - last : 0,
      steady: scores.every(score => score === first) ? scores.length : 0,
    };
  }).filter(c => c.n >= 3);

  // Resolve ties before moving to the next role so a film appears only once.
  return (["rise", "fall", "reversal", "steady"] as const).flatMap(role => {
    candidates.sort((a, b) => b[role] - a[role] || b.n - a.n || a.film.tmdb_id - b.film.tmdb_id);
    const pick = candidates[0];
    if (!pick || pick[role] <= 0) return [];
    candidates.shift();
    const { film, ratings } = pick;
    return [{ film, ratings }];
  });
}

export function buildDiary(data: Log) {
  const films = new Map(data.films.map(({ genres, ...film }) =>
    [film.tmdb_id, { film, horror: genres.includes("Horror") }] as const));
  const watches = data.watches.map(({ tmdb_id, date, rating }) => ({
    ...films.get(tmdb_id)!, date, rating,
  })).sort((a, b) => a.date.localeCompare(b.date));
  const log = Map.groupBy(watches, w => w.film);
  const byYear = Map.groupBy(watches, w => Number(w.date.slice(0, 4)));

  // Use the diary's coverage, independent of the visitor's clock or time zone.
  const months: Month[] = [];
  const start = watches[0]?.date ?? "";
  const end = watches.at(-1)?.date ?? "";
  const startYear = Number(start.slice(0, 4));
  const endYear = Number(end.slice(0, 4));
  for (let year = startYear; year + "-10-31" <= end; year++) {
    if (start > year + "-10-01") continue;
    const days: Screening[][] = Array.from({ length: 31 }, () => []);
    const other: Screening[] = [];
    for (const w of byYear.get(year) ?? []) {
      if (w.date.slice(5, 7) === "10") days[Number(w.date.slice(8)) - 1].push(w);
      else other.push(w);
    }
    months.push({
      year, days, activeDays: days.filter(d => d.length).length,
      october: tally(days.flat()), other: tally(other),
    });
  }

  const fives = Array.from(log, ([film, rows]) => ({
    film, count: rows.filter(r => r.rating === 100).length,
  })).filter(g => g.count > 0);

  const ranked = [...log].sort(([a, left], [b, right]) =>
    right.length - left.length || left[0].date.localeCompare(right[0].date) || a.tmdb_id - b.tmdb_id);
  const mostWatched = ranked.slice(0, 3).map(([film, ratings]) => {
    const scores = ratings.flatMap(w => w.rating ?? []);
    return { film, ratings, average: scores.length ? mean(scores) : null };
  });
  const cutoffTie = ranked.length > 3 && ranked[2][1].length === ranked[3][1].length;

  return {
    mostWatched, cutoffTie, startYear, endYear,
    watches, filmCount: log.size, years: Array.from(byYear, ([year, rows]) => ({ year, count: rows.length })),
    months, overall: months.length ? summarize(months) : null,
    histories: filmHistories(log), fives,
  };
}

export type Diary = ReturnType<typeof buildDiary>;
