"use client";

import { useState, type CSSProperties } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/lib/theme";
import type { Diary } from "./diary";
import { Barcode, Poster } from "./art";
import { Octobers } from "./Octobers";
import { Lessons } from "./Lessons";
import s from "./preview.module.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const DAY = 86_400_000;

function MostWatched({ mostWatched, cutoffTie, startYear, endYear }: Diary) {
  const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);
  const start = Date.UTC(startYear, 0);
  const span = Date.UTC(endYear + 1, 0) - start;
  const position = (date: number) => (date - start) / span * 100 + "%";
  return (
    <div className={s.runs}>
      <div className={s.scale}>
        <h3>Most watched</h3>
        <div className={s.years} aria-hidden="true">
          {years.map((y, i) => i % Math.ceil(years.length / 8) === 0 &&
            <span key={y} style={{ left: position(Date.UTC(y, 0)) }}>{y}</span>)}
        </div>
      </div>
      {mostWatched.map(({ film, dates }) => {
        const times = dates.map(Date.parse);
        const gaps = times.map((t, i) => i ? (t - times[i - 1]) / DAY : null);
        // Stagger neighbors that would merge on a phone without moving either date.
        const close = gaps.map(gap => gap != null && gap * DAY < span * 0.012);
        return <details key={film.tmdb_id}>
          <summary>
            <span className={s.rowTitle}>
              <Poster film={film} />
              <span><strong>{film.title}</strong> <small>{film.year}</small></span>
              <span>{dates.length} {dates.length === 1 ? "watch" : "watches"}</span>
            </span>
            <span className={s.track} aria-hidden="true">
              {years.map(y => <span key={y} style={{ left: position(Date.UTC(y, 0)) }} />)}
              {times.map((t, i) => (
                <i key={i} style={{ left: position(t) }}
                  className={close[i] || close[i + 1] ? s.close : undefined} />
              ))}
            </span>
            <span className="sr-only">Logged dates and gaps</span>
          </summary>
          <ol className={s.dates}>
            {gaps.map((gap, i) => (
              <li key={i}>
                <time dateTime={dates[i]}>{dateLabel.format(times[i])}</time>
                <small>{gap == null ? "First logged" : `+${gap} ${gap === 1 ? "day" : "days"}`}</small>
              </li>
            ))}
          </ol>
        </details>;
      })}
      <p>One mark per logged watch. Open a row for dates.
        {cutoffTie && " Ties go to the earliest logged watch, then the lowest TMDB ID."}
      </p>
    </div>
  );
}

function History({ histories }: Pick<Diary, "histories">) {
  const [index, setIndex] = useState(0);
  const step = (dir: number) => setIndex(i => (i + dir + histories.length) % histories.length);
  const { film, ratings, role, first, last, peak, ratedCount } = histories[index];
  const caption = {
    rise: "Up from " + first + " to " + last,
    fall: "Down from " + first + " to " + last,
    reversal: "From " + first + " up to " + peak + ", then down to " + last,
    steady: "Unchanged at " + first,
  }[role];

  const dates = ratings.map(r => Date.parse(r.date));
  const span = dates[dates.length - 1] - dates[0];
  const points = ratings.map(({ rating }, i) => {
    const x = span ? (dates[i] - dates[0]) / span : i / (dates.length - 1);
    return rating == null ? null : { x: x * 100, y: 100 - rating };
  });
  return (
    <div className={s.history}>
      <div className={s.heading}>
        <h3>Rating histories</h3>
        {histories.length > 1 && (
          <div className={s.pager} onKeyDown={e => {
            if (e.key === "ArrowLeft") step(-1);
            if (e.key === "ArrowRight") step(1);
          }}>
            <button aria-label="Previous film" onClick={() => step(-1)}>←</button>
            {index + 1} / {histories.length}
            <button aria-label="Next film" onClick={() => step(1)}>→</button>
          </div>
        )}
      </div>
      <div className={s.feature}>
        <Poster key={film.tmdb_id} film={film} />
        <div className={s.filmName} aria-live="polite" aria-atomic="true">
          <h4><a href={"https://letterboxd.com/tmdb/" + film.tmdb_id + "/"}>{film.title}</a> <small>{film.year}</small></h4>
          <p>{caption} across {ratedCount} logged ratings.</p>
        </div>
        <div className={s.timeline}>
          <div className={s.plot} aria-hidden="true">
            {[100, 50, 0].map(n => <span key={n} style={{ top: 100 - n + "%" }}>{n}</span>)}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              {points.map((p, i) => {
                const prev = points[i - 1];
                return p && prev && <line key={i} x1={prev.x} y1={prev.y} x2={p.x} y2={p.y}
                  vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2" />;
              })}
            </svg>
            {points.map((p, i) => p && <i key={i} style={{ left: p.x + "%", top: p.y + "%" }} />)}
            <div className={s.extent}>
              <time>{dateLabel.format(dates[0])}</time>
              <time>{dateLabel.format(dates[dates.length - 1])}</time>
            </div>
          </div>
          <ol className={s.log} aria-label="Logged watches and ratings out of 100">
            {ratings.map((r, i) => (
              <li key={i}>
                <time dateTime={r.date}>{dateLabel.format(dates[i])}</time>
                <strong>{r.rating ?? "Unrated"}</strong>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

export function Preview({ diary }: { diary: Diary }) {
  const { tokens } = useTheme();
  return (
    <main className={s.page} style={{ "--accent": tokens.accent, "--muted": tokens.ink.muted } as CSSProperties}>
      <header className={s.heading}>
        <div className={s.brand}>cinemetrics<span>.</span></div>
        <ThemeToggle />
      </header>
      <Barcode slices={diary.slices} />
      <h1>{diary.headline}</h1>
      {diary.months.length > 0 && <Octobers months={diary.months} />}
      {diary.mostWatched.length > 0 && (
        <section className={s.repeat}>
          <h2>On repeat</h2>
          <MostWatched {...diary} />
          {diary.histories.length > 0 && <History histories={diary.histories} />}
        </section>
      )}
      <Lessons fives={diary.fives} overall={diary.overall} periods={diary.periods} />
    </main>
  );
}
