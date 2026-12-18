"use client";

import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
import { signIn } from "@/app/auth-actions";
import { ROLE_LABEL } from "@/lib/access";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";

export function SignInForm() {
  const router = useRouter();
  const { toast } = useToast();
  const sp = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [pending, start] = useTransition();
  const next = sp.get("next");
  const dest = next && next.startsWith("/portal") && !next.startsWith("//") ? next : "/portal";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await signIn(email, password);
      if (res.ok) router.replace(dest);
      else toast(res.error, true);
    });
  };

  return (
    <>
      <form className="auth-form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@seed.demo" />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <div style={{ position: "relative" }}>
            <input id="password" className="input" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingRight: 44 }} />
            <button type="button" className="iconbtn" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)} style={{ position: "absolute", right: 3, top: 3, width: 32, height: 32, border: 0, background: "transparent" }}>
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
        </div>
        <button type="submit" className="btn lg" disabled={pending}>
          {pending ? <span className="spin" /> : <>Sign in <ArrowRight /></>}
        </button>
      </form>

      <section aria-labelledby="demo-h">
        <h2 id="demo-h" style={{ fontSize: 13, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--muted)", marginBottom: 10 }}>Demo logins — pick a role</h2>
        <div className="demo-list">
          {DEMO_ACCOUNTS.map((a) => (
            <button key={a.email} type="button" className="demo-item" aria-pressed={email === a.email} onClick={() => { setEmail(a.email); setPassword(a.password);  }}>
              <b>{ROLE_LABEL[a.role]}</b>
              <span>{a.name} · {a.blurb}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
