import { useEffect, useRef, useState, type CSSProperties } from "react";
import { wrapTab } from "@/lib/dialog";
import { Strip } from "./Strip";
import { mean } from "@/lib/statsChart";
import { Poster } from "./art";
import { busiestWindow, drawDirectors, ratingLabel, type Diary, type RatedFilm } from "./diary";
import s from "./diary.module.css";

type Selection = { title: string; films: RatedFilm[] };

function heartLabel(heart: boolean | null) {
  return heart == null ? "Unknown" : heart ? "Hearted" : "No heart";
}

function Mark({ heart }: Pick<RatedFilm, "heart">) {
  return <span className={s.mark} data-liked={heart} aria-hidden="true">{heart == null ? "?" : heart ? "♥" : "●"}</span>;
}

function FilmList({ films }: Pick<Selection, "films">) {
  return (
    <ul>
      {films.map(({ film, heart, rating, count }) => (
        <li key={film.tmdb_id}>
          <Poster film={film} />
          <span>{film.title} <small>{film.year}</small></span>
          <small>{count} {count === 1 ? "watch" : "watches"}</small>
          <span>{ratingLabel(rating)} <Mark heart={heart} /><span className="sr-only">{heartLabel(heart)}</span></span>
        </li>
      ))}
    </ul>
  );
}

const day = 86_400_000;
const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });

function WatchTimeline({ films, watches }: Pick<Selection, "films"> & Pick<Diary, "watches">) {
  const [zoom, setZoom] = useState(false);
  const ids = new Set(films.map(f => f.film.tmdb_id));
  const rows = watches.filter(w => ids.has(w.film.tmdb_id));
  const times = rows.map(w => Date.parse(w.date));
  const { best, count } = busiestWindow(times);
  const shown = zoom ? rows.slice(best, best + count) : rows;
  const start = zoom ? times[best] : times[0];
  const end = zoom ? start + 29 * day : times[times.length - 1];
  const positions = shown.map(w => end === start ? .5 : (Date.parse(w.date) - start) / (end - start));
  const ticks: { time: number; label: string }[] = [];
  if (zoom) {
    for (let offset = 0; offset < 30; offset += 7) {
      const time = start + offset * day;
      ticks.push({ time, label: new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) });
    }
  } else {
    const first = new Date(start).getUTCFullYear();
    const last = new Date(end).getUTCFullYear();
    for (let year = first; year <= last; year += Math.max(1, Math.ceil((last - first) / 6))) {
      const time = Date.UTC(year, 0);
      if (time >= start) ticks.push({ time, label: String(year) });
    }
  }
  const latest = films.flatMap(f => f.rating ?? []);
  const caption = (i: number) => dateLabel.format(Date.parse(shown[i].date)) + " · " + ratingLabel(shown[i].rating);
  return (
    <div className={s.watchPlot}>
      <p>{rows.length} logged {rows.length === 1 ? "watch" : "watches"} · Avg ★ {latest.length ? (mean(latest) / 20).toFixed(1) : "—"}</p>
      {count > 1 && count < rows.length && <button className={s.range} aria-pressed={zoom}
        onClick={() => setZoom(!zoom)}>Busiest 30 days ({count} watches)</button>}
      <div className={s.timeTicks} aria-hidden="true">{ticks.map(({ time, label }) => (
        <span key={time} style={{ left: (end === start ? 50 : (time - start) / (end - start) * 100) + "%" }}>{label}</span>
      ))}</div>
      <Strip key={String(zoom)} label="Logged watches by date" positions={positions}
        describe={i => shown[i].film.title + " (" + shown[i].film.year + "), " + caption(i)}
        detail={i => <><strong>{shown[i].film.title} ({shown[i].film.year})</strong><small>{caption(i)}</small></>}>
        <div className={s.plot} aria-hidden="true">
          {[1, 2, 3, 4, 5].map(n => <span key={n} style={{ top: (5 - n) * 20 + "%" }}>{n}</span>)}
          {shown.map((w, i) => <i key={i} data-watch-index={i} className={w.rating == null ? s.unrated : undefined}
            style={{ left: positions[i] * 100 + "%", top: w.rating == null ? "108%" : 100 - w.rating + "%" }} />)}
        </div>
      </Strip>
      <div className={s.dates}><span>{dateLabel.format(start)}</span>{end !== start && <span>{dateLabel.format(end)}</span>}</div>
    </div>
  );
}

