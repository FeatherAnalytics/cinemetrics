import { useState } from "react";
import type { Diary, Period } from "./diary";
import { sliceStops } from "@/lib/posterSlice";
import s from "./preview.module.css";

function Switch({ options, second, change }: {
  options: [string, string]; second: boolean; change: (value: boolean) => void;
}) {
  return (
    <div className={s.switch}>
      {options.map((label, i) => (
        <label key={label}>
          <input type="radio" name={options[0]} checked={second === Boolean(i)} onChange={() => change(Boolean(i))} />
          {label}
        </label>
      ))}
    </div>
  );
}

function FiveStars({ fives }: Pick<Diary, "fives">) {
  const [films, setFilms] = useState(false);
  const total = fives.reduce((sum, group) => sum + group.count, 0);
  const count = films ? fives.length : total;
  const unit = films ? (count === 1 ? "film" : "films") : (count === 1 ? "watch" : "watches");
  return (
    <fieldset>
      <legend>How many five-star films?</legend>
      <Switch options={["Count watches", "Count films"]} second={films} change={setFilms} />
      <p className={s.result} aria-live="polite" aria-atomic="true">
        <strong>{count}</strong> {unit}
      </p>
      <div className={s.strips} aria-hidden="true">
        {fives.map(({ film, count }) => {
          const stops = sliceStops(film.slice);
          const background = stops.length ? "linear-gradient(" + stops.join(",") + ")" : "var(--muted)";
          return (
            <div key={film.tmdb_id} style={{ flexGrow: films ? 1 : count }}>
              {Array.from({ length: count }, (_, i) => (
                <i key={i} style={{ background, flexGrow: films && i > 0 ? 0 : 1 }} />
              ))}
            </div>
          );
        })}
      </div>
      <p>Each strip comes from a poster. {total === fives.length
        ? "No film earned five stars twice."
        : "Counting films brings repeat five-star ratings together."}</p>
    </fieldset>
  );
}

function share(row: Period["october"]) {
  return row.total ? Math.round(100 * row.horror / row.total) : null;
}

function gapChange(periods: Period[]) {
  if (periods.length !== 2) return null;
  const [before, after] = periods.map(p => p.october.total >= 5 && p.other.total >= 5
    ? Math.round(100 * Math.abs(p.october.horror / p.october.total - p.other.horror / p.other.total))
    : null);
  if (before == null || after == null || before === after) return null;
  const verb = after < before ? "narrowed" : "widened";
  return `The gap ${verb} from ${before} to ${after} percentage ${after === 1 ? "point" : "points"}.`;
}

function Season({ overall, periods }: { overall: Period; periods: Period[] }) {
  const [split, setSplit] = useState(false);
  const change = split ? gapChange(periods) : null;
  return (
    <fieldset>
      <legend>Is October really horror season?</legend>
      {periods.length > 1 && <Switch options={["All years", "By period"]} second={split} change={setSplit} />}
      <div aria-live="polite" aria-atomic="true">
        {(split ? periods : [overall]).map(period => (
          <div className={s.period} key={period.start}>
            <strong>{period.start}{period.start !== period.end && "–" + period.end}</strong>
            {([period.october, period.other]).map((row, i) => {
              const pct = share(row);
              return (
                <div key={i} className={s.bar}>
                  <span>{i ? "Other months" : "October"}</span>
                  <div aria-hidden="true"><i style={{ width: (pct ?? 0) + "%" }} /></div>
                  {pct == null ? "No watches" : <span>{row.horror}/{row.total} <b>{pct}%</b></span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <p>Share of watches tagged Horror. {change ?? "Years are grouped by whether horror accounted for at least half of October’s watches."}</p>
    </fieldset>
  );
}

export function Lessons({ fives, overall, periods }: Pick<Diary, "fives" | "overall" | "periods">) {
  if (!fives.length && !overall) return null;
  return (
    <section className={s.lessons}>
      <h2>Behind the numbers</h2>
      <div>
        {fives.length > 0 && <FiveStars fives={fives} />}
        {overall && <Season overall={overall} periods={periods} />}
      </div>
    </section>
  );
}
