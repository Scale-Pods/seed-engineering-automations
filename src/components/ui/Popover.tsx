"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

interface Props {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** "anchor" matches the trigger width; a number is fixed px; omitted lets content decide. */
  width?: "anchor" | number;
  maxHeight?: number;
  className?: string;
  id?: string;
  role?: string;
  align?: "start" | "end";
  onKeyDown?: (e: React.KeyboardEvent) => void;
}

/** Anchored popover rendered in a portal, so it is never clipped by modals or scroll containers. */
export function Popover({ anchorRef, open, onClose, children, width, maxHeight = 340, className = "", id, role, align = "start", onKeyDown }: Props) {
  const popRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden", top: 0, left: 0 });

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchorRef.current;
      const p = popRef.current;
      if (!a || !p) return;
      const r = a.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = width === "anchor" ? r.width : typeof width === "number" ? Math.min(width, vw - 16) : Math.min(p.offsetWidth || 280, vw - 16);
      const natural = Math.min(p.scrollHeight, maxHeight);
      const below = vh - r.bottom - 10;
      const above = r.top - 10;
      const flip = below < natural && above > below;
      const h = Math.min(natural, Math.max(120, flip ? above : below));
      let left = align === "end" ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      setStyle({
        left, width: width ? w : undefined, minWidth: width === "anchor" ? r.width : undefined, maxHeight: h,
        ...(flip ? { bottom: vh - r.top + 6 } : { top: r.bottom + 6 }), visibility: "visible",
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef, width, maxHeight, align]);

  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        anchorRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", down);
    document.addEventListener("touchstart", down);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("mousedown", down);
      document.removeEventListener("touchstart", down);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, onClose, anchorRef]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div ref={popRef} id={id} role={role} className={`pop ${className}`} style={style} onKeyDown={onKeyDown}>
      {children}
    </div>,
    document.body,
  );
}
