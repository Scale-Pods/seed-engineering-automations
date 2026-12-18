"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { Res } from "@/app/actions";
import { useToast } from "@/components/ui/Toast";

export function F({ label, err, req, hint, children, className = "" }: { label: string; err?: string; req?: boolean; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`field ${err ? "err" : ""} ${className}`}>
      <span className="lbl">{label}{req && <span className="req"> *</span>}</span>
      {children}
      {!err && hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

/** Runs a server action, toasts the outcome, and exposes the field error (if any). */
export function useRun() {
  const { toast } = useToast();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const run = <T extends object>(fn: () => Promise<Res<T>>, okMsg: string, onOk?: (r: Res<T> & { ok: true }) => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast(okMsg);
        onOk?.(res);
        router.refresh();
      } else {
        setError({ field: res.field, message: res.error });
        toast(res.error, true);
      }
    });
  };
  return { run, pending, error, clear: () => setError(null) };
}

export const opts = (items: { id: string; name: string; sub?: string }[]) => items.map((i) => ({ value: i.id, label: i.name, sub: i.sub }));
export const fieldErr = (e: { field?: string; message: string } | null, name: string) => (e?.field === name ? e.message : undefined);
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const formErr = (..._args: unknown[]) => null; // errors are shown as toasts (see useRun)
