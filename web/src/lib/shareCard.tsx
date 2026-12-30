import { ImageResponse } from "next/og";
import dataset from "../../public/data/cinemetrics.json";
import { INK, ACCENT } from "@/lib/palette";
import { datasetCounts, eyebrow, summaryLine } from "@/lib/summary";

const { startYear, endYear, years, filmCount } = datasetCounts(dataset);
const LINE = summaryLine(years, filmCount);

const size = { width: 1200, height: 630 };

export function shareCard(page: "home" | "explore" | "movie-night") {
  const description = {
    home: LINE, explore: "Explore the charts, stories and recommendations.",
    "movie-night": "Movie night · Choose films from the diary to fit your evening.",
  }[page];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          background: INK.surface,
          padding: "0 80px",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: 30,
            letterSpacing: 8,
            textTransform: "uppercase",
            color: INK.muted,
          }}
        >
          {eyebrow(startYear, endYear)}
        </div>

        {/* Baseline-aligned so the accent period sits on the wordmark's baseline
            rather than the line box's. */}
        <div style={{ display: "flex", alignItems: "baseline", marginTop: 28 }}>
          <div style={{ fontSize: 150, color: INK.primary, letterSpacing: -4 }}>
            cinemetrics
          </div>
          <div style={{ fontSize: 150, color: ACCENT, letterSpacing: -4 }}>.</div>
        </div>

        <div
          style={{
            display: "flex",
            marginTop: 24,
            maxWidth: 960,
            fontSize: 40,
            lineHeight: 1.35,
            color: INK.secondary,
          }}
        >
          {description}
        </div>

        <div style={{ display: "flex", marginTop: 56, fontSize: 26, color: INK.muted }}>
          featheranalytics.dev/cinemetrics{page === "home" ? "" : "/" + page}
        </div>
      </div>
    ),
    size,
  );
}
