"use client";

import { ArrowUp, Lock, RotateCcw, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useShell } from "./ShellContext";

interface Msg { role: "user" | "assistant"; content: string; error?: boolean }

const HREF: Record<string, (id: string) => string> = {
  PRJ: (id) => `/portal/projects/${id}`, TSK: (id) => `/portal/tasks/${id}`, APR: (id) => `/portal/approvals/${id}`, THR: (id) => `/portal/emails/${id}`,
  LD: (id) => `/portal/leads/${id}`, CL: (id) => `/portal/clients/${id}`, P: (id) => `/portal/people/${id}`,
};
const CITE = /\[((?:PRJ|TSK|APR|THR|ACT|LD|CL|P)-?\d+)\]/g;

function inline(text: string, linkable: Set<string>, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const parts = text.split(/(\*\*[^*]+\*\*|\[(?:PRJ|TSK|APR|THR|ACT|LD|CL|P)-?\d+\]|`[^`]+`)/g);
  parts.forEach((p, i) => {
    if (!p) return;
    const k = `${key}-${i}`;
    if (p.startsWith("**") && p.endsWith("**")) out.push(<strong key={k}>{p.slice(2, -2)}</strong>);
    else if (p.startsWith("`") && p.endsWith("`")) out.push(<code key={k} className="mono">{p.slice(1, -1)}</code>);
    else if (new RegExp(`^${CITE.source}$`).test(p)) {
      const id = p.slice(1, -1);
      const prefix = id.match(/^[A-Z]+/)![0];
      const href = linkable.has(prefix) && HREF[prefix] ? HREF[prefix](id) : null;
      out.push(href ? <Link key={k} href={href} className="cite">{id}</Link> : <span key={k} className="cite">{id}</span>);
    } else out.push(<Fragment key={k}>{p}</Fragment>);
  });
  return out;
}

/** A small, safe renderer: paragraphs, bullet / numbered lists, bold, code, record citations. */
function Rich({ text, linkable }: { text: string; linkable: Set<string> }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i];
    if (/^\s*[-*•]\s+/.test(ln)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      blocks.push(<ul key={`u${i}`}>{items.map((t, j) => <li key={j}>{inline(t, linkable, `u${i}${j}`)}</li>)}</ul>);
    } else if (/^\s*\d+[.)]\s+/.test(ln)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      blocks.push(<ol key={`o${i}`}>{items.map((t, j) => <li key={j}>{inline(t, linkable, `o${i}${j}`)}</li>)}</ol>);
    } else if (ln.trim() === "") i++;
    else {
      const para: string[] = [];
      while (i < lines.length && lines[i].trim() !== "" && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) para.push(lines[i++]);
      blocks.push(<p key={`p${i}`}>{inline(para.join(" "), linkable, `p${i}`)}</p>);
    }
  }
  return <>{blocks}</>;
}

export function AssistantPanel({ userKey, name, roleLabel, scope, linkable, suggestions }: { userKey: string; name: string; roleLabel: string; scope: string; linkable: string[]; suggestions: string[] }) {
  const { asstOpen, setAsstOpen } = useShell();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);
  const lk = new Set(linkable);
  const storeKey = `seed-asst-${userKey}`;

  useEffect(() => {
    // sessionStorage only exists in the browser, so history is restored after hydration
    try { const s = sessionStorage.getItem(storeKey); if (s) setMsgs(JSON.parse(s)); } catch { /* ignore */ }  // eslint-disable-line react-hooks/set-state-in-effect
  }, [storeKey]);
  useEffect(() => {
    try { sessionStorage.setItem(storeKey, JSON.stringify(msgs.slice(-30))); } catch { /* ignore */ }
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [msgs, storeKey]);
  useEffect(() => {
    if (asstOpen) setTimeout(() => taRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && asstOpen) setAsstOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [asstOpen, setAsstOpen]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    const history: Msg[] = [...msgs.filter((m) => !m.error), { role: "user", content: q }];
    setMsgs([...history, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    abort.current = new AbortController();
    try {
      const res = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.current.signal,
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({ error: "The assistant could not answer right now." }));
        setMsgs([...history, { role: "assistant", content: j.error ?? "The assistant could not answer right now.", error: true }]);
      } else {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let acc = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          acc += dec.decode(value, { stream: true });
          const cut = acc.indexOf("\u001eERR:");
          if (cut >= 0) {
            const partial = acc.slice(0, cut).trim();
            const err: Msg = { role: "assistant", content: acc.slice(cut + 5), error: true };
            setMsgs(partial ? [...history, { role: "assistant", content: partial }, err] : [...history, err]);
          } else setMsgs([...history, { role: "assistant", content: acc }]);
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsgs([...history, { role: "assistant", content: "The connection dropped before the answer finished. Please try again.", error: true }]);
    } finally {
      setBusy(false);
    }
  };

  if (!asstOpen) {
    return (
      <button type="button" className="fab" onClick={() => setAsstOpen(true)} aria-label="Open the Engineering Intelligence Assistant">
        <Sparkles aria-hidden /> <span className="btn-label">Ask SEED</span>
      </button>
    );
  }

  return (
    <div className="drawer-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) setAsstOpen(false); }}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Engineering Intelligence Assistant" data-testid="assistant">
        <div className="asst-head">
          <div>
            <h2>Engineering Intelligence</h2>
            <p>Ask your records anything, {name}. Answers cite their source.</p>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
            {msgs.length > 0 && <button type="button" className="iconbtn" onClick={() => { abort.current?.abort(); setMsgs([]); setBusy(false); }} aria-label="Start a new conversation" title="New conversation"><RotateCcw /></button>}
            <button type="button" className="iconbtn" onClick={() => setAsstOpen(false)} aria-label="Close assistant"><X /></button>
          </div>
        </div>
        <div className="asst-scope"><Lock aria-hidden /><span><b>{roleLabel}</b> · limited to: {scope}</span></div>
        <div className="asst-log" ref={logRef} aria-live="polite">
          {msgs.length === 0 && (
            <div className="muted" style={{ fontSize: 13.5 }}>
              <p>I can only see what your role allows, so I may say a question is outside your access. Try one of these:</p>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.role === "user" ? "user" : "ai"} ${m.error ? "err" : ""}`}>
              {m.role === "assistant" && m.content === "" ? <span className="typing" aria-label="Thinking"><i /><i /><i /></span> : m.role === "assistant" && !m.error ? <Rich text={m.content} linkable={lk} /> : m.content}
            </div>
          ))}
        </div>
        {msgs.length === 0 && (
          <div className="asst-suggest">
            {suggestions.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        <form className="asst-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <label className="sr-only" htmlFor="asst-q">Your question</label>
          <textarea
            id="asst-q" ref={taRef} rows={1} value={input} placeholder="Ask about projects, approvals, tasks…" maxLength={1500}
            onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
          />
          <button type="submit" className="btn" disabled={busy || !input.trim()} aria-label="Send question">{busy ? <span className="spin" /> : <ArrowUp />}</button>
        </form>
      </aside>
    </div>
  );
}
