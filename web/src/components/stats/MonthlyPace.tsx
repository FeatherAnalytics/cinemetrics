"use client";

import { useMemo, useState } from "react";
import { useExplorer } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { computeAvgRating } from "@/lib/stats";
import { calendarDaysPerMonth, MONTH_ABBR, paceLabel } from "@/lib/statsChart";
import { CategoryBars } from "./CategoryBars";
import { accentFor, isPicked, pickWatches } from "./pick";

export function MonthlyPace() {
  const { all, filtered, filters, setSelection } = useExplorer();
  const { tokens } = useTheme();
  const [hover, setHover] = useState<number | null>(null);

  const exposure = useMemo(
    () => calendarDaysPerMonth(all.map((w) => w.date), filters.yearRange),
    [all, filters.yearRange],
  );
  const bars = useMemo(() => {
    const months: (typeof filtered)[] = MONTH_ABBR.map(() => []);
    for (const w of filtered) months[w.d.getUTCMonth()].push(w);
    return months.map((watches, i) => ({
      label: MONTH_ABBR[i],
      watches,
      days: exposure[i],
      value: exposure[i] ? (30 * watches.length) / exposure[i] : 0,
    }));
  }, [filtered, exposure]);

  if (!filtered.length) {
    return <p className="text-sm" style={{ color: tokens.ink.muted }}>No watches in view.</p>;
  }
  const activeIndex = bars.findIndex((bar) => isPicked(bar.watches, filters.selection));
  const shown = hover == null ? null : bars[hover];
  const avg = shown && computeAvgRating(shown.watches).mean;

  return (
    <div>
      <div
        className="mb-1 font-mono text-[10px] uppercase tracking-wider"
        style={{ color: tokens.ink.muted }}
      >
        Watches per 30 days
        {shown && !shown.days && ` · ${shown.label} is outside the log`}
        {shown && shown.days > 0 && (
          <>
            {" · "}{shown.label} · {shown.watches.length}{" "}
            {shown.watches.length === 1 ? "watch" : "watches"} in {shown.days} days
            {avg != null && ` · avg ${(avg / 20).toFixed(1)}★`}
          </>
        )}
      </div>
      <CategoryBars
        bars={bars}
        fmt={paceLabel}
        showMedian={false}
        accent={accentFor(filters.genres, tokens)}
        active={activeIndex >= 0 ? activeIndex : null}
        onHover={setHover}
        onPick={(i) => pickWatches(bars[i].watches, filters.selection, setSelection)}
      />
    </div>
  );
}
