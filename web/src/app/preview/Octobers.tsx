import { useState } from "react";
import type { Month } from "./diary";
import { Poster } from "./art";
import s from "./preview.module.css";

function firstDay(month: Month) {
  const mixed = month.days.findIndex(day => day.some(w => w.horror) && day.some(w => !w.horror));
  const counts = month.days.map(day => day.length);
  return mixed >= 0 ? mixed : counts.indexOf(Math.max(...counts));
}

function watchCount(n: number) {
  return n + (n === 1 ? " watch" : " watches");
}

function Calendar({ month, years, side, selected, changeYear, select }: {
  month: Month; years: number[]; side: string; selected: number | null;
  changeYear: (year: number) => void; select: (index: number) => void;
}) {
  const { year, days, october } = month;
  const offset = new Date(Date.UTC(year, 9, 1)).getUTCDay();
  const [cursor, setCursor] = useState<number | null>(null);
  const tabStop = cursor ?? firstDay(month);
  return (
    <div className={s.calendar}>
      <div className={s.month}>
        October
        <select aria-label={side + " October year"} value={year} onChange={e => {
          setCursor(null);
          changeYear(Number(e.target.value));
        }}>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </div>
      <div className={s.week} aria-hidden="true">
        {Array.from("SMTWTFS", (d, i) => <span key={i}>{d}</span>)}
      </div>
      <div className={s.days} role="group" aria-label={"October " + year}>
        {days.map((day, i) => {
          const weekday = (offset + i) % 7;
          const horror = day.filter(w => w.horror).length;
          return (
            <button key={i} style={i === 0 ? { gridColumnStart: offset + 1 } : undefined}
              aria-label={"October " + (i + 1) + ", " + year + ", " + watchCount(day.length) + ", " + horror + " horror"}
              aria-pressed={selected === i} tabIndex={tabStop === i ? 0 : -1}
              onFocus={() => setCursor(i)}
              onClick={() => select(i)}
              onKeyDown={e => {
                const move: Record<string, number> = {
                  ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, Home: -weekday, End: 6 - weekday,
                };
                if (!(e.key in move)) return;
                e.preventDefault();
                const next = Math.max(0, Math.min(30, i + move[e.key]));
                e.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
              }}>
              {i + 1}
              <span className={s.marks} aria-hidden="true">
                {day.length > 3 ? <b>×{day.length}</b> :
                  day.map((w, j) => <i key={j} className={w.horror ? s.horror : s.other} />)}
              </span>
            </button>
          );
        })}
      </div>
      <p>{october.total ? (
        <>
          <i className={s.horror} /> <strong>{october.horror}</strong> of {watchCount(october.total)}
          <span className="sr-only"> tagged Horror</span>
        </>
      ) : "No watches logged"}</p>
    </div>
  );
}

export function Octobers({ months }: { months: Month[] }) {
  const latest = months[months.length - 1];
  const peak = months.reduce((a, b) => a.activeDays > b.activeDays ? a : b);
  const [pair, setPair] = useState(peak === latest ? months.slice(-2) : [peak, latest]);
  const [selection, setSelection] = useState({ side: 0, day: firstDay(pair[0]) });
  const current = pair[selection.side];
  const selected = current.days[selection.day];
  return (
    <section aria-label="October calendars">
      <p className={s.intro}>
        Films were logged on {pair.map(m => (m.activeDays === 31 ? "all 31 days" :
          m.activeDays + (m.activeDays === 1 ? " day" : " days")) + " in October " + m.year).join(" and on ")}.
      </p>
      <div className={s.calendars}>
        {pair.map((month, i) => (
          <Calendar key={i} month={month} years={months.map(m => m.year)}
            side={i ? "Second" : "First"} selected={selection.side === i ? selection.day : null}
            changeYear={year => {
              const next = months.find(m => m.year === year)!;
              setPair(pair.map((m, j) => i === j ? next : m === next ? month : m));
              setSelection({ side: i, day: firstDay(next) });
            }}
            select={day => setSelection({ side: i, day })} />
        ))}
      </div>
      <div className={s.key}>
        <i className={s.horror} /> Tagged Horror <i className={s.other} /> Other
        <span>Pick a day to see the films.</span>
      </div>
      <div className={s.detail} aria-live="polite" aria-atomic="true">
        <h2>October {selection.day + 1}, {current.year}</h2>
        {!selected.length && <p>No watches logged.</p>}
        {selected.map(({ film, rating, horror }, i) => (
          <div key={film.tmdb_id + "-" + i} className={s.screening}>
            <Poster film={film} />
            <div>
              <strong>{film.title}</strong> {film.year}
              <p>{horror ? "Horror" : "Other"} · {rating == null ? "Unrated" : rating / 20 + " ★"}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
