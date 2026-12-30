import { FOUR_FAVS, isFav } from "@/lib/fourFavs";
import { filmHearts } from "@/lib/likedChart";
import { mean } from "@/lib/statsChart";
import type { Film, Watch } from "@/lib/types";

export type Title = Pick<Film, "tmdb_id" | "title" | "year" | "poster" | "slice">;
type Log = { films: (Title & Pick<Film, "director" | "runtime">)[]; watches: Watch[] };
type Screening = { film: Title; date: string; rating: number | null };

export const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

export function ratingLabel(rating: number | null) {
  if (rating == null) return "Unrated";
  return (rating === 10 ? "½" : String(rating / 20).replace(".5", "½")) + " ★";
}

export function runtimeFigure(minutes: number) {
  const totalHours = Math.round(minutes / 60);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const hourUnit = hours === 1 ? "hour" : "hours";
  if (!days) return { value: hours, label: hourUnit };
  const dayUnit = days === 1 ? "day" : "days";
  return { value: days, label: hours ? `${dayUnit}, ${hours} ${hourUnit}` : dayUnit };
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

function topThree<T>(ranked: T[], score: (row: T) => number, random: () => number) {
  const rows = ranked.slice(0, 3);
  if (ranked.length <= 3 || score(ranked[2]) !== score(ranked[3])) return { rows, fixed: rows.length };
  const cutoff = score(ranked[2]);
  const fixed = rows.findIndex(row => score(row) === cutoff);
  const ties = ranked.filter(row => score(row) === cutoff);
  rows.length = fixed;
  while (rows.length < 3) rows.push(...ties.splice(Math.floor(random() * ties.length), 1));
  return { rows, fixed };
}

export function drawFilms(ranked: History[], random: () => number) {
  const { rows: most, fixed } = topThree(ranked, row => row.ratings.length, random);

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
  return { most, fixed, changed };
}

export type RatedFilm = { film: Title; rating: number | null; heart: boolean | null; count: number };

function byDirector(entries: Map<string, RatedFilm[]>) {
  // Directors with exactly the same logged films share a row.
  const groups = Map.groupBy(entries, ([, films]) => films.map(row => row.film.tmdb_id).join(","));
  return Array.from(groups.values(), group => {
    const name = group.map(([director]) => director).join(" & ");
    const films = group[0][1];
    const scores = films.flatMap(f => f.rating ?? []);
    return { name, films, average: scores.length ? mean(scores) : null };
  }).sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name));
}

export function drawDirectors(directors: ReturnType<typeof byDirector>, random: () => number) {
  const rated = topThree(directors.filter(d => d.films.length >= 4 && d.average != null), d => d.average!, random);
  // A director already shown for their rating loses a tie on film count, but keeps a place they win outright.
  const filmCount = (d: (typeof directors)[number]) => d.films.length - (rated.rows.includes(d) ? .5 : 0);
  const watched = topThree([...directors].sort((a, b) => filmCount(b) - filmCount(a)), filmCount, random);
  return { rated, watched };
}

export function busiestWindow(times: number[]) {
  // Equal-sized clusters favor the earliest window in the diary.
  let best = 0, count = 0, left = 0;
  for (let right = 0; right < times.length; right++) {
    while (times[right] - times[left] >= 30 * 86_400_000) left++;
    if (right - left + 1 > count) {
      best = left;
      count = right - left + 1;
    }
  }
  return { best, count };
}

export function buildDiary(data: Log) {
  const films = new Map(data.films.map(({ tmdb_id, title, year, poster, slice, director, runtime }) =>
    [tmdb_id, { film: { tmdb_id, title, year, poster, slice }, director, runtime }] as const));
  const ordered = data.watches.toSorted((a, b) => a.date.localeCompare(b.date));
  let runtimeMinutes = 0, missingRuntimes = 0;
  const ratingCounts = Array<number>(10).fill(0);
  const watches = ordered.map(({ tmdb_id, date, rating }) => {
    const { film, runtime } = films.get(tmdb_id)!;
    if (runtime == null) missingRuntimes++;
    else runtimeMinutes += runtime;
    if (rating != null) {
      const bin = Math.round(rating / 10) - 1;
      if (bin >= 0 && bin < ratingCounts.length) ratingCounts[bin]++;
    }
    return { film, date, rating };
  });
  const log = Map.groupBy(watches, w => w.film);
  const byYear = Map.groupBy(watches, w => Number(w.date.slice(0, 4)));

  const years = Array.from(byYear, ([year, rows]) => ({ year, count: rows.length }));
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
  for (const [film, rows] of log) {
    const rating = rows.findLast(w => w.rating != null)?.rating ?? null;
    const entry = { film, rating, heart: hearts.get(film.tmdb_id) ?? null, count: rows.length };
    for (const name of films.get(film.tmdb_id)?.director?.split(", ") ?? []) {
      if (!credits.has(name)) credits.set(name, []);
      credits.get(name)!.push(entry);
    }
  }

  return {
    favorites, ranked, startYear: years[0]?.year ?? 0, endYear: years.at(-1)?.year ?? 0, directors: byDirector(credits),
    watches, filmCount: log.size, years, runtimeMinutes, missingRuntimes, ratingCounts,
  };
}

export type Diary = ReturnType<typeof buildDiary>;
