"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const Ctx = createContext<{ navOpen: boolean; setNavOpen: (v: boolean) => void; asstOpen: boolean; setAsstOpen: (v: boolean) => void }>({
  navOpen: false, setNavOpen: () => {}, asstOpen: false, setAsstOpen: () => {},
});
export const useShell = () => useContext(Ctx);

export function ShellProvider({ children }: { children: ReactNode }) {
  const [navOpen, setNavOpen] = useState(false);
  const [asstOpen, setAsstOpen] = useState(false);
  return <Ctx.Provider value={{ navOpen, setNavOpen, asstOpen, setAsstOpen }}>{children}</Ctx.Provider>;
}
