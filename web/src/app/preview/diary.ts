import type { Film, Watch } from "@/lib/types";

export type Title = Pick<Film, "tmdb_id" | "title" | "year" | "poster" | "slice">;
type Entry = Pick<Watch, "tmdb_id" | "date" | "rating">;
type Log = { films: (Title & Pick<Film, "genres">)[]; watches: Entry[] };
type Tally = { horror: number; total: number };
export type Period = { start: number; end: number; october: Tally; other: Tally };
type Screening = { film: Title; horror: boolean; date: string; rating: number | null };
export type Month = { year: number; days: Screening[][]; activeDays: number; october: Tally };

function tally(rows: Screening[]): Tally {
  return { horror: rows.filter(w => w.horror).length, total: rows.length };
}

function summarize(rows: Period[]): Period {
  function sum(key: "october" | "other") {
    return rows.reduce((acc, row) => ({
      horror: acc.horror + row[key].horror, total: acc.total + row[key].total,
    }), { horror: 0, total: 0 });
  }
  return { start: rows[0].start, end: rows[rows.length - 1].end, october: sum("october"), other: sum("other") };
}

function strong({ october }: Period) {
  return october.total > 0 && october.horror * 2 >= october.total;
}

function octoberHeadline(periods: Period[], months: Month[]) {
  const [latest, prior, earlier] = periods.slice(-3).reverse();
  const neutral = "October at the movies.";
  if (!latest || latest.october.total < 5) return neutral;
  if (!prior || prior.october.total < 5) {
    return strong(latest) && latest.start < latest.end ? "October is horror season." : neutral;
  }
  if (strong(latest)) {
    return earlier && strong(earlier) && earlier.october.total >= 5
      ? "October horror is back." : "More horror in October.";
  }
  // A few watches on one weekend can't support a month-long habit.
  const busy = months.some(m => m.year >= prior.start && m.year <= prior.end &&
    m.days.filter(day => day.some(w => w.horror)).length >= 16);
  return strong(prior) && busy ? "I used to watch horror all October." : neutral;
}

function filmHistories(log: Map<Title, Screening[]>) {
  const candidates = Array.from(log, ([film, ratings]) => {
    const scores = ratings.flatMap(r => r.rating == null ? [] : [r.rating]);
    const first = scores[0];
    const last = scores[scores.length - 1];
    const peak = Math.max(...scores.slice(1, -1));
    return {
      film, ratings, n: scores.length, first, last, peak,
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
    const { film, ratings, first, last, peak, n } = pick;
    return [{ film, ratings, first, last, peak, ratedCount: n, role }];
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
  const periods: Period[] = [];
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
    const october = tally(days.flat());
    months.push({ year, days, activeDays: days.filter(d => d.length).length, october });
    const row = { start: year, end: year, october, other: tally(other) };
    const last = periods[periods.length - 1];
    // Match Spooktober's half-horror boundary, without bridging an empty October.
    if (last?.october.total && october.total && strong(last) === strong(row)) {
      periods[periods.length - 1] = summarize([last, row]);
    } else periods.push(row);
  }

  const fives = Array.from(log, ([film, rows]) => ({
    film, count: rows.filter(r => r.rating === 100).length,
  })).filter(g => g.count > 0);

  const ranked = [...log].sort(([a, left], [b, right]) =>
    right.length - left.length || left[0].date.localeCompare(right[0].date) || a.tmdb_id - b.tmdb_id);
  const mostWatched = ranked.slice(0, 3).map(([film, rows]) => ({ film, dates: rows.map(w => w.date) }));
  const cutoffTie = ranked.length > 3 && ranked[2][1].length === ranked[3][1].length;

  return {
    mostWatched, cutoffTie, startYear, endYear,
    slices: watches.map(w => w.film.slice), months, periods, overall: periods.length ? summarize(periods) : null,
    headline: octoberHeadline(periods, months), histories: filmHistories(log), fives,
  };
}

export type Diary = ReturnType<typeof buildDiary>;
