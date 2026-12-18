"use client";

import { Check, ChevronDown } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Popover } from "./Popover";

export interface Option {
  value: string;
  label: string;
  sub?: string;
  disabled?: boolean;
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  options: Option[];
  placeholder?: string;
  name?: string;
  id?: string;
  label?: string; // accessible name when no <label> is wired up
  size?: "sm" | "md";
  disabled?: boolean;
  searchable?: boolean;
  invalid?: boolean;
  className?: string;
}

/** Custom listbox. Keyboard: ↑ ↓ Home End Enter Space Esc, plus type-ahead. */
export function Select({ value, onChange, options, placeholder = "Select…", name, id, label, size = "md", disabled, searchable, invalid, className = "" }: Props) {
  const uid = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const typed = useRef({ s: "", t: 0 });
  const canSearch = searchable ?? options.length > 9;

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? options.filter((o) => o.label.toLowerCase().includes(needle) || o.sub?.toLowerCase().includes(needle)) : options;
  }, [options, q]);
  const selected = options.find((o) => o.value === value);

  const close = useCallback(() => { setOpen(false); setQ(""); }, []);
  const openList = () => {
    if (disabled) return;
    const i = shown.findIndex((o) => o.value === value);
    setActive(i >= 0 ? i : 0);
    setOpen(true);
  };
  const choose = (o: Option | undefined) => {
    if (!o || o.disabled) return;
    onChange(o.value);
    close();
    btnRef.current?.focus();
  };

  useEffect(() => {
    if (open && canSearch) searchRef.current?.focus();
  }, [open, canSearch]);
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${uid}-o${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, uid]);

  const move = (d: number) => {
    if (!shown.length) return;
    let i = active;
    for (let n = 0; n < shown.length; n++) {
      i = (i + d + shown.length) % shown.length;
      if (!shown[i].disabled) break;
    }
    setActive(i);
  };

  const onKey = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown": e.preventDefault(); if (open) move(1); else openList(); break;
      case "ArrowUp": e.preventDefault(); if (open) move(-1); else openList(); break;
      case "Home": if (open) { e.preventDefault(); setActive(0); } break;
      case "End": if (open) { e.preventDefault(); setActive(shown.length - 1); } break;
      case "Enter": e.preventDefault(); if (open) choose(shown[active]); else openList(); break;
      case " ": if (!open || !canSearch) { e.preventDefault(); if (open) choose(shown[active]); else openList(); } break;
      case "Tab": if (open) close(); break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !canSearch) {
          const now = Date.now();
          typed.current.s = now - typed.current.t > 600 ? e.key.toLowerCase() : typed.current.s + e.key.toLowerCase();
          typed.current.t = now;
          const i = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.s) && !o.disabled);
          if (i >= 0) { if (open) setActive(i); else onChange(options[i].value); }
        }
    }
  };

  return (
    <>
      <button
        ref={btnRef} type="button" id={id} className={`selectbtn ${size === "sm" ? "sm" : ""} ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={`${uid}-list`} aria-label={label} aria-invalid={invalid || undefined} disabled={disabled}
        onClick={() => (open ? close() : openList())} onKeyDown={onKey}
      >
        <span className={`val ${selected ? "" : "ph"}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown aria-hidden />
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover anchorRef={btnRef} open={open} onClose={close} width="anchor" maxHeight={320} onKeyDown={canSearch ? onKey : undefined}>
        {canSearch && (
          <div className="pop-search">
            <input ref={searchRef} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder="Search…" aria-label="Search options" />
          </div>
        )}
        <div id={`${uid}-list`} role="listbox" aria-label={label}>
          {shown.length === 0 && <div className="pop-empty">No matches</div>}
          {shown.map((o, i) => (
            <div
              key={o.value} id={`${uid}-o${i}`} role="option" aria-selected={o.value === value} aria-disabled={o.disabled} data-active={i === active} className="opt"
              onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)} style={o.disabled ? { opacity: 0.45, cursor: "not-allowed" } : undefined}
            >
              <span>
                {o.label}
                {o.sub && <span className="sub"> · {o.sub}</span>}
              </span>
              {o.value === value && <Check aria-hidden />}
            </div>
          ))}
        </div>
      </Popover>
    </>
  );
}
