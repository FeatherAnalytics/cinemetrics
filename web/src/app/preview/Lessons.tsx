import { useRef, useState } from "react";
import type { Diary, Month } from "./diary";
import { sliceStops } from "@/lib/posterSlice";
import { wrapTab } from "@/lib/dialog";
import { Octobers } from "./Octobers";
import { PosterStrip } from "./Strip";
import s from "./preview.module.css";

export function FiveStars({ fives }: Pick<Diary, "fives">) {
  const [watches, setWatches] = useState(false);
  const strips = watches ? fives.flatMap(group => Array.from({ length: group.count }, () => group)) : fives;
  const count = strips.length;
  const unit = watches ? (count === 1 ? "watch" : "watches") : (count === 1 ? "film" : "films");
  return (
    <section className={s.fives}>
      <h2 id="five-stars">How many films scored 100/100?</h2>
      <div className={s.switch} role="radiogroup" aria-labelledby="five-stars">
        {["Count films", "Count watches"].map((label, i) => (
          <label key={label}>
            <input type="radio" name="count" checked={watches === Boolean(i)} onChange={() => setWatches(Boolean(i))} />
            {label}
          </label>
        ))}
      </div>
      <p className={s.result} aria-live="polite" aria-atomic="true">
        <strong>{count}</strong> {unit}
      </p>
      <PosterStrip label={unit + " rated 100/100"} items={strips} caption={i => {
        const n = strips[i].count;
        return n + (n === 1 ? " watch" : " watches") + " rated 100/100";
      }}>
        <div className={s.strips} aria-hidden="true">
          {fives.flatMap(({ film, count }) => {
            const stops = sliceStops(film.slice);
            const background = stops.length ? "linear-gradient(" + stops.join(",") + ")" : "var(--muted)";
            return Array.from({ length: count }, (_, i) => (
              <i key={film.tmdb_id + "-" + i} style={{ background, flexGrow: watches || !i ? 1 : 0 }} />
            ));
          })}
        </div>
      </PosterStrip>
    </section>
  );
}

function horrorShare({ total, horror }: Month["october"]) {
  const pct = total ? horror / total * 100 : null;
  return {
    pct,
    style: { left: (pct ?? 0) + "%", width: 5 + Math.sqrt(total) },
    label: pct == null ? "No watches" : (
      <div className={s.share}><b>{Math.round(pct)}%</b> <span>{horror}/{total}</span></div>
    ),
  };
}

function Shares({ october, other }: Pick<Month, "october" | "other">) {
  const a = horrorShare(october);
  const b = horrorShare(other);
  return (
    <>
      <td aria-hidden="true">
        <div className={s.rail}>
          {a.pct != null && b.pct != null &&
            <span style={{ left: Math.min(a.pct, b.pct) + "%", width: Math.abs(b.pct - a.pct) + "%" }} />}
          {/* Draw the ring around the filled dot even when both shares coincide. */}
          {b.pct != null && <i className={s.backing} style={b.style} />}
          {a.pct != null && <i className={s.solid} style={a.style} />}
          {b.pct != null && <i className={s.ring} style={b.style} />}
        </div>
      </td>
      <td>{a.label}</td>
      <td>{b.label}</td>
    </>
  );
}

export function Season({ months, overall }: { months: Month[]; overall: NonNullable<Diary["overall"]> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Month | null>(null);
  return (
    <section className={s.season}>
      <h2>Is October really horror season?</h2>
      <p>Larger dots mean more watches. Choose a year to compare calendars.</p>
      <table aria-label="Share of watches tagged Horror">
        <thead>
          <tr>
            <th>Year</th>
            <th aria-hidden="true"><div className={s.axis}><span>0%</span><span>50%</span><span>100%</span></div></th>
            <th><i className={s.solid} /> October</th>
            <th><i className={s.ring} /> Other months</th>
          </tr>
        </thead>
        <tbody>
          {months.map(month => (
            <tr key={month.year}>
              <th scope="row">
                <button aria-label={"Open October " + month.year + " calendar"} aria-haspopup="dialog"
                  onClick={e => {
                    e.currentTarget.focus();
                    setSelected(month);
                    dialog.current?.showModal();
                  }}>
                  {month.year} <span aria-hidden="true">↗</span>
                </button>
              </th>
              <Shares {...month} />
            </tr>
          ))}
          <tr>
            <th scope="row">All years</th>
            <Shares {...overall} />
          </tr>
        </tbody>
      </table>
      <dialog ref={dialog} className={s.dialog} aria-labelledby="calendar-title"
        onKeyDown={wrapTab} onClose={() => setSelected(null)}>
        <div className={s.heading}>
          <h3 id="calendar-title">October calendars</h3>
          <button onClick={() => dialog.current?.close()}>Close <span aria-hidden="true">×</span></button>
        </div>
        {selected && <Octobers months={months} initial={selected} />}
      </dialog>
    </section>
  );
}
