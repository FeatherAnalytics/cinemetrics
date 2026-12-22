"use client";

import { useMemo, useState } from "react";
import { useExplorer } from "@/lib/store";
import { primaryGenre, type GenreKey } from "@/lib/palette";
import { hairline, useTheme } from "@/lib/theme";
import { countryName } from "@/lib/countries";
import { watchKey } from "@/lib/brush";
import { pairedRatings } from "@/lib/stats";
import { fmt1 } from "@/lib/format";

type Row = {
  key: string;
  tmdb_id: number;
  date: string; // YYYY-MM-DD watched date
  t: number; // sort key
  title: string;
  year: number | null;
  genre: GenreKey;
  me: number | null; // this viewing's rating
  mc: number | null; // Metacritic
  rt: number | null; // Rotten Tomatoes
  imdb: number | null; // IMDB (0-100)
};

// Letterboxd resolves films by TMDB id and redirects to the canonical page.
const letterboxdUrl = (tmdbId: number) => `https://letterboxd.com/tmdb/${tmdbId}/`;

type SortKey = "date" | "title" | "year" | "me" | "mc" | "rt" | "imdb" | "genre";
type Sort = { key: SortKey; dir: 1 | -1 };

type Column = { key: SortKey; label: string; numeric: boolean };

const COLUMNS: Column[] = [
  { key: "date", label: "Watched", numeric: false },
  { key: "title", label: "Title", numeric: false },
  { key: "year", label: "Year", numeric: true },
  { key: "me", label: "Me", numeric: true },
  { key: "mc", label: "MC", numeric: true },
  { key: "rt", label: "RT", numeric: true },
  { key: "imdb", label: "IMDB", numeric: true },
  { key: "genre", label: "Genre", numeric: false },
];

function compareRows(a: Row, b: Row, sort: Sort): number {
  const { key, dir } = sort;
  if (key === "date") return dir * (a.t - b.t || a.title.localeCompare(b.title));
  if (key === "title" || key === "genre") return dir * a[key].localeCompare(b[key]);
  // Numeric columns: missing values always sink to the bottom, whatever the
  // direction, so the interesting rows stay on top.
  const av = a[key];
  const bv = b[key];
  if (av == null && bv == null) return a.t - b.t;
  if (av == null) return 1;
  if (bv == null) return -1;
  return dir * (av - bv) || a.t - b.t;
}

