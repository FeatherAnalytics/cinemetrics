import type { KeyboardEvent } from "react";

// Native modal dialogs still let Tab visit the browser chrome at either end.
export function wrapTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab") return;
  const controls = event.currentTarget.querySelectorAll<HTMLElement>(
    "button, input, select, textarea, a[href], summary, [tabindex]",
  );
  const stops = [...controls].filter((el) =>
    el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length > 0
  );
  const first = stops[0];
  const last = stops.at(-1);
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}
