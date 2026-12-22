"use client";

import { useMemo } from "react";
import { useExplorer } from "@/lib/store";
import {
  computeAvgRating,
  computeAvgRuntime,
  computeRewatchShare,
  computeScreenTime,
  formatScreenTime,
} from "@/lib/stats";
import { fmt1 } from "@/lib/format";
import { useTheme } from "@/lib/theme";

/**
 * The tiles' third subtext line, which only has content while a filter is on.
 *
 * Always rendered, so the line's height is reserved whether or not it says
 * anything. Rendering it conditionally made the whole sidebar grow a few pixels
 * the moment a filter was applied, which shifted every control below it — the
 * panel jumping under the cursor as you click a genre chip.
 *
 * A non-breaking space rather than `visibility: hidden`, so the reserved height
 * is exactly one line of this type at this size and cannot drift from the real
 * line's.
 */
function PctLine({ children }: { children: string | null }) {
  const { tokens } = useTheme();
  return (
    <div className="font-mono text-[9px]" style={{ color: tokens.ink.muted }}>
      {children ?? " "}
    </div>
  );
}

export function StatBar() {
  const { all, filtered } = useExplorer();
  const { tokens } = useTheme();

  const stats = useMemo(() => {
    const totalMin = computeScreenTime(filtered);
    const allMin = computeScreenTime(all);
    const screen = formatScreenTime(totalMin);
    const rating = computeAvgRating(filtered);
    const isFiltered = filtered.length < all.length;
    const screenPct = allMin > 0 ? Math.round((totalMin / allMin) * 100) : 100;
    const watchPct = all.length > 0 ? Math.round((filtered.length / all.length) * 100) : 100;
    return {
      screen,
      watchCount: filtered.length,
      rating,
      isFiltered,
      screenPct,
      watchPct,
      avgRuntime: computeAvgRuntime(filtered),
      rewatchShare: computeRewatchShare(filtered),
    };
  }, [all, filtered]);

  // Standard deviation: how spread out the ratings are. Labeled "sd" explicitly
  // because the headline figure already carries a bare ±, which is the confidence
  // interval of the mean. Different quantity, so it needs a different label.
  const spread =
    stats.rating.sd != null && stats.rating.sd > 0
      ? `±${Math.round(stats.rating.sd)} sd`
      : null;

  const ratingDisplay = stats.rating.mean != null
    ? stats.rating.ci != null && stats.rating.ci <= 5
      ? `${Math.round(stats.rating.mean)} ±${fmt1(Math.round(stats.rating.ci * 10) / 10)}`
      : `${Math.round(stats.rating.mean)}`
    : "—";

  return (
    <div
      className="flex justify-between gap-2 pt-2"
    >
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight lg:text-xl" style={{ color: tokens.accent }}>
          {stats.screen.value}<span className="text-sm font-normal lg:text-base"> {stats.screen.unit}</span>
        </div>
        <div className="font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: tokens.ink.muted }}>
          screen time
        </div>
        {stats.avgRuntime != null && (
          <div className="font-mono text-[9px]" style={{ color: tokens.ink.muted }}>
            {Math.round(stats.avgRuntime)} min avg
          </div>
        )}
        <PctLine>{stats.isFiltered ? `${stats.screenPct}% of total` : null}</PctLine>
      </div>
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight lg:text-xl" style={{ color: tokens.ink.primary }}>{stats.watchCount}</div>
        <div className="font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: tokens.ink.muted }}>
          watches
        </div>
        {stats.rewatchShare != null && (
          <div className="font-mono text-[9px]" style={{ color: tokens.ink.muted }}>
            {Math.round(stats.rewatchShare * 100)}% rewatches
          </div>
        )}
        <PctLine>{stats.isFiltered ? `${stats.watchPct}% of total` : null}</PctLine>
      </div>
      <div className="min-w-0">
        <div className="text-lg font-bold leading-tight lg:text-xl" style={{ color: tokens.ink.primary }}>{ratingDisplay}</div>
        <div className="font-mono text-[9px] uppercase tracking-[0.1em]" style={{ color: tokens.ink.muted }}>
          avg rating
        </div>
        {spread && <div className="font-mono text-[9px]" style={{ color: tokens.ink.muted }}>{spread}</div>}
        <PctLine>{null}</PctLine>
      </div>
    </div>
  );
}