// Heart lists favorites even without a brush selection or country filter.
export function SelectionPanel() {
  const { filtered, filters, setSelection, setCountry, activeStory } = useExplorer();
  const { tokens } = useTheme();
  const [sort, setSort] = useState<Sort>({ key: "date", dir: 1 }); // oldest → most recent
  const heartMode = activeStory === "heart";

  const { rows, films, paired, genres } = useMemo(() => {
    // The heart story lists FILMS, one row each, so a film watched four times
    // does not fill four rows of a table about which films are loved. The most
    // recent watch supplies the rating, matching how the gems story picks one.
    const source = heartMode
      ? [...new Map(filtered.filter((w) => w.heart === true).map((w) => [w.tmdb_id, w])).values()]
      : filtered;

    const rows: Row[] = source.map((w) => ({
      key: watchKey(w),
      tmdb_id: w.tmdb_id,
      date: w.date,
      t: w.d.getTime(),
      title: w.film?.title ?? String(w.tmdb_id),
      year: w.film?.year ?? null,
      genre: primaryGenre(w.film),
      me: w.rating,
      mc: w.film?.metascore ?? null,
      rt: w.film?.rt_rating ?? null,
      imdb: w.film?.imdb_rating ?? null,
    }));
    rows.sort((a, b) => compareRows(a, b, sort));

    // Distinct films for the summary (a rewatched film counts once).
    const seen = new Map(source.map((w) => [w.tmdb_id, primaryGenre(w.film)]));
    const gCounts = new Map<GenreKey, number>();
    for (const genre of seen.values()) gCounts.set(genre, (gCounts.get(genre) ?? 0) + 1);
    const genres = [...gCounts.entries()].sort((a, b) => b[1] - a[1]);

    return { rows, films: seen.size, paired: pairedRatings(source), genres };
  }, [filtered, heartMode, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  if (!heartMode && !filters.selection && !filters.country) return null;

  const delta = paired ? Number((paired.me - paired.meta).toFixed(1)) : null;
  const clear = () => {
    setSelection(null);
    setCountry(null);
  };

  return (
    <section
      className="min-w-0 rounded-lg border p-4"
      style={{
        borderColor: tokens.accent,
        background: hairline(tokens.accent, 3),
      }}
      aria-label="Current selection"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
          <h2 className="font-display text-lg font-semibold" style={{ color: tokens.ink.primary }}>
            {heartMode
              ? "Favorites"
              : filters.country
                ? countryName(filters.country)
                : "Selection"}{" "}
            <span style={{ color: tokens.accent }}>·</span> {films} {films === 1 ? "film" : "films"}
          </h2>
          {!heartMode && (
            <span className="font-mono text-xs" style={{ color: tokens.ink.muted }}>
              {rows.length} watches
            </span>
          )}
          {paired && delta != null && (
            <span className="text-xs" style={{ color: tokens.ink.secondary }}>
              {paired.n} {paired.n === 1 ? "film" : "films"} with both scores · avg me <b>{fmt1(paired.me)}</b>
              {" · "}avg Metascore <b>{fmt1(paired.meta)}</b>
              {" · "}I rate {delta > 0 ? "+" : ""}{fmt1(delta)} {Math.abs(delta) === 1 ? "point" : "points"}
            </span>
          )}
        </div>
        {!heartMode && (
          <button
            onClick={clear}
            className="rounded-full border px-3 py-1 text-xs transition hover:text-[color:var(--foreground)]"
            style={{ borderColor: hairline(tokens.ink.primary, 20), color: tokens.ink.secondary }}
          >
            clear selection
          </button>
        )}
      </div>

      {genres.length > 0 && (
        <div
          className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs"
          style={{ color: tokens.ink.muted }}
        >
          {genres.map(([g, n]) => (
            <span key={g} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: tokens.genre[g] }} />
              {g} {n}
            </span>
          ))}
        </div>
      )}

      <div
        className="mt-3 max-h-72 overflow-x-auto overflow-y-auto rounded border"
        style={{ borderColor: hairline(tokens.ink.primary, 10) }}
      >
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0" style={{ background: tokens.surface.well }}>
            <tr style={{ color: tokens.ink.muted }}>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  aria-sort={
                    sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined
                  }
                  className={`py-1.5 font-medium ${c.numeric ? "px-2 text-right" : "px-3 text-left"}`}
                >
                  <button
                    onClick={() => toggleSort(c.key)}
                    className="inline-flex items-center gap-1 font-medium hover:text-[color:var(--foreground)]"
                    title={`Sort by ${c.label}`}
                  >
                    {c.label}
                    <span aria-hidden className="text-[9px]">
                      {sort.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : ""}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.key}
                className="border-t"
                style={{ borderColor: hairline(tokens.ink.primary, 6) }}
              >
                <td className="px-3 py-1.5 font-mono text-xs tabular-nums" style={{ color: tokens.ink.secondary }}>
                  {r.date}
                </td>
                <td className="px-3 py-1.5">
                  <a
                    href={letterboxdUrl(r.tmdb_id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-transparent underline-offset-2 transition hover:decoration-[color:var(--sp-accent)]"
                    style={
                      {
                        color: tokens.ink.primary,
                        "--sp-accent": tokens.accent,
                      } as React.CSSProperties
                    }
                    title="View on Letterboxd"
                  >
                    {r.title}
                  </a>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: tokens.ink.secondary }}>
                  {r.year ?? "—"}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: tokens.ink.primary }}>
                  {r.me != null ? Math.round(r.me) : "—"}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: tokens.ink.secondary }}>
                  {r.mc ?? "—"}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: tokens.ink.secondary }}>
                  {r.rt ?? "—"}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums" style={{ color: tokens.ink.secondary }}>
                  {r.imdb ?? "—"}
                </td>
                <td className="px-3 py-1.5">
                  <span className="inline-flex items-center gap-1.5" style={{ color: tokens.ink.secondary }}>
                    <span className="inline-block h-2 w-2 rounded-full" style={{ background: tokens.genre[r.genre] }} />
                    {r.genre}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
