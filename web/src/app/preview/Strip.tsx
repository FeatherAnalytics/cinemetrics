import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Poster } from "./art";
import type { Title } from "./diary";
import s from "./preview.module.css";

// One keyboard stop per strip, even when two watches land just a few pixels apart.
export function Strip({ label, positions, describe, detail, children }: {
  label: string;
  positions: number[];
  describe: (i: number) => string;
  detail: (i: number) => ReactNode;
  children: ReactNode;
}) {
  const [cursor, setCursor] = useState(0);
  const [open, setOpen] = useState(false);
  const last = positions.length - 1;
  const index = Math.min(cursor, last);

  // A mouse can open the detail without moving keyboard focus.
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);

  function select(i: number) {
    setCursor(Math.max(0, Math.min(i, last)));
    setOpen(true);
  }

  function point(e: PointerEvent<HTMLDivElement>) {
    // Watches on the same date can have different ratings.
    if (e.target instanceof HTMLElement && e.target.dataset.watchIndex != null) {
      select(Number(e.target.dataset.watchIndex));
      return;
    }
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    select(positions.reduce((best, p, i) => Math.abs(p - x) < Math.abs(positions[best] - x) ? i : best, 0));
  }

  return (
    <div className={s.strip} style={{ "--x": positions[index] * 100 + "%" } as CSSProperties} onPointerLeave={e => {
      if (e.pointerType === "mouse") setOpen(false);
    }}>
      <div role="slider" tabIndex={0} aria-label={label}
        aria-valuemin={1} aria-valuemax={positions.length} aria-valuenow={index + 1}
        aria-valuetext={describe(index)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onPointerDown={point} onPointerCancel={() => setOpen(false)}
        onPointerMove={e => { if (e.pointerType === "mouse") point(e); }}
        onKeyDown={e => {
          const next: Record<string, number> = {
            ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
            PageUp: index + 10, PageDown: index - 10, Home: 0, End: last,
          };
          if (!(e.key in next)) return;
          e.preventDefault();
          select(next[e.key]);
        }}>
        {children}
      </div>
      {open && (
        <div className={s.tip} onPointerDown={e => e.preventDefault()}>
          <button tabIndex={-1} aria-label="Previous" disabled={!index} onClick={() => select(index - 1)}>‹</button>
          <div>{detail(index)}</div>
          <button tabIndex={-1} aria-label="Next" disabled={index === last} onClick={() => select(index + 1)}>›</button>
        </div>
      )}
    </div>
  );
}

export function PosterStrip({ label, items, caption, children }: {
  label: string;
  items: { film: Title }[];
  caption: (i: number) => string;
  children: ReactNode;
}) {
  return (
    <Strip label={label} positions={items.map((_, i) => (i + .5) / items.length)}
      describe={i => {
        const { film } = items[i];
        return film.title + " (" + film.year + "), " + caption(i);
      }}
      detail={i => {
        const { film } = items[i];
        return <>
          <Poster key={film.tmdb_id} film={film} />
          <span><strong>{film.title}</strong> ({film.year})<small>{caption(i)}</small></span>
        </>;
      }}>
      {children}
    </Strip>
  );
}
