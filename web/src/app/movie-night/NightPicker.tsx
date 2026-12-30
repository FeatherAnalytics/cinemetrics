"use client";

import { useEffect, useMemo, useState } from "react";
import { Poster } from "@/components/home/art";
import { movieCollections, decadeOf, defaults, duration, makeBills, rotationLimit, shortestPair, choices, shortestRuntime, drawOrder, type Bill, type Filters, type NightFilm } from "./bills";
import { TermPicker } from "./TermPicker";
import s from "./page.module.css";

const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a,b) => a.localeCompare(b));

function recovery(catalog: NightFilm[], filters: Filters): [string, Partial<Filters>][] {
  const changes: [string, Partial<Filters>][] = [
    ["Include all languages", { english: false }],
    ["Include all certifications", { family: false }], ["Include all decades", { decade: "" }],
    ["Include all genres", { genre: "" }],
  ];
  const shortest = shortestRuntime(catalog, filters);
  if (Number.isFinite(shortest)) changes.unshift(["Allow " + duration(shortest), { minutes: shortest }]);
  for (const facet of ["people", "keywords"] as const) {
    for (const value of filters[facet]) changes.unshift(["Remove " + value, { [facet]: filters[facet].filter(v => v !== value) }]);
  }
  const fixes = changes.filter(([, patch]) => shortestRuntime(catalog, { ...filters, ...patch }) <= (patch.minutes ?? filters.minutes)).slice(0, 2);
  if (fixes.length || !catalog.length) return fixes;
  const min = Math.min(...catalog.map(film => film.minutes));
  return [["Reset filters and allow " + duration(Math.max(min, filters.minutes)),
    { ...defaults, english: false, minutes: Math.max(min, filters.minutes) }]];
}

