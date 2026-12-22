"use client";

import { useExplorer } from "@/lib/store";
import { ratingBand } from "@/lib/stories";
import { useTheme, hairline } from "@/lib/theme";
import storyStats from "../../../public/data/story-stats.json";

function pLabel(p: number): string {
  if (p < 0.01) return "p < 0.01";
  return `p = ${p.toFixed(2)}`;
}

export function RatingDriversPanel() {
  const { all, filtered } = useExplorer();
  const { tokens } = useTheme();
  const headline = ratingBand(filtered);
  if (!headline) return <p>Too few ratings in view to summarize.</p>;
  const rows = [
    { label: "Month", test: storyStats.kruskal_month },
    { label: "Genre", test: storyStats.kruskal_genre },
    { label: "Weekday", test: storyStats.kruskal_weekday },
  ].filter(({ test }) => test.groups >= 2);
  return (
    <div
      className="rounded-md border p-4"
      style={{
        background: "var(--surface-card)",
        borderColor: hairline(tokens.ink.primary, 9),
      }}
    >
      <p className="mb-3 text-sm" style={{ color: tokens.ink.secondary }}>
        {headline} in this view.
      </p>
      {filtered.length === all.length && rows.length > 0 && (
        <table className="w-full text-[12px]" style={{ color: tokens.ink.secondary }}>
          <caption className="mb-1 text-left">
            First Watch only · Kruskal–Wallis tests of rating distributions
          </caption>
          <tbody>
            {rows.map(({ label, test }) => (
              <tr key={label}>
                <th scope="row" className="py-1 text-left font-medium">{label}</th>
                <td>{test.n} ratings</td>
                <td className="text-right font-mono">{pLabel(test.p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
