import { FOUR_FAVS, isFav } from "@/lib/fourFavs";
import { filmHearts } from "@/lib/likedChart";
import { mean } from "@/lib/statsChart";
import type { Film, Watch } from "@/lib/types";

export type Title = Pick<Film, "tmdb_id" | "title" | "year" | "poster" | "slice">;
type Log = { films: (Title & Pick<Film, "genres" | "director">)[]; watches: Watch[] };
type Tally = { horror: number; total: number };
type Screening = { film: Title; horror: boolean; date: string; rating: number | null };
export type Month = { year: number; days: Screening[][]; activeDays: number; october: Tally; other: Tally };

export function ratingLabel(rating: number | null) {
  if (rating == null) return "Unrated";
  return (rating === 10 ? "½" : String(rating / 20).replace(".5", "½")) + " ★";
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

function history(film: Title, ratings: Screening[]) {
  const scores = ratings.flatMap(w => w.rating ?? []);
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  // A climb followed by a fall can span a star even when the endpoints don't.
  const change = high - low >= 20 ? Math.sign(scores.indexOf(high) - scores.indexOf(low)) : 0;
  return { film, ratings, change, average: scores.length ? mean(scores) : null };
}

type History = ReturnType<typeof history>;

export function drawFilms(ranked: History[], random: () => number) {
  const cutoff = ranked[2]?.ratings.length;
  const tied = cutoff != null && ranked[3]?.ratings.length === cutoff;
  const fixed = tied ? ranked.filter(row => row.ratings.length > cutoff) : ranked.slice(0, 3);
  const most = [...fixed];
  if (tied) {
    const ties = ranked.filter(row => row.ratings.length === cutoff);
    while (most.length < 3) most.push(...ties.splice(Math.floor(random() * ties.length), 1));
  }

  const pool = ranked.filter(row => row.change && !most.includes(row));
  const changed: History[] = [];
  function pick(options: History[]) {
    if (!options.length) return;
    const row = options[Math.floor(random() * options.length)];
    changed.push(row);
    pool.splice(pool.indexOf(row), 1);
  }
  pick(pool.filter(row => row.change > 0));
  pick(pool.filter(row => row.change < 0));
  while (changed.length < 3 && pool.length) pick(pool);
  return { most, fixed: fixed.length, changed };
}

export type RatedFilm = { film: Title; rating: number | null; heart: boolean | null; count: number };

function byDirector(entries: Map<string, RatedFilm[]>) {
  const eligible = [...entries].filter(([, films]) => films.length >= 4);
  // Directors with exactly the same logged films share a row.
  const groups = Map.groupBy(eligible, ([, films]) => films.map(row => row.film.tmdb_id).join(","));
  return Array.from(groups.values(), group => {
    const name = group.map(([director]) => director).join(" & ");
    const films = group[0][1];
    const scores = films.flatMap(f => f.rating ?? []);
    return { name, films, average: scores.length ? mean(scores) : null };
  }).sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name));
}

export function buildDiary(data: Log) {
  const films = new Map(data.films.map(({ genres, director, ...film }) =>
    [film.tmdb_id, { film, director, horror: genres.includes("Horror") }] as const));
  const ordered = data.watches.toSorted((a, b) => a.date.localeCompare(b.date));
  const watches = ordered.map(({ tmdb_id, date, rating }) => {
    const { film, horror } = films.get(tmdb_id)!;
    return { film, horror, date, rating };
  });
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

  const favorites = FOUR_FAVS.flatMap(({ tmdb_id }) => {
    const film = films.get(tmdb_id)?.film;
    const rows = film && log.get(film);
    return rows ? [history(film, rows)] : [];
  });
  const ranked = [...log].filter(([film, rows]) => !isFav(film.tmdb_id) && rows.length > 1)
    .map(([film, rows]) => history(film, rows))
    .sort((a, b) => b.ratings.length - a.ratings.length || a.film.title.localeCompare(b.film.title) || a.film.tmdb_id - b.film.tmdb_id);

  const hearts = filmHearts(ordered);
  const credits = new Map<string, RatedFilm[]>();
  const latest = Array.from(log, ([film, rows]) => {
    const rating = rows.findLast(w => w.rating != null)?.rating ?? null;
    const entry = { film, rating, heart: hearts.get(film.tmdb_id) ?? null, count: rows.length };
    for (const name of films.get(film.tmdb_id)?.director?.split(", ") ?? []) {
      if (!credits.has(name)) credits.set(name, []);
      credits.get(name)!.push(entry);
    }
    return entry;
  });
  const ratings = [...Map.groupBy(latest, f => f.rating)]
    .sort(([a], [b]) => (b ?? -1) - (a ?? -1))
    .map(([rating, films]) => ({
      rating, films, liked: films.filter(f => f.heart).length, unknown: films.filter(f => f.heart == null).length,
    }));

  return {
    favorites, ranked, startYear, endYear, ratings, directors: byDirector(credits),
    watches, filmCount: log.size, years: Array.from(byYear, ([year, rows]) => ({ year, count: rows.length })),
    months, overall: months.length ? summarize(months) : null,
  };
}

export type Diary = ReturnType<typeof buildDiary>;