export function NightPicker({ catalog }: { catalog: NightFilm[] }) {
  const [saved, setFilters] = useState(defaults);
  const menu = useMemo(() => movieCollections(catalog), [catalog]);
  const [selection, setSelection] = useState<{name: string; minutes: number} | null>(null);
  const collection = menu.find(item => item.name === selection?.name);
  const f = useMemo(() => selection ? { ...defaults, english: false, minutes: selection.minutes } : saved, [selection, saved]);
  const notes = [];
  if (collection) {
    if (saved.english && collection.films.some(film => !film.english)) notes.push("Includes all languages.");
    if (f.minutes > saved.minutes) notes.push("Time extended to " + duration(f.minutes) + ".");
    const paused = [saved.genre, ...saved.people, ...saved.keywords, saved.decade, saved.family && "G / PG"].filter(Boolean);
    if (paused.length) notes.push("Paused for this collection: " + paused.join(", ") + ".");
  }
  const people = useMemo(() => choices(catalog, f, "people"), [catalog, f]);
  const keywords = useMemo(() => choices(catalog, f, "keywords"), [catalog, f]);
  const pool = useMemo(() => {
    const preview = f.people.length || f.keywords.length ? null : makeBills(catalog, f, collection);
    return { preview, shuffle: () => drawOrder(preview ?? makeBills(catalog, f, collection)) };
  }, [catalog, f, collection]);
  const [draw, setDraw] = useState<{source: typeof pool; order: Bill[]} | null>(null);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setDraw({source: pool, order: pool.shuffle()}));
    return () => cancelAnimationFrame(frame);
  }, [pool]);
  function change(patch: Partial<Filters>, savedPatch = patch) {
    if (selection && patch.minutes !== undefined) setSelection({ ...selection, minutes: patch.minutes });
    setFilters(current => ({ ...current, ...savedPatch }));
    setIndex(0);
  }

  const deck = draw?.source === pool ? draw.order : null;
  const fits = deck ?? pool.preview ?? draw?.order ?? [];
  const bill = fits[index];
  const limited = (f.people.length > 0 || f.keywords.length > 0) && fits.length === rotationLimit;
  const single = !!deck && bill?.films.length === 1;
  const pairMinutes = useMemo(() => (f.people.length || f.keywords.length) && single
    ? shortestPair(catalog, f) : Infinity, [catalog, f, single]);
  const years = catalog.flatMap(film => film.year ?? []).sort((a,b) => a - b);
  const decades = [...new Set(years.map(decadeOf))];
  return <>
    <div className={s.filters}>
      <fieldset className={s.time}><legend>Time available</legend>
        <label><input aria-label="Hours" type="number" min="0" value={Math.floor(f.minutes / 60) || ""} placeholder="0"
          onChange={e => change({ minutes: Math.max(0, Math.floor(Number(e.target.value))) * 60 + saved.minutes % 60 })} />h</label>
        <label><input aria-label="Minutes" type="number" min="0" max="59" value={f.minutes % 60 || ""} placeholder="0"
          onChange={e => {
            const typed = Math.max(0, Math.min(59, Math.floor(Number(e.target.value))));
            change({ minutes: Math.floor(f.minutes / 60) * 60 + typed }, { minutes: Math.floor(saved.minutes / 60) * 60 + typed });
          }} />m</label>
      </fieldset>
      <label>Collection<select value={collection?.name ?? ""} onChange={e => {
        const next = menu.find(item => item.name === e.target.value);
        setSelection(next ? { name: next.name, minutes: Math.max(saved.minutes, next.minimum) } : null);
        setIndex(0);
      }}>
        <option value="">All films</option>
        {[false,true].map(exact => {
          const items = menu.filter(item => item.exact === exact);
          return items.length > 0 && <optgroup key={String(exact)} label={exact ? "Named sets" : "Collections"}>
            {items.map(item => <option key={item.name} value={item.name}>{item.name} ({item.films.length})</option>)}
          </optgroup>;
        })}
      </select></label>
      {!collection && <>
      <label>Genre<select value={f.genre} onChange={e => change({ genre: e.target.value })}><option value="">Any genre</option>
        {sorted(catalog.flatMap(film => film.genres)).map(g => <option key={g}>{g}</option>)}</select></label>
      <TermPicker label="Person" options={people} selected={f.people} onChange={values => change({people:values})} />
      <TermPicker label="Keyword" options={keywords} selected={f.keywords} onChange={values => change({keywords:values})} />
      </>}
    </div>
    {collection ? <p className={s.note}>{notes.join(" ")}</p> : <details className={s.more}><summary>More filters <span>{[!f.english && "All languages", f.decade, f.family && "G / PG"].filter(Boolean).join(" · ")}</span></summary>
      <div><label>Language<select value={f.english ? "en" : "all"} onChange={e => change({english: e.target.value === "en"})}>
        <option value="en">English</option><option value="all">All languages</option></select></label>
        <label>Decade<select value={f.decade} onChange={e => change({ decade: e.target.value })}><option value="">Any decade</option>
          {decades.map(d => <option key={d}>{d}</option>)}</select></label>
        <label className={s.check}><input type="checkbox" checked={f.family} onChange={e => change({ family: e.target.checked })} />Family-friendly (G / PG)</label>
      </div>
    </details>}
    <div className={s.draw}>
      <span>{fits.length} {fits.length === 1 ? "option" : "options"}{limited && " in this rotation"}</span>
      <button disabled={!deck || fits.length < 2} onClick={() => {
        if (limited && index + 1 === fits.length) setDraw({ source: pool, order: pool.shuffle() });
        setIndex(i => (i + 1) % fits.length);
      }}>Show another</button>
      {Number.isFinite(pairMinutes) && <button onClick={() => change({ minutes: pairMinutes })}>Allow {duration(pairMinutes)} for two films</button>}
    </div>
    <p className="sr-only" role="status" aria-atomic="true">{deck && (bill
      ? [...notes, bill.films.map(film => film.title).join(", "), duration(bill.minutes), bill.reason].join(" ")
      : collection ? "This collection needs " + duration(collection.minimum) : "No films fit these filters.")}</p>
    {bill ? <section aria-label="Movie night selection" className={s.bill} data-mixed={fits.some(b => b.films.length === 3)} style={{visibility: deck ? undefined : "hidden"}}>
      <div className={s.byline}><h2>{bill.reason}</h2>
        <span>{duration(bill.minutes)} total · {duration(f.minutes - bill.minutes)} spare</span></div>
      <div className={s.posters} data-count={bill.films.length} data-long={bill.films.length >= 4}>{bill.films.map(film =>
        <a key={film.tmdb_id} href={"https://letterboxd.com/tmdb/" + film.tmdb_id + "/"}>
          <div className={s.art}>{deck && <Poster film={film} />}</div>
          <div><h3>{film.title}</h3><small>{[film.year, duration(film.minutes)].filter(Boolean).join(" · ")} · <span aria-hidden="true">Avg {film.stars.toFixed(1)} ★</span><span className="sr-only">Average rating {film.stars.toFixed(1)} stars</span></small>
            <span className="sr-only"> on Letterboxd</span></div>
        </a>)}</div>
      <p className={s.logged}>{bill.date && <>Logged on the same day · <time dateTime={bill.date}>{dateLabel.format(Date.parse(bill.date))}</time></>}</p>
    </section> : (deck || pool.preview) && <section className={s.empty}><h2>{collection ? "This collection needs more time" : (catalog.length ? "No films fit these filters" : "No films qualify yet")}</h2>
      {collection ? <button onClick={() => change({minutes: collection.minimum})}>Allow {duration(collection.minimum)}</button> : recovery(catalog, f).map(([text, patch]) => <button key={text} onClick={() => change(patch)}>{text}</button>)}</section>}
  </>;
}
