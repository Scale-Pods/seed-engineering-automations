"use client";

import { Check, TriangleAlert } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface T { id: number; text: string; bad?: boolean }
const Ctx = createContext<{ toast: (text: string, bad?: boolean) => void }>({ toast: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const toast = useCallback((text: string, bad?: boolean) => {
    const id = Math.random();
    setItems((x) => [...x, { id, text, bad }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), bad ? 6000 : 3800);
  }, []);
  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={`toast ${i.bad ? "bad" : ""}`}>
            {i.bad ? <TriangleAlert /> : <Check />}
            {i.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
