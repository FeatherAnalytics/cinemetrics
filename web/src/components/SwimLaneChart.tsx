"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useExplorer } from "@/lib/store";
import { octoberStory } from "@/lib/stories";
import { primaryGenre } from "@/lib/palette";
import { useTheme } from "@/lib/theme";
import { BrushRectOverlay, rectContains, useDragRect, watchKey } from "@/lib/brush";
import { isSolstice, SunMarker } from "@/lib/solstice";
import { travelLeg, PlaneMarker } from "@/lib/travel";
import { isFav } from "@/lib/fourFavs";
import { heartDim } from "@/lib/heartLens";
import { favColor, StarMarker } from "@/lib/favMarker";
import type { EnrichedWatch } from "@/lib/types";
import { ChartTakeaway } from "./ChartTakeaway";

const MARGIN_LEFT = 55;
const MARGIN_TOP = 8;
const MARGIN_BOTTOM = 30;
const MARGIN_RIGHT = 10;
const LANE_H = 70;
const BASE_WIDTH = 720;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Pt = {
  w: EnrichedWatch;
  x: number;
  y: number;
  color: string;
  op: number;
  r: number;
  sel: boolean;
  unrated: boolean; // no rating: drawn as a hollow ring at the lane midline
};

export function SwimLaneChart() {
  const {
    all,
    filtered,
    yearBounds,
    selectedId,
    setSelected,
    setSelection,
    storyResult,
    heartLens,
    activeStory,
  } = useExplorer();
  const { tokens } = useTheme();
  const [hover, setHover] = useState<{ x: number; y: number; w: EnrichedWatch } | null>(null);
  const [rovingIdx, setRovingIdx] = useState(-1);
  const monthFocus = storyResult?.monthFocus ?? null;
  const showYearMeans = storyResult?.yearMeans ?? false;

  const [startYear, endYear] = yearBounds;
  const nYears = Math.max(1, endYear - startYear + 1);
  const CHART_WIDTH = BASE_WIDTH - MARGIN_LEFT - MARGIN_RIGHT;
  const viewBoxHeight = MARGIN_TOP + nYears * LANE_H + MARGIN_BOTTOM;

  const scroller = useRef<HTMLDivElement>(null);
  const [touchBrush, setTouchBrush] = useState(false);

  useEffect(() => {
    const rail = scroller.current;
    if (!rail || monthFocus == null) return;
    const x = MARGIN_LEFT + ((monthFocus + 0.5) / 12) * CHART_WIDTH;
    rail.scrollLeft = (x / BASE_WIDTH) * rail.scrollWidth - rail.clientWidth / 2;
  }, [monthFocus, CHART_WIDTH]);

  const place = useCallback(
    (w: EnrichedWatch): { x: number; y: number } => {
      const yearIndex = w.d.getUTCFullYear() - startYear;
      const laneTop = MARGIN_TOP + yearIndex * LANE_H;
      const x = MARGIN_LEFT + w.yearFrac * CHART_WIDTH;
      const rating = w.rating ?? 70;
      const y = laneTop + (1 - rating / 100) * LANE_H;
      return { x, y };
    },
    [startYear, CHART_WIDTH],
  );

  const hasSel = selectedId != null;

  const octoberHorror = useMemo(() => {
    const october = filtered.filter((w) => w.d.getUTCMonth() === 9);
    if (october.length < 10 || new Set(october.map((w) => primaryGenre(w.film))).size < 2)
      return null;
    return octoberStory(october);
  }, [filtered]);

  // Geometry is memoized so hover state changes only re-render the tooltip,
  // not the full field of circles.
  const points = useMemo<Pt[]>(() => {
    const filteredSet = new Set(filtered.map(watchKey));
    const ghosts = all.filter((w) => !filteredSet.has(watchKey(w)));
    const pts: Pt[] = [];

    // Ghosts first
    for (const w of ghosts) {
      const { x, y } = place(w);
      pts.push({ w, x, y, color: tokens.ink.muted, op: 0.08, r: 3.5, sel: false, unrated: w.rating == null });
    }

    // Under the heart lens the dot KEEPS its genre color and fades when the film
    // was not hearted, so the hearted films come forward without costing the reader
    // the encoding they already learned. Unrecorded hearts fade with the rest: they
    // all sit in the log's first year, and giving them a gray turned the whole
    // first row into chrome. `SwimLaneHeartBlurb` counts them for the caption.
    const dotColor = (w: EnrichedWatch) => tokens.genre[primaryGenre(w.film)];
    const dotFade = (w: EnrichedWatch) => (heartLens ? heartDim(w) : 1);

    // Active dots
    for (const w of filtered) {
      const { x, y } = place(w);
      const sel = hasSel && w.tmdb_id === selectedId;
      const rating = w.rating ?? 70;
      const unrated = w.rating == null;
      // A story with a month focus spotlights that month; everything else recedes.
      const offFocus = monthFocus != null && w.d.getUTCMonth() !== monthFocus;
      if (sel) {
        pts.push({ w, x, y, color: dotColor(w), op: dotFade(w), r: 5, sel: true, unrated });
      } else {
        const base = 0.35 + 0.6 * (rating / 100);
        const op = (hasSel ? base * 0.3 : base) * (offFocus ? 0.12 : 1);
        pts.push({ w, x, y, color: dotColor(w), op: op * dotFade(w), r: 3.5, sel: false, unrated });
      }
    }

    // Same-day watches with the same rating land on the same pixel and read as
    // one film. Dodge them apart horizontally so a double feature shows two dots.
    const collisions = new Map<string, Pt[]>();
    for (const p of pts) {
      const key = `${p.w.date}|${p.w.rating ?? "u"}`;
      const group = collisions.get(key) ?? [];
      group.push(p);
      collisions.set(key, group);
    }
    for (const group of collisions.values()) {
      if (group.length < 2) continue;
      group.forEach((p, k) => {
        p.x += (k - (group.length - 1) / 2) * 5;
      });
    }

    // Selected on top
    pts.sort((a, b) => Number(a.sel) - Number(b.sel) || a.op - b.op);
    return pts;
  }, [all, filtered, hasSel, selectedId, monthFocus, place, heartLens, tokens]);

  // The circle elements are memoized as JSX so a tooltip show/hide (hover
  // state) doesn't rebuild ~1,500 SVG nodes.
  const circleLayer = useMemo(
    () =>
      points.map((p, i) => {
        const handlers = {
          onMouseEnter: () => setHover({ x: p.x, y: p.y, w: p.w }),
          onMouseLeave: () => setHover(null),
          onClick: () => setSelected(p.w.tmdb_id),
        };
        if (isSolstice(p.w)) {
          // The sun stays recognisable when highlighted but fades with the
          // ghosts when filters exclude it.
          const op = p.op < 0.3 ? 0.35 : Math.max(p.op, 0.9);
          return (
            <g key={i} id={`swim-mark-${i}`} opacity={op} style={{ cursor: "pointer" }} {...handlers}>
              <SunMarker x={p.x} y={p.y} accent={tokens.accent} />
            </g>
          );
        }
        // A profile favorite takes a star instead of a dot, in its genre color.
        // Checked after the solstice sun, which marks one named watch and is the
        // most specific of the three, and BEFORE the plane.
        //
        // The star beating the plane is the owner's call, reversing an earlier
        // one that ran the other way. It decides exactly one watch: The Nice Guys
        // on 2023-10-10, the only favorite in the log ever watched on a travel
        // day. The star wins because it is the rarer fact. Four films out of the
        // whole library carry one, while that date already draws two other darts,
        // so the day still reads as flown without a third. Giving the dart the
        // position instead would leave this the one place on the page where a
        // favorite goes unmarked, which is a worse loss than a cluster of two.
        if (isFav(p.w.tmdb_id)) {
          return (
            <g key={i} id={`swim-mark-${i}`} opacity={p.op} style={{ cursor: "pointer" }} {...handlers}>
              <StarMarker x={p.x} y={p.y} r={p.r + 2.4} fill={favColor(p.w.film, tokens)} />
            </g>
          );
        }
        // A watch flown rather than sat through takes a plane. Faded and lifted
        // exactly like the sun, so a filtered-out flight recedes with the ghosts.
        //
        // In the film's GENRE color, like the favorite star above and unlike an
        // earlier ink version of this mark. The lane encodes two things at once,
        // genre in the hue and rating in the height, and an ink glyph silently
        // drops the first for every watch it replaces. Crimson here means Horror
        // exactly as it does on a dot: the mark says "flown" through its SHAPE,
        // so the color is free to keep doing its own job.
        //
        // `p.color` rather than a fresh genre lookup: the ghost layer builds its
        // points with muted ink, so this follows a filtered-out flight into the
        // background instead of leaving one saturated dart behind.
        const leg = travelLeg(p.w);
        if (leg) {
          const op = p.op < 0.3 ? 0.35 : Math.max(p.op, 0.9);
          return (
            <g key={i} id={`swim-mark-${i}`} opacity={op} style={{ cursor: "pointer" }} {...handlers}>
              <PlaneMarker x={p.x} y={p.y} leg={leg} color={p.color} />
            </g>
          );
        }
        const ring = p.unrated && !p.sel;
        return (
          <circle
            key={i}
            id={`swim-mark-${i}`}
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill={ring ? "none" : p.color}
            fillOpacity={ring ? 0 : p.op}
            stroke={p.sel ? tokens.ui.selected : ring ? p.color : "none"}
            strokeWidth={p.sel ? 2 : ring ? 1 : 0}
            strokeOpacity={ring ? p.op : 1}
            style={{ cursor: "pointer" }}
            {...handlers}
          />
        );
      }),
    [points, setSelected, tokens],
  );

  // Per-year average markers, shown only when a story asks for them (the
  // "getting pickier" trend is invisible dot-by-dot; one line per lane isn't).
  const yearMeanLayer = useMemo(() => {
    if (!showYearMeans) return null;
    const by = new Map<number, { sum: number; n: number }>();
    for (const w of filtered) {
      if (w.rating == null) continue;
      const y = w.d.getUTCFullYear();
      const e = by.get(y) ?? { sum: 0, n: 0 };
      e.sum += w.rating;
      e.n += 1;
      by.set(y, e);
    }
    return [...by.entries()].map(([year, { sum, n }]) => {
      const mean = sum / n;
      const laneTop = MARGIN_TOP + (year - startYear) * LANE_H;
      const y = laneTop + (1 - mean / 100) * LANE_H;
      return (
        <g key={year}>
          <line
            x1={MARGIN_LEFT}
            y1={y}
            x2={MARGIN_LEFT + CHART_WIDTH}
            y2={y}
            stroke={tokens.accent}
            strokeWidth={1.5}
            strokeOpacity={0.45}
            strokeDasharray="7 5"
          />
          <text
            x={MARGIN_LEFT + CHART_WIDTH - 4}
            y={y + 12}
            fill={tokens.accent}
            fontSize={10}
            fontWeight="bold"
            textAnchor="end"
          >
            {Math.round(mean)}
          </text>
        </g>
      );
    });
  }, [showYearMeans, filtered, startYear, CHART_WIDTH, tokens]);

  const { rect, handlers } = useDragRect(
    () => ({ w: BASE_WIDTH, h: viewBoxHeight }),
    (r) => {
      const keys = new Set<string>();
      for (const w of filtered) {
        const { x, y } = place(w);
        if (rectContains(r, x, y)) keys.add(watchKey(w));
      }
      setSelection(keys);
    },
  );

  const plot = (
    <div className="relative min-w-[600px]">
      <svg
        viewBox={`0 0 ${BASE_WIDTH} ${viewBoxHeight}`}
        className="w-full chart-mark"
        style={{ touchAction: touchBrush ? "none" : "auto" }}
        role="group"
        tabIndex={0}
        aria-label="Swim lane chart. Arrow keys navigate marks, Enter selects."
        aria-activedescendant={rovingIdx >= 0 ? `swim-mark-${rovingIdx}` : undefined}
        onKeyDown={(e) => {
          if (!points.length) return;
          if (e.key === "ArrowRight") {
            e.preventDefault();
            setRovingIdx((i) => Math.min(i + 1, points.length - 1));
          } else if (e.key === "ArrowLeft") {
            e.preventDefault();
            setRovingIdx((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (rovingIdx >= 0 && rovingIdx < points.length) {
              setSelected(points[rovingIdx].w.tmdb_id);
            }
          }
        }}
        onFocus={() => { if (rovingIdx < 0) setRovingIdx(0); }}
        {...handlers}
        onPointerDown={(e) => {
          if (e.pointerType !== "touch" || touchBrush) handlers.onPointerDown(e);
        }}
      >
        {/* Lane backgrounds */}
        {Array.from({ length: nYears }, (_, i) => (
          <rect
            key={`bg-${i}`}
            x={MARGIN_LEFT}
            y={MARGIN_TOP + i * LANE_H}
            width={CHART_WIDTH}
            height={LANE_H}
            fill={i % 2 === 0 ? tokens.surface.paper : tokens.surface.card}
          />
        ))}

        {/* Month-focus spotlight band (set by a story). */}
        {monthFocus != null && (
          <rect
            x={MARGIN_LEFT + (monthFocus / 12) * CHART_WIDTH}
            y={MARGIN_TOP}
            width={CHART_WIDTH / 12}
            height={nYears * LANE_H}
            fill={tokens.accent}
            fillOpacity={0.08}
          />
        )}

        {/* Rating guides: faint lines at 75 and 25 inside each lane, so the
            vertical position of a dot reads as a rating, not jitter. Thinner
            than the month dividers — they must recede. */}
        {Array.from({ length: nYears }, (_, i) => {
          const laneTop = MARGIN_TOP + i * LANE_H;
          return [75, 25].map((rating) => (
            <line
              key={`guide-${i}-${rating}`}
              x1={MARGIN_LEFT}
              y1={laneTop + (1 - rating / 100) * LANE_H}
              x2={MARGIN_LEFT + CHART_WIDTH}
              y2={laneTop + (1 - rating / 100) * LANE_H}
              stroke={tokens.ink.grid}
              strokeWidth={0.5}
              strokeOpacity={0.55}
              strokeDasharray="2 3"
            />
          ));
        })}

        {/* Month dividers */}
        {Array.from({ length: 12 }, (_, i) => {
          const x = MARGIN_LEFT + (i / 12) * CHART_WIDTH;
          return (
            <line
              key={`month-div-${i}`}
              x1={x}
              y1={MARGIN_TOP}
              x2={x}
              y2={MARGIN_TOP + nYears * LANE_H}
              stroke={tokens.ink.grid}
              strokeWidth={1}
            />
          );
        })}

        {/* Month labels */}
        {MONTHS.map((m, i) => {
          const x = MARGIN_LEFT + ((i + 0.5) / 12) * CHART_WIDTH;
          return (
            <text
              key={`month-label-${i}`}
              x={x}
              y={MARGIN_TOP + nYears * LANE_H + 18}
              fill={tokens.ink.muted}
              fontSize={11}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {m}
            </text>
          );
        })}

        {/* Year labels */}
        {Array.from({ length: nYears }, (_, i) => {
          const year = startYear + i;
          const y = MARGIN_TOP + i * LANE_H + LANE_H / 2;
          return (
            <text
              key={`year-label-${i}`}
              x={MARGIN_LEFT - 8}
              y={y}
              fill={tokens.ink.primary}
              fontSize={13}
              fontWeight="bold"
              textAnchor="end"
              dominantBaseline="middle"
            >
              {year}
            </text>
          );
        })}

        {/* Points. Unrated watches (no score) draw as a hollow ring at the lane
            midline, so they can't be mistaken for a genuine mid-70s rating. */}
        {circleLayer}

        {/* Story-gated per-year average markers. */}
        {yearMeanLayer}

        {/* Brush rect */}
        <BrushRectOverlay rect={rect} accent={tokens.accent} />
      </svg>

      {/* Hover tooltip */}
      {hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-md px-2 py-1 text-xs shadow"
          style={{
            left: `${(hover.x / BASE_WIDTH) * 100}%`,
            top: `${(hover.y / viewBoxHeight) * 100}%`,
            transform: "translate(-50%, -130%)",
            background: tokens.ink.primary,
            color: tokens.ink.surface,
          }}
        >
          <div className="font-medium">
            {hover.w.film?.title ?? hover.w.tmdb_id}
            {hover.w.film?.year != null ? ` (${hover.w.film.year})` : ""}
          </div>
          {/* A dimmed version of the tooltip's own text color, not a fixed gray:
              the tooltip's background is ink.primary (inverted relative to the
              page), so the muted tone has to invert with it too. */}
          <div style={{ color: tokens.ink.surface, opacity: 0.75 }}>
            {hover.w.d.toISOString().slice(0, 10)} · {primaryGenre(hover.w.film)}
            {hover.w.rating != null ? ` · ${Math.round(hover.w.rating)}` : ""}
            {hover.w.rewatch ? " · rewatch" : ""}
            {isSolstice(hover.w) ? " · summer solstice ☀" : ""}
            {/* The leg is already in the angle of the glyph; the tooltip only has
                to say what the glyph MEANS, which nothing else on the page does. */}
            {travelLeg(hover.w) ? " · watched in the air ✈" : ""}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <figure className="m-0">
      <div className="mb-2 hidden items-center justify-between gap-2 text-xs [@media(any-pointer:coarse)]:flex">
        <span>{touchBrush ? "Drag to select watches" : "Swipe to pan across months"}</span>
        <button
          className="rounded border px-3 py-2"
          aria-pressed={touchBrush}
          onClick={() => setTouchBrush(!touchBrush)}
        >
          {touchBrush ? "Done brushing" : "Brush"}
        </button>
      </div>
      <div ref={scroller} className="overflow-x-auto">{plot}</div>
      {/* Only with no story running. Under a story the annotation above the chart
          is already making that story's point, and a second, unrelated fact
          underneath competes with it: reading "October is 73% horror" beneath a
          story about my ratings rising over time tells the reader nothing about
          either. */}
      {!activeStory && octoberHorror != null && (
        <ChartTakeaway>
          {octoberHorror.headline}.{octoberHorror.subtext && ` ${octoberHorror.subtext}`}
        </ChartTakeaway>
      )}
    </figure>
  );
}

/**
 * The caption under the heart lens.
 *
 * It names the watches that fade for having no heart on record rather than for
 * missing out on one, which is the row a reader is most likely to misread. Both
 * the count and the years are MEASURED, and against `heart` rather than raw
 * `liked`: the heart is one toggle per film, so a sheet-era watch of a film
 * hearted on a later viewing already carries it and does not fade. Counting the
 * raw nulls instead would name more watches than the chart dims.
 */
export function SwimLaneHeartBlurb() {
  const { all } = useExplorer();
  const unrecorded = useMemo(() => {
    let n = 0;
    let lo = Infinity;
    let hi = -Infinity;
    for (const w of all) {
      if (w.heart != null) continue;
      n += 1;
      const y = w.d.getUTCFullYear();
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    return n === 0 ? null : { n, span: lo === hi ? `${lo}` : `${lo} to ${hi}` };
  }, [all]);

  if (unrecorded == null) {
    return <>Films I hearted hold their color. Everything else fades.</>;
  }
  return (
    <>
      Films I hearted hold their color. Everything else fades, and {unrecorded.span} with it:{" "}
      {unrecorded.n} watches there predate the heart entirely.
    </>
  );
}
