import { useEffect, useRef, useState } from "react";
import { wrapTab } from "@/lib/dialog";
import { sliceStops } from "@/lib/posterSlice";
import { PosterStrip } from "./Strip";
import { Poster } from "./art";
import { ratingLabel, type Diary, type RatedFilm } from "./diary";
import s from "./preview.module.css";

type Selection = { title: string; films: RatedFilm[]; byHeart?: boolean };

function heartLabel(heart: boolean | null) {
  return heart == null ? "Unknown" : heart ? "Hearted" : "No heart";
}

function Mark({ heart }: Pick<RatedFilm, "heart">) {
  return <span className={s.mark} data-liked={heart} aria-hidden="true">{heart == null ? "?" : heart ? "♥" : "●"}</span>;
}

function FilmList({ title, films, byHeart }: Selection) {
  // Small groups first so a single exception is easy to find.
  const groups = byHeart
    ? [...Map.groupBy(films, f => heartLabel(f.heart))].sort((a, b) => a[1].length - b[1].length)
    : [[title, films] as const];
  return groups.map(([label, entries]) => (
    <div key={label}>
      {byHeart && <h4>{label} · {entries.length}</h4>}
      <ul>
        {entries.map(({ film, heart, rating, count }) => (
          <li key={film.tmdb_id}>
            <Poster film={film} />
            <span>{film.title} <small>{film.year}</small></span>
            <small>{count} {count === 1 ? "watch" : "watches"}</small>
            {!byHeart && <span>{ratingLabel(rating)} <Mark heart={heart} /><span className="sr-only">{heartLabel(heart)}</span></span>}
          </li>
        ))}
      </ul>
    </div>
  ));
}

function Directors({ directors, open }: { directors: Diary["directors"]; open: (selection: Selection) => void }) {
  const scores = directors.flatMap(row => row.films.map(f => f.rating));
  const low = Math.min(80, ...scores.filter(n => n != null));
  const ticks: (number | null)[] = Array.from({ length: (100 - low) / 10 + 1 }, (_, i) => low + i * 10);
  if (scores.includes(null)) ticks.push(null);
  return (
    <section>
      <h2>Directors</h2>
      <p>Each mark shows the latest rating for one film. Directors need four logged films to appear.</p>
      <div className={s.legend}>
        <span><Mark heart={true} /> Hearted</span>
        <span><Mark heart={false} /> No heart</span>
        <span><Mark heart={null} /> Unknown</span>
      </div>
      <div className={s.director} aria-hidden="true">
        <span>Director</span>
        {ticks.map(n => <span key={n}>{n == null ? "NR" : ratingLabel(n).replace(" ★", "")}</span>)}
        <span>Avg</span>
      </div>
      {directors.map(({ name, films, average }) => (
        <button key={name} className={s.director} aria-haspopup="dialog"
          onClick={e => {
            e.currentTarget.focus();
            open({ title: name, films: films.toSorted((a, b) => b.count - a.count) });
          }}>
          <span>{name}{"\u00a0"}<i aria-hidden="true">↗</i></span>
          {ticks.map(n => (
            <span key={n}>
              {films.filter(f => f.rating === n).map(f => <Mark key={f.film.tmdb_id} heart={f.heart} />)}
            </span>
          ))}
          <span>
            <span className="sr-only">{films.length} films, average rating </span>
            {average == null ? "Unrated" : (average / 20).toFixed(1)}
          </span>
        </button>
      ))}
    </section>
  );
}

export function Ratings({ ratings, directors }: Pick<Diary, "ratings" | "directors">) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  useEffect(() => {
    if (!selection) return;
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }, [selection]);
  const max = Math.max(...ratings.map(row => row.films.length));
  const low = ratings.filter(row => row.rating != null && row.rating <= 40);
  function ratingBar({ rating, films, liked, unknown }: Diary["ratings"][number]) {
    const known = films.length - unknown;
    const items = [true, false, null].flatMap(heart => films.filter(f => f.heart === heart));
    return (
      <div key={rating} className={s.ratingBand}>
        <div className={s.bandLabel}>
          <strong>{ratingLabel(rating)}</strong>
          <button aria-haspopup="dialog" aria-label={ratingLabel(rating) + ", list all " + films.length + " films"}
            onClick={e => {
              e.currentTarget.focus();
              setSelection({ title: ratingLabel(rating), films, byHeart: true });
            }}>{films.length} {films.length === 1 ? "film" : "films"} ↗</button>
          <span>{known ? Math.round(liked / known * 100) + "% hearted" : "Hearts unknown"}</span>
        </div>
        <div className={s.bandWidth} style={{ width: films.length / max * 100 + "%" }}>
          <PosterStrip label={ratingLabel(rating) + " films"} items={items} caption={i => heartLabel(items[i].heart)}>
            <div className={s.slices} aria-hidden="true">
              {items.map(({ film, heart }) => {
                const stops = sliceStops(film.slice);
                return <i key={film.tmdb_id} data-heart={heart ?? "unknown"}
                  style={heart != null && stops.length ? { backgroundImage: "linear-gradient(" + stops.join(",") + ")" } : undefined} />;
              })}
            </div>
          </PosterStrip>
        </div>
      </div>
    );
  }
  return (
    <>
      <section className={s.ratings}>
        <h2>Ratings and hearts</h2>
        <p>One poster slice per film, at its latest rating. Hearted shares exclude unknowns.</p>
        <div className={s.legend}>
          <span>♥ In color</span><span>Gray · No heart</span><span>▧ Unknown</span>
        </div>
        {ratings.filter(row => !low.includes(row)).map(ratingBar)}
        {low.length > 0 && <details className={s.lowRatings}>
          <summary>2 ★ and under · {low.reduce((n, row) => n + row.films.length, 0)} films</summary>
          {low.map(ratingBar)}
        </details>}
      </section>
      {directors.length > 0 && <Directors directors={directors} open={setSelection} />}
      <dialog ref={dialog} className={s.dialog + " " + s.filmList} aria-labelledby="film-list-title"
        onKeyDown={wrapTab} onClose={() => setSelection(null)}>
        <div className={s.heading}>
          <h3 id="film-list-title">{selection?.title}</h3>
          <button onClick={() => dialog.current?.close()}>Close <span aria-hidden="true">×</span></button>
        </div>
        {selection && <FilmList {...selection} />}
      </dialog>
    </>
  );
}
