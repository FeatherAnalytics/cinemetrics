"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/lib/theme";
import { drawFilms, ratingLabel, type Diary } from "./diary";
import { Barcode, Poster } from "./art";
import { Ratings } from "./Ratings";
import { PosterStrip, Strip } from "./Strip";
import s from "./preview.module.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Overview({ watches, filmCount, years }: Diary) {
  return (
    <>
      <div className={s.totals}>
        <div><strong>{watches.length}</strong> {watches.length === 1 ? "watch" : "watches"}</div>
        <div><strong>{filmCount}</strong> {filmCount === 1 ? "film" : "films"}</div>
      </div>
      {watches.length > 0 && (
        <div className={s.overview}>
          <PosterStrip label="Logged watches" items={watches}
            caption={i => dateLabel.format(Date.parse(watches[i].date))}>
            <Barcode slices={watches.map(w => w.film.slice)} />
          </PosterStrip>
          <div className={s.markers} aria-hidden="true">
            {years.map(({ year, count }) => (
              <span key={year} style={{ flex: count }}><span>{year}</span></span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function gap(days: number) {
  if (days < 60) return days + (days === 1 ? " day" : " days") + " later";
  const months = Math.round(days * 12 / 365.25);
  const years = Math.floor(months / 12);
  return "≈ " + [years && years + " yr", months % 12 && months % 12 + " mo"].filter(Boolean).join(" ") + " later";
}

function ReturnFilms({ companions, favorites, ranked, startYear, endYear }: Diary) {
  const [selected, setSelected] = useState<number | null>(null);
  const [draw, setDraw] = useState<ReturnType<typeof drawFilms> | null>(null);
  useEffect(() => {
    // Reserve the random rows in the export and fill them once per visit.
    const frame = requestAnimationFrame(() => setDraw(drawFilms(ranked, Math.random)));
    return () => cancelAnimationFrame(frame);
  }, [ranked]);
  const { most, fixed, changed } = draw ?? drawFilms(ranked, () => 0);
  const groups = [
    { label: "Profile favorites", rows: favorites, fixed: favorites.length },
    {
      label: "Most watched", rows: most, fixed,
      note: [favorites.length && "Excluding favorites", fixed < most.length && "Ties drawn at random"].filter(Boolean).join(" · "),
    },
    { label: "Changed ratings", rows: changed, fixed: 0, note: "Random picks with a change of at least one star" },
  ];

  const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);
  const start = Date.UTC(startYear, 0);
  const span = Date.UTC(endYear + 1, 0) - start;
  const position = (date: number) => (date - start) / span;
  const yearStart = (year: number) => ({ left: position(Date.UTC(year, 0)) * 100 + "%" });
  const labels = (
    <div className={s.years} aria-hidden="true">
      {years.map((y, i) => i % Math.ceil(years.length / 8) === 0 &&
        <span key={y} style={yearStart(y)}>{y}</span>)}
    </div>
  );
  const ticks = years.map(y => <span key={y} style={yearStart(y)} />);
  const candidates = [...favorites, ...ranked.filter(row => row.change || row.ratings.length >= (ranked[2]?.ratings.length ?? 0))];
  const low = Math.min(80, ...candidates.flatMap(row => row.ratings.flatMap(w => w.rating ?? [])));
  const y = (rating: number) => (100 - rating) / (100 - low) * 100 + "%";
  const levels = Array.from({ length: (100 - low) / 10 + 1 }, (_, i) => 100 - i * 10);
  function renderRow({ film, ratings, average }: Diary["ranked"][number], companion?: Diary["companions"][number]) {
    const times = ratings.map(r => Date.parse(r.date));
    const positions = times.map(position);
    const interval = (i: number) => i ? gap((times[i] - times[i - 1]) / 86_400_000) : "First logged watch";
    return (
      <div className={s.run} key={film.tmdb_id}>
        <div className={s.rowTitle}>
          {companion ? <button className={s.favoritePoster} aria-label={"Other films by the director of " + film.title}
            aria-expanded={selected === film.tmdb_id} onClick={() => setSelected(selected === film.tmdb_id ? null : film.tmdb_id)}>
            <Poster film={film} /><span aria-hidden="true">↗</span>
          </button> : <Poster film={film} />}
          <div>
            <h4><a href={"https://letterboxd.com/tmdb/" + film.tmdb_id + "/"}>{film.title}</a> <small>{film.year}</small></h4>
            <div className={s.stats}>
              {ratings.length} {ratings.length === 1 ? "watch" : "watches"}
              <span>{average == null ? "Unrated" : "Avg " + (average / 20).toFixed(1) + " ★"}</span>
            </div>
          </div>
        </div>
        <Strip label={film.title + " (" + film.year + ") logged ratings"} positions={positions}
          describe={i => {
            const score = ratings[i].rating;
            return [dateLabel.format(times[i]), score == null ? "Unrated" : score / 20 + (score === 20 ? " star" : " stars"), interval(i)].join(", ");
          }}
          detail={i => <>
            <strong>{dateLabel.format(times[i])}</strong> · {ratingLabel(ratings[i].rating)}
            <small>{interval(i)}</small>
          </>}>
          <div className={s.plot} aria-hidden="true">
            <div className={s.guides}>{ticks}</div>
            {levels.map(n => <span key={n} style={{ top: y(n) }}>{n % 20 === 0 && n / 20}</span>)}
            {ratings.map(({ rating }, i) => (
              <i key={i} className={rating == null ? s.unrated : undefined}
                style={{ left: positions[i] * 100 + "%", top: rating == null ? "118%" : y(rating) }} />
            ))}
          </div>
        </Strip>
        {companion && <div className={s.ends}><span>{startYear}</span><span>{endYear}</span></div>}
        {companion && selected === film.tmdb_id && (
          <div className={s.companions} role="status">
            <strong>{companion.directors.join(" & ") || "Director unknown"}</strong>
            {companion.others.length ? <ul>{companion.others.map(({ film: other, rating }) => (
              <li key={other.tmdb_id}>{other.title} ({other.year}) · {ratingLabel(rating)}</li>
            ))}</ul> : <p>No other logged films.</p>}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className={s.runs}>
      <h2>Films I return to</h2>
      {groups.map(({ label, rows, fixed, note }) => rows.length > 0 && (
        <div key={label}>
          <div className={s.scale}>
            <div><h3>{label}</h3>{note && <small>{note}</small>}</div>
            {rows !== favorites && labels}
          </div>
          <div className={rows === favorites ? s.favorites : undefined}>
            {rows.map((row, i) => !draw && i >= fixed
              ? <div key={i} className={s.run} aria-hidden="true" />
              : renderRow(row, rows === favorites ? companions[i] : undefined))}
          </div>
        </div>
      ))}
    </section>
  );
}

export function Preview({ diary }: { diary: Diary }) {
  const { tokens } = useTheme();
  return (
    <main className={s.page} style={{ "--accent": tokens.accent, "--muted": tokens.ink.muted } as CSSProperties}>
      <header className={s.heading}>
        <h1 className={s.brand}>cinemetrics<span>.</span></h1>
        <ThemeToggle />
      </header>
      <Overview {...diary} />
      {(diary.favorites.length > 0 || diary.ranked.length > 0) && <ReturnFilms {...diary} />}
      {diary.ratings.length > 0 && <Ratings ratings={diary.ratings} directors={diary.directors} />}
    </main>
  );
}
