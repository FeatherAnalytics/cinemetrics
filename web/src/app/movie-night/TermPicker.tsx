"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Choice } from "./bills";
import s from "./page.module.css";

type Props = { label: string; options: Choice[]; selected: string[]; onChange: (values: string[]) => void };

export function TermPicker({ label, options, selected, onChange }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(-1);
  const term = query.trim().toLowerCase();
  const matches = open ? options.filter(o => o.value.toLowerCase().includes(term)) : [];
  const exact = term && matches.find(o => o.value.toLowerCase() === term);
  const shown = (exact ? [exact, ...matches.filter(o => o !== exact)] : matches).slice(0, 50);
  function toggle(value: string) {
    const removing = selected.includes(value);
    onChange(removing ? selected.filter(v => v !== value) : [...selected, value]);
    setQuery("");
    setIndex(-1);
    input.current?.focus();
    if (removing) close();
  }
  function close() {
    setOpen(false);
    setQuery("");
    setIndex(-1);
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [open]);
  function move(next: number) {
    setOpen(true);
    setIndex(next);
    document.getElementById(id + "-" + next)?.scrollIntoView({block:"nearest"});
  }
  return <div ref={root} className={s.picker} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
    <label htmlFor={id}>{label}</label>
    <div className={s.pickField}>
      <input id={id} ref={input} role="combobox" aria-expanded={open} aria-autocomplete="list"
        aria-controls={id + "-list"} aria-activedescendant={open && shown[index] ? id + "-" + index : undefined}
        autoComplete="off" placeholder={(selected.length ? "Add " : "Any ") + label.toLowerCase()} value={query}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={e => {setQuery(e.target.value); setOpen(true); setIndex(-1);}}
        onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); close(); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const last = (open ? shown.length : Math.min(options.length,50)) - 1;
            move(e.key === "ArrowDown" ? Math.min(last,index+1) : index < 0 ? last : Math.max(0,index-1));
          }
          if (open && e.key === "Enter" && shown[index < 0 ? 0 : index]) {
            e.preventDefault();
            toggle(shown[index < 0 ? 0 : index].value);
          }
          if (e.key === "Tab") close();
        }} />
      <span aria-hidden="true">▾</span>
    </div>
    {selected.length > 0 && <div className={s.chips}>{selected.map(v =>
      <button key={v} type="button" aria-label={"Remove " + v} onClick={() => toggle(v)}>{v} ×</button>)}</div>}
    <div className={s.popup} hidden={!open}>
      <ul id={id + "-list"} aria-label={label} role="listbox" aria-multiselectable="true">
        {shown.map(({value,count},i) => <li key={value} id={id + "-" + i} role="option"
          aria-selected={selected.includes(value)} data-active={i === index}
          onMouseDown={e => e.preventDefault()} onClick={() => toggle(value)}>
          <span>{selected.includes(value) && "✓ "}{value}</span><small>{count} {count === 1 ? "film" : "films"}</small>
        </li>)}
      </ul>
      {!shown.length && <small role="status">No matches</small>}
      {matches.length > shown.length && <small>Type to narrow the list</small>}
    </div>
  </div>;
}
