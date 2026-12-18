"use client";

import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { PRESETS, addDays, fmtDate, monthGrid, monthLabel, presetRange, type Range } from "@/lib/dates";
import { Popover } from "./Popover";

const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

interface CalProps {
  today: string;
  /** month shown initially (ISO date) */
  seed: string;
  selected?: string;
  rangeFrom?: string;
  rangeTo?: string;
  min?: string;
  max?: string;
  onPick: (iso: string) => void;
  onHover?: (iso: string | null) => void;
  hover?: string | null;
}

function Calendar({ today, seed, selected, rangeFrom, rangeTo, min, max, onPick, onHover, hover }: CalProps) {
  const [ym, setYm] = useState({ y: Number(seed.slice(0, 4)), m: Number(seed.slice(5, 7)) - 1 });
  const [focus, setFocus] = useState(selected ?? rangeFrom ?? (seed.slice(0, 7) === today.slice(0, 7) ? today : seed.slice(0, 7) + "-01"));
  const gridRef = useRef<HTMLDivElement>(null);
  const cells = monthGrid(ym.y, ym.m);

  const go = (d: number) => {
    const n = ym.m + d;
    setYm({ y: ym.y + Math.floor(n / 12), m: ((n % 12) + 12) % 12 });
  };
  const disabled = (iso: string) => (!!min && iso < min) || (!!max && iso > max);

  const moveFocus = (iso: string) => {
    setFocus(iso);
    setYm({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`)?.focus());
  };
  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) { e.preventDefault(); moveFocus(addDays(focus, map[e.key])); }
    else if (e.key === "PageDown") { e.preventDefault(); moveFocus(addDays(focus, 30)); }
    else if (e.key === "PageUp") { e.preventDefault(); moveFocus(addDays(focus, -30)); }
    else if (e.key === "Home") { e.preventDefault(); moveFocus(addDays(focus, -((new Date(focus + "T00:00:00Z").getUTCDay() + 6) % 7))); }
  };

  const lo = rangeFrom && !rangeTo && hover ? (hover < rangeFrom ? hover : rangeFrom) : rangeFrom;
  const hi = rangeFrom && !rangeTo && hover ? (hover < rangeFrom ? rangeFrom : hover) : rangeTo;

  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" className="iconbtn" onClick={() => go(-1)} aria-label="Previous month"><ChevronLeft /></button>
        <b aria-live="polite">{monthLabel(ym.y, ym.m)}</b>
        <button type="button" className="iconbtn" onClick={() => go(1)} aria-label="Next month"><ChevronRight /></button>
      </div>
      <div className="cal-grid" role="grid" aria-label={monthLabel(ym.y, ym.m)} ref={gridRef} onKeyDown={onKey} onMouseLeave={() => onHover?.(null)}>
        {DOW.map((d) => <div key={d} className="cal-dow" role="columnheader">{d}</div>)}
        {cells.map((iso, i) =>
          iso ? (
            <button
              key={iso} type="button" role="gridcell" data-iso={iso} tabIndex={iso === focus ? 0 : -1} disabled={disabled(iso)} aria-label={fmtDate(iso)} aria-selected={iso === selected || iso === rangeFrom || iso === rangeTo}
              className={`cal-day ${iso === today ? "today" : ""} ${iso === selected ? "sel" : ""} ${lo && hi && iso >= lo && iso <= hi ? "inr" : ""} ${iso === lo || iso === hi ? "edge" : ""}`}
              onClick={() => onPick(iso)} onMouseEnter={() => onHover?.(iso)} onFocus={() => setFocus(iso)}
            >
              {Number(iso.slice(8))}
            </button>
          ) : (
            <span key={`b${i}`} />
          ),
        )}
      </div>
    </div>
  );
}

interface DPProps {
  value: string;
  onChange: (iso: string) => void;
  today: string;
  name?: string;
  id?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  clearable?: boolean;
  size?: "sm" | "md";
  invalid?: boolean;
  label?: string;
}

export function DatePicker({ value, onChange, today, name, id, min, max, placeholder = "Select date", clearable, size = "md", invalid, label }: DPProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <div style={{ position: "relative" }}>
        <button ref={ref} id={id} type="button" className={`datebtn ${size === "sm" ? "sm" : ""} ${invalid ? "invalid" : ""}`} aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => setOpen((o) => !o)}>
          <span className={`val ${value ? "" : "ph"}`}>{value ? fmtDate(value) : placeholder}</span>
          <CalendarDays aria-hidden />
        </button>
        {clearable && value && (
          <button type="button" className="iconbtn" aria-label="Clear date" onClick={() => onChange("")} style={{ position: "absolute", right: 34, top: 3, width: 28, height: 28, border: 0, background: "transparent" }}>
            <X />
          </button>
        )}
      </div>
      {name && <input type="hidden" name={name} value={value} />}
      <Popover anchorRef={ref} open={open} onClose={close} role="dialog" maxHeight={420}>
        <Calendar today={today} seed={value || today} selected={value} min={min} max={max} onPick={(iso) => { onChange(iso); close(); ref.current?.focus(); }} />
        <div className="cal-foot" style={{ margin: "0 12px 12px" }}>
          <button type="button" className="btn ghost sm" onClick={() => { if ((!min || today >= min) && (!max || today <= max)) { onChange(today); close(); } }}>Today</button>
          <span className="faint">{value ? fmtDate(value) : "No date chosen"}</span>
        </div>
      </Popover>
    </>
  );
}

interface RPProps {
  value: Range;
  today: string;
  onApply: (r: Range) => void;
  align?: "start" | "end";
}

export function DateRangePicker({ value, today, onApply, align = "end" }: RPProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState<string | undefined>();
  const [hover, setHover] = useState<string | null>(null);
  const close = useCallback(() => { setOpen(false); setFrom(undefined); setHover(null); }, []);

  const preset = PRESETS.find((p) => p.key === value.key);
  const text = preset ? preset.label : `${fmtDate(value.from)} – ${fmtDate(value.to)}`;

  const pick = (iso: string) => {
    if (!from) { setFrom(iso); return; }
    const [a, b] = iso < from ? [iso, from] : [from, iso];
    onApply({ from: a, to: b, key: "custom" });
    close();
  };

  return (
    <>
      <button ref={ref} type="button" className="rangebtn" aria-haspopup="dialog" aria-expanded={open} aria-label={`Date range: ${text}`} onClick={() => setOpen((o) => !o)}>
        <CalendarDays aria-hidden />
        <span>{text}</span>
        {!preset ? null : <small className="btn-label">{value.key === "all" ? "" : `${fmtDate(value.from, false)} – ${fmtDate(value.to, false)}`}</small>}
      </button>
      <Popover anchorRef={ref} open={open} onClose={close} role="dialog" align={align} maxHeight={460}>
        <div className="rangepop">
          <div className="presets" role="group" aria-label="Quick ranges">
            {PRESETS.map((p) => (
              <button key={p.key} type="button" aria-pressed={value.key === p.key} onClick={() => { onApply(presetRange(p.key, today)); close(); }}>{p.label}</button>
            ))}
          </div>
          <div>
            <Calendar today={today} seed={value.to > today ? today : value.to} rangeFrom={from} rangeTo={from ? undefined : undefined} onPick={pick} onHover={setHover} hover={hover} />
            <div className="cal-foot" style={{ margin: "0 12px 12px" }}>
              <span className="faint">{from ? `Start ${fmtDate(from)} — pick an end date` : "Pick a start date, then an end date"}</span>
            </div>
          </div>
        </div>
      </Popover>
    </>
  );
}
