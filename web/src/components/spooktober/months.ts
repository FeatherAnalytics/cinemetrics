import type { Film } from "@/lib/types";
type Tally = { horror: number; total: number };
type Screening = { film: Pick<Film, "tmdb_id" | "title" | "year" | "poster" | "slice">; horror: boolean; date: string; rating: number | null };
export type Month = { year: number; days: Screening[][]; activeDays: number; october: Tally; other: Tally };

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

export function calendarMonths(all: { film?: Screening["film"] & Pick<Film, "genres">; date: string; rating: number | null }[]) {
  const watches = all.flatMap(({ film, date, rating }) => film ? [{ film, date, rating, horror: film.genres.includes("Horror") }] : [])
    .sort((a, b) => a.date.localeCompare(b.date));
  const byYear = Map.groupBy(watches, w => Number(w.date.slice(0, 4)));
  // Use the diary's coverage, independent of the visitor's clock or time zone.
  const months: Month[] = [];
  const start = watches[0]?.date ?? "";
  const end = watches.at(-1)?.date ?? "";
  const startYear = Number(start.slice(0, 4));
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

  return { months, overall: summarize(months) };
}
