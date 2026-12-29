"use client";

import type { CSSProperties } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/lib/theme";
import type { Diary } from "./diary";
import { Barcode, Poster } from "./art";
import { Lessons } from "./Lessons";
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

function MostWatched({ mostWatched, cutoffTie, startYear, endYear }: Diary) {
  const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);
  const start = Date.UTC(startYear, 0);
  const span = Date.UTC(endYear + 1, 0) - start;
  const position = (date: number) => (date - start) / span;
  const yearStart = (year: number) => ({ left: position(Date.UTC(year, 0)) * 100 + "%" });
  return (
    <section className={s.runs}>
      <div className={s.scale}>
        <h2>Most watched</h2>
        <div className={s.years} aria-hidden="true">
          {years.map((y, i) => i % Math.ceil(years.length / 8) === 0 &&
            <span key={y} style={yearStart(y)}>{y}</span>)}
        </div>
      </div>
      {mostWatched.map(({ film, dates }) => {
        const times = dates.map(Date.parse);
        const positions = times.map(position);
        const interval = (i: number) => i ? gap((times[i] - times[i - 1]) / 86_400_000) : "First logged watch";
        return (
          <div className={s.run} key={film.tmdb_id}>
            <div className={s.rowTitle}>
              <Poster film={film} />
              <span><strong>{film.title}</strong> <small>{film.year}</small></span>
              <span>{dates.length} {dates.length === 1 ? "watch" : "watches"}</span>
            </div>
            <Strip label={film.title + " (" + film.year + ") logged watches"} positions={positions}
              describe={i => dateLabel.format(times[i]) + ", " + interval(i)}
              detail={i => <><strong>{dateLabel.format(times[i])}</strong><small>{interval(i)}</small></>}>
              <div className={s.track} aria-hidden="true">
                {years.map(y => <span key={y} style={yearStart(y)} />)}
                {positions.map((x, i) => <i key={i} style={{ left: x * 100 + "%" }} />)}
              </div>
            </Strip>
          </div>
        );
      })}
      {cutoffTie && <p>Ties go to the earliest logged watch, then the lowest TMDB ID.</p>}
    </section>
  );
}

function History({ histories }: Pick<Diary, "histories">) {
  const scores = histories.flatMap(h => h.ratings.flatMap(r => r.rating ?? []));
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  return (
    <section className={s.history}>
      <h2>Rating histories</h2>
      <p>{low === high ? "Every rating shown here is " + low + " out of 100."
        : "Each chart shows ratings in watch order on the same scale (" + low + "–" + high + " out of 100)."}</p>
      <div className={s.grid}>
        {histories.map(({ film, ratings }) => {
          const points = ratings.map(({ rating }, i) => ({
            x: (i + .5) / ratings.length * 100,
            y: rating == null || high === low ? 50 : (high - rating) / (high - low) * 100,
          }));
          return (
            <div className={s.feature} key={film.tmdb_id}>
              <div className={s.rowTitle}>
                <Poster film={film} />
                <h3><a href={"https://letterboxd.com/tmdb/" + film.tmdb_id + "/"}>{film.title}</a> <small>{film.year}</small></h3>
              </div>
              <div className={s.timeline}>
                <div className={s.plot} style={{ minWidth: ratings.length * 66 }}>
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {points.map((p, i) => {
                      const prev = points[i - 1];
                      return prev && ratings[i - 1].rating != null && ratings[i].rating != null &&
                        <line key={i} x1={prev.x} y1={prev.y} x2={p.x} y2={p.y}
                          vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2" />;
                    })}
                  </svg>
                  {ratings.map(({ date, rating }, i) => (
                    <div key={i} style={{ left: points[i].x + "%" }}>
                      <time dateTime={date}>{dateLabel.format(Date.parse(date)).replace(",", "")}</time>
                      <strong className={rating == null ? s.unrated : undefined} style={{ top: points[i].y + "%" }}>{rating ?? "Unrated"}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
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
      {diary.mostWatched.length > 0 && <MostWatched {...diary} />}
      {diary.histories.length > 0 && <History histories={diary.histories} />}
      <Lessons fives={diary.fives} overall={diary.overall} months={diary.months} />
    </main>
  );
}
