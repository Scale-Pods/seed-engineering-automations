import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { ShellProvider } from "@/components/shell/ShellContext";
import { AssistantMount, Sidebar, SidebarSkeleton, Topbar, TopbarSkeleton } from "@/components/shell/server";

export const metadata: Metadata = { title: { default: "Portal", template: "%s · SEED Project Intelligence" } };

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ShellProvider>
        <div className="app">
          <Suspense fallback={<SidebarSkeleton />}>
            <Sidebar />
          </Suspense>
          <div className="main">
            <Suspense fallback={<TopbarSkeleton />}>
              <Topbar />
            </Suspense>
            <main id="main" className="page">{children}</main>
          </div>
        </div>
        <Suspense fallback={null}>
          <AssistantMount />
        </Suspense>
      </ShellProvider>
    </>
  );
}
