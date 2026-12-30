import { useMemo, useRef, useState } from "react";
import { calendarMonths, type Month } from "./months";
import { useExplorer } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import type { CSSProperties } from "react";
import { wrapTab } from "@/lib/dialog";
import { Octobers } from "./Octobers";
import s from "@/components/home/diary.module.css";

function horrorShare({ total, horror }: Month["october"]) {
  const pct = total ? horror / total * 100 : null;
  return {
    pct,
    style: { left: (pct ?? 0) + "%" },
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

export function Season() {
  const { all } = useExplorer();
  const { tokens } = useTheme();
  const { months, overall } = useMemo(() => calendarMonths(all), [all]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<Month | null>(null);
  return (
    <section className={s.season + " rounded-md border p-4"} style={{ "--accent": tokens.accent, "--muted": tokens.ink.muted, "--line": tokens.ink.grid, borderColor: tokens.ink.grid, background: tokens.surface.card } as CSSProperties}>
      <h2 className="font-display text-lg font-semibold">Spooky season</h2>
      <p>Share of watches tagged Horror across the full diary.</p>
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
            <th scope="row">Overall</th>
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