export function Directors({ directors, watches }: Pick<Diary, "directors" | "watches">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [visit, setVisit] = useState<ReturnType<typeof drawDirectors> | null>(null);
  const { watched, rated } = visit ?? drawDirectors(directors, () => 0);
  const needsDraw = rated.fixed < rated.rows.length || watched.fixed < watched.rows.length;
  useEffect(() => {
    if (!needsDraw) return;
    const frame = requestAnimationFrame(() => setVisit(drawDirectors(directors, Math.random)));
    return () => cancelAnimationFrame(frame);
  }, [directors, needsDraw]);
  const scores = [...watched.rows, ...rated.rows].flatMap(row => row.films.map(f => f.rating));
  const low = Math.min(80, ...scores.filter(n => n != null));
  const ticks: (number | null)[] = Array.from({ length: (100 - low) / 10 + 1 }, (_, i) => low + i * 10);
  if (scores.includes(null)) ticks.push(null);
  return (
    <section aria-label="Directors, latest rating for each distinct film">
      <h2>Directors</h2>
      <div className={s.legend}>
        <span><Mark heart={true} /> Hearted</span>
        <span><Mark heart={false} /> No heart</span>
        <span><Mark heart={null} /> Unknown</span>
      </div>
      {[watched, rated].map(group => {
        const byCount = group === watched;
        return group.rows.length > 0 && (
          <div className={s.directorGroup} style={{ "--ticks": ticks.length } as CSSProperties} key={byCount ? "watched" : "rated"}>
            <h3>{byCount ? "Most watched" : "Highest rated"}</h3>
            {!byCount && <small>At least four films logged</small>}
            <div className={s.director} aria-hidden="true">
              <span>Stars</span>
              {ticks.map(n => <span key={n}>{n == null ? "NR" : ratingLabel(n).replace(" ★", "")}</span>)}
              <span>Films</span><span>Avg ★</span>
            </div>
            {group.rows.map(({ name, films, average }, i) => !visit && (i >= group.fixed || (byCount && rated.fixed < rated.rows.length))
              ? <div key={i} className={s.director} aria-hidden="true" />
              : (
              <button key={name} className={s.director} aria-haspopup="dialog"
                onClick={e => {
                  e.currentTarget.focus();
                  setSelection({ title: name, films: films.toSorted((a, b) => b.count - a.count) });
                  dialog.current?.showModal();
                  dialog.current?.scrollTo(0, 0);
                }}>
                <span>{name}{"\u00a0"}<i aria-hidden="true">↗</i></span>
                {ticks.map(n => (
                  <span key={n}>
                    {films.filter(f => f.rating === n).map(f => <Mark key={f.film.tmdb_id} heart={f.heart} />)}
                  </span>
                ))}
                <span><span className="sr-only">Films </span>{films.length}</span>
                <span><span className="sr-only">Average stars </span>{average == null ? "—" : (average / 20).toFixed(1)}</span>
              </button>
            ))}
          </div>
        );
      })}
      <dialog ref={dialog} className={s.dialog + " " + s.filmList} aria-labelledby="film-list-title"
        onKeyDown={wrapTab}>
        <div className={s.heading}>
          <h3 id="film-list-title">{selection?.title}</h3>
          <button onClick={() => dialog.current?.close()}>Close <span aria-hidden="true">×</span></button>
        </div>
        {selection && <>
          <WatchTimeline key={selection.title} films={selection.films} watches={watches} />
          <FilmList films={selection.films} />
        </>}
      </dialog>
    </section>
  );
}
