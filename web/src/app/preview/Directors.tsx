import { useEffect, useRef, useState, type CSSProperties } from "react";
import { wrapTab } from "@/lib/dialog";
import { Poster } from "./art";
import { drawDirectors, ratingLabel, type Diary, type RatedFilm } from "./diary";
import s from "./preview.module.css";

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

export function Directors({ directors }: Pick<Diary, "directors">) {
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
    <section>
      <h2>Directors</h2>
      <p>Each mark shows the latest rating for one film.</p>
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
            <small>{byCount ? "By different films logged" : "At least four films logged"}</small>
            <div className={s.director} aria-hidden="true">
              <span>Stars</span>
              {ticks.map(n => <span key={n}>{n == null ? "NR" : ratingLabel(n).replace(" ★", "")}</span>)}
              <span>{byCount ? "Films" : "Avg ★"}</span>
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
                <span>
                  <span className="sr-only">{byCount ? "Different films " : "Average rating "}</span>
                  {byCount ? films.length : (average! / 20).toFixed(1)}
                </span>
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
        {selection && <FilmList films={selection.films} />}
      </dialog>
    </section>
  );
}
