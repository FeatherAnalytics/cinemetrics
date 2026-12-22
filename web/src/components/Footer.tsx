"use client";

import { useMemo } from "react";
import { useExplorer } from "@/lib/store";
import { hairline, useTheme } from "@/lib/theme";

const REPO_URL = "https://github.com/FeatherAnalytics/cinemetrics";
// A plain anchor, not <Link>, because the dbt docs page is a static file dropped
// into public/ rather than a route Next knows about — so the basePath is manual.
//
// `index.html` is spelled out rather than relying on directory resolution. GitHub
// Pages would serve /dbt/, but `next dev` redirects it to /dbt and then 404s, so
// the bare directory form breaks the link for anyone running the dev server.
const DBT_DOCS_URL = `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/dbt/index.html`;

export function Footer() {
  const { all } = useExplorer();
  const { tokens } = useTheme();

  const updated = useMemo(() => {
    let max = 0;
    for (const w of all) max = Math.max(max, w.d.getTime());
    if (max === 0) return null;
    return new Date(max).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    });
  }, [all]);

  return (
    <footer
      className="mt-12 border-t pt-6 text-xs"
      style={{
        color: tokens.ink.muted,
        borderColor: hairline(tokens.ink.primary, 12),
      }}
    >
      <p className="max-w-2xl">
        A daily GitHub Action checks my Letterboxd feed and refreshes recommendation candidates.
        When the data changes, dbt and DuckDB rebuild the site data using TMDB and OMDb details.
        The site publishes after validation.
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-[color:var(--foreground)]"
        >
          Source on GitHub
        </a>
        <a
          href={DBT_DOCS_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-[color:var(--foreground)]"
        >
          Data model docs
        </a>
        {updated && (
          <span className="font-mono text-[#67655f]">· last logged watch {updated}</span>
        )}
      </p>
    </footer>
  );
}
