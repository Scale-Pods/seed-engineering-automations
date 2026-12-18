import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const STAGES = ["Initiation", "Concept", "Schematic", "Detailed", "Tender", "Site"];

/** A drafting-sheet motif: six lifecycle stations on a baseline, with a revision cloud. Pure SVG, no assets. */
function Sheet() {
  const xs = [60, 150, 240, 330, 420, 510];
  return (
    <svg className="landing-art" viewBox="0 0 560 570" fill="none" aria-hidden>
      <rect x="1" y="1" width="558" height="568" stroke="rgba(255,255,255,.28)" />
      <rect x="14" y="14" width="532" height="542" stroke="rgba(255,255,255,.12)" />
      {/* tower elevation */}
      <g stroke="rgba(255,255,255,.7)" strokeWidth="1.2">
        <path d="M150 440V130l60-26 60 26v310" />
        <path d="M270 440V190l50-18 50 18v250" />
        <path d="M120 440h300" strokeWidth="1.6" />
        {Array.from({ length: 11 }).map((_, i) => <path key={i} d={`M150 ${160 + i * 26}h120`} stroke="rgba(255,255,255,.22)" />)}
        {Array.from({ length: 8 }).map((_, i) => <path key={`b${i}`} d={`M270 ${210 + i * 28}h100`} stroke="rgba(255,255,255,.22)" />)}
      </g>
      <g stroke="#43AADD" strokeWidth="1.4">
        <path d="M210 104V70M205 70h10" />
        <path d="M440 130v310M434 130h12M434 440h12" strokeDasharray="3 3" />
      </g>
      <text x="452" y="292" fill="#43AADD" fontSize="11" fontFamily="var(--font-mono)" transform="rotate(90 452 292)">52 FLOORS</text>
      {/* revision cloud */}
      <path d="M300 250c-8-14 8-26 20-18 4-14 24-12 26 2 14-4 24 12 12 22 10 10-2 26-16 20-6 12-26 10-28-2-14 4-24-8-14-24z" stroke="#F59E62" strokeWidth="1.5" fill="none" />
      <text x="304" y="258" fill="#F59E62" fontSize="11" fontFamily="var(--font-mono)">R1</text>
      {/* stage baseline */}
      <path d="M44 506H516" stroke="rgba(255,255,255,.5)" />
      {xs.map((x, i) => (
        <g key={x}>
          <circle cx={x} cy="506" r={i < 3 ? 6 : 5} fill={i < 3 ? "#43AADD" : "#141855"} stroke={i < 3 ? "#43AADD" : "rgba(255,255,255,.6)"} />
          <text x={x} y="530" textAnchor="middle" fill="rgba(255,255,255,.62)" fontSize="9.5" fontFamily="var(--font-ui)" letterSpacing=".06em">{STAGES[i].toUpperCase()}</text>
        </g>
      ))}
      <text x="30" y="46" fill="rgba(255,255,255,.55)" fontSize="10" fontFamily="var(--font-mono)">SHEET M-201 · REV R1 · CHECKED</text>
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="landing">
      <div className="landing-top">
        <Image src="/brand/seed-white.png" alt="SEED Engineering" width={190} height={50} priority style={{ height: 40, width: "auto" }} />
        <div className="lstage" aria-hidden>
          <span>Design</span><span>Integrate</span><span>Sustain</span>
        </div>
      </div>
      <main className="landing-main">
        <div>
          <p className="eyebrow" style={{ color: "var(--sky)", marginBottom: 18 }}>Project Intelligence &amp; Technical Workflow Coordination</p>
          <h1>One live view of every project, <em>every sign-off</em>, every commitment.</h1>
          <p className="lede">
            A coordination layer for SEED’s engineering teams: project status, client email actions, six-stage workflows and maker-checker approvals in one place.
          </p>
          <div className="cta-row">
            <Link href="/signin" className="btn-hero">
              Sign in <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        </div>
        <Sheet />
      </main>
      <div className="landing-bot">
        <a className="powered" href="https://scalepods.co" target="_blank" rel="noreferrer" aria-label="Powered by ScalePods">
          Powered by <Image src="/brand/scalepods-white.png" alt="ScalePods" width={468} height={88} style={{ height: 18, width: "auto" }} />
        </a>
      </div>
    </div>
  );
}
