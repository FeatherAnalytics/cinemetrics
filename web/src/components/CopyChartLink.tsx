"use client";

import { useRef, useState } from "react";
import { useExplorer } from "@/lib/store";
import { useTheme } from "@/lib/theme";

// Read live filters because the address bar can lag behind an edit.
export function CopyChartLink({ anchor, title }: { anchor: string; title: string }) {
  const { tokens } = useTheme();
  const { filters, storyResult, viewUrl } = useExplorer();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = async () => {
    const temporary = filters.selection && filters.selection !== storyResult?.selection;
    if (temporary && !window.confirm("This link will omit your temporary chart selection. Copy it anyway?")) {
      return;
    }
    const url = viewUrl();
    url.hash = anchor;
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable (permissions/insecure context): surface the URL
      // so the user can still copy it by hand.
      window.prompt("Copy this link:", url.href);
    }
  };

  return (
    <button
      onClick={copy}
      aria-label={`Copy link to ${title}`}
      title={`Copy link to ${title}`}
      className="opacity-40 transition-opacity duration-150 hover:opacity-100 focus:opacity-100 group-hover:opacity-70"
      style={{ color: copied ? tokens.accent : tokens.ink.muted }}
    >
      {copied ? (
        <span className="font-mono text-[10px] uppercase tracking-[0.1em]">copied</span>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      )}
    </button>
  );
}
