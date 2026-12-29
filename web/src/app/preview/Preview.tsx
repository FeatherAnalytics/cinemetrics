"use client";

import type { CSSProperties, ReactNode } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/lib/theme";
import { ratingLabel, type Diary } from "./diary";
import { Barcode, Poster } from "./art";
import { FiveStars, Season } from "./Lessons";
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

function timeAxis(startYear: number, endYear: number) {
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
  return { position, labels, ticks };
}

function WatchStrip({ film, ratings, axis, children }: Diary["histories"][number] & {
  axis: ReturnType<typeof timeAxis>;
  children: (positions: number[]) => ReactNode;
}) {
  const times = ratings.map(r => Date.parse(r.date));
  const positions = times.map(axis.position);
  const interval = (i: number) => i ? gap((times[i] - times[i - 1]) / 86_400_000) : "First logged watch";
  const scores = ratings.map(r => ratingLabel(r.rating));
  return (
    <Strip label={film.title + " (" + film.year + ") logged ratings"} positions={positions}
      describe={i => [dateLabel.format(times[i]), scores[i], interval(i)].join(", ")}
      detail={i => <>
        <strong>{dateLabel.format(times[i])}</strong> · {scores[i]}
        <small>{interval(i)}</small>
      </>}>
      {children(positions)}
    </Strip>
  );
}

function MostWatched({ mostWatched, cutoffTie, startYear, endYear }: Diary) {
  const axis = timeAxis(startYear, endYear);
  return (
    <section className={s.runs}>
      <div className={s.scale}>
        <h2>Most watched</h2>
        {axis.labels}
      </div>
      {mostWatched.map(({ film, ratings, average }) => (
        <div className={s.run} key={film.tmdb_id}>
          <div className={s.rowTitle}>
            <Poster film={film} />
            <span><strong>{film.title}</strong> <small>{film.year}</small></span>
            <span>
              {ratings.length} {ratings.length === 1 ? "watch" : "watches"}
              <span className={s.average}>{average == null ? "Unrated" : "Avg " + ratingLabel(average)}</span>
            </span>
          </div>
          <WatchStrip film={film} ratings={ratings} axis={axis}>
            {positions => (
              <div className={s.track} aria-hidden="true">
                {axis.ticks}
                {positions.map((x, i) => <i key={i} style={{ left: x * 100 + "%" }} />)}
              </div>
            )}
          </WatchStrip>
        </div>
      ))}
      {cutoffTie && <p>Ties go to the earliest logged watch, then the lowest TMDB ID.</p>}
    </section>
  );
}

function History({ histories }: Pick<Diary, "histories">) {
  const scores = histories.flatMap(h => h.ratings.flatMap(r => r.rating ?? []));
  const low = Math.min(...scores);
  const high = Math.max(...scores);
  const y = (rating: number) => high === low ? 50 : (high - rating) / (high - low) * 100;
  const step = high - low > 60 ? 20 : 10;
  const levels = Array.from({ length: Math.floor((high - low) / step) + 1 }, (_, i) => high - step * i);
  return (
    <section>
      <h2>Rating histories</h2>
      <div className={s.grid}>
        {histories.map(({ film, ratings }) => {
          const axis = timeAxis(
            Number(ratings[0].date.slice(0, 4)),
            Number(ratings[ratings.length - 1].date.slice(0, 4)),
          );
          return (
            <div className={s.feature} key={film.tmdb_id}>
              <div className={s.rowTitle}>
                <Poster film={film} />
                <h3><a href={"https://letterboxd.com/tmdb/" + film.tmdb_id + "/"}>{film.title}</a> <small>{film.year}</small></h3>
              </div>
              <WatchStrip film={film} ratings={ratings} axis={axis}>
                {positions => (
                  <div className={s.plot} aria-hidden="true">
                    <div className={s.guides}>{axis.ticks}</div>
                    {levels.map(n => <span key={n} style={{ top: y(n) + "%" }}>{n}</span>)}
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                      {ratings.map(({ rating }, i) => {
                        const prev = ratings[i - 1]?.rating;
                        return prev != null && rating != null &&
                          <line key={i} x1={positions[i - 1] * 100} y1={y(prev)} x2={positions[i] * 100} y2={y(rating)}
                            vectorEffect="non-scaling-stroke" stroke="currentColor" strokeWidth="2" />;
                      })}
                    </svg>
                    {ratings.map(({ rating }, i) => (
                      <i key={i} className={rating == null ? s.unrated : undefined}
                        style={{ left: positions[i] * 100 + "%", top: rating == null ? "110%" : y(rating) + "%" }} />
                    ))}
                  </div>
                )}
              </WatchStrip>
              {axis.labels}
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
      {diary.fives.length > 0 && <FiveStars fives={diary.fives} />}
      {diary.overall && <Season months={diary.months} overall={diary.overall} />}
    </main>
  );
}
