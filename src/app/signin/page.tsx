import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/bits";
import { getSession } from "@/lib/data/repo";
import { SignInForm } from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

async function RedirectIfSignedIn() {
  if (await getSession()) redirect("/portal");
  return null;
}

export default function SignInPage() {
  return (
    <div className="auth">
      <aside className="auth-panel">
        <Link href="/" aria-label="SEED Engineering — back to start">
          <Image src="/brand/seed-white.png" alt="SEED Engineering" width={170} height={45} priority style={{ height: 38, width: "auto" }} />
        </Link>
        <div style={{ position: "relative", zIndex: 1 }}>
          <h2>Every project, every approval, in one place.</h2>
          <p>Sign in with your SEED account. What you see depends on your role.</p>
        </div>
        <a className="powered" href="https://scalepods.co" target="_blank" rel="noreferrer" aria-label="Powered by ScalePods" style={{ position: "relative", zIndex: 1 }}>
          Powered by <Image src="/brand/scalepods-white.png" alt="ScalePods" width={468} height={88} style={{ height: 17, width: "auto" }} />
        </a>
      </aside>
      <main className="auth-main">
        <div>
          <div className="eyebrow">Welcome back</div>
          <h1>Sign in</h1>
        </div>
        <Suspense fallback={<div className="stack"><Skeleton h={62} /><Skeleton h={62} /><Skeleton h={44} /></div>}>
          <SignInForm />
        </Suspense>
        <Suspense fallback={null}>
          <RedirectIfSignedIn />
        </Suspense>
      </main>
    </div>
  );
}
