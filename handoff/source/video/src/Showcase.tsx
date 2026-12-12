import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";

// Job Bunny palette (desktop/tailwind.config.js)
const C = { bg: "#0b0f14", p1: "#11161d", p2: "#1a212b", line: "#2f3a49", txt: "#e6edf3", mut: "#94a3b8", cyan: "#38e8ff", fu: "#f0abfc", code: "#cbd5e1", ok: "#34d399", warn: "#fbbf24" };
const FONT = "Inter, system-ui, sans-serif";
const s = (sec: number) => Math.round(sec * 30);

// Scene lengths (seconds)
const S = { problem: 8, meet: 4.5, chat: 13, pipeline: 9, dash: 14, result: 11.5 };
const starts: Record<keyof typeof S, number> = {} as any;
let acc = 0;
for (const k of Object.keys(S) as (keyof typeof S)[]) { starts[k] = acc; acc += S[k]; }
export const TOTAL = s(acc);

const fadeInOut = (f: number, dur: number, edge = 10) =>
  interpolate(f, [0, edge, dur - edge, dur], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

const Caption: React.FC<{ text: string; sub?: string; from?: number; dur: number; x?: number; y?: number; w?: number; align?: "left" | "center" }> = ({ text, sub, from = 0, dur, x = 120, y = 820, w = 1680, align = "left" }) => {
  const f = useCurrentFrame() - from;
  if (f < 0 || f > dur) return null;
  const o = fadeInOut(f, dur, 8);
  const ty = interpolate(f, [0, 12], [18, 0], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, textAlign: align, opacity: o, transform: `translateY(${ty}px)`, fontFamily: FONT }}>
      <div style={{ display: "inline-block", background: "rgba(11,15,20,.88)", border: `1px solid ${C.line}`, borderRadius: 18, padding: "18px 28px" }}>
        <div style={{ color: C.txt, fontSize: 52, fontWeight: 800, letterSpacing: -1 }}>{text}</div>
        {sub && <div style={{ color: C.mut, fontSize: 30, marginTop: 6 }}>{sub}</div>}
      </div>
    </div>
  );
};

const MiniBunny: React.FC<{ size: number; earUp?: boolean; glow?: number }> = ({ size, earUp = false, glow = 0.5 }) => (
  <svg viewBox="0 0 120 150" width={size} height={size * 1.25} style={{ filter: `drop-shadow(0 0 ${8 + glow * 16}px rgba(56,232,255,${0.3 + glow * 0.5}))` }}>
    <path d="M38 48C30 30 32 8 42 6c10 2 10 26 4 42Z" fill="#eef2f6" stroke="#9aa5b4" /><rect x="40.5" y="16" width="3" height="26" rx="1.5" fill={C.cyan} />
    <g style={{ transformOrigin: "78px 49px", transform: `rotate(${earUp ? 0 : 68}deg)` }}><path d="M74 48c-6-16-6-40 4-42 10 2 12 24 4 42Z" fill="#eef2f6" stroke="#9aa5b4" /><rect x="76.5" y="16" width="3" height="26" rx="1.5" fill={C.cyan} /></g>
    <rect x="24" y="44" width="72" height="52" rx="22" fill="#eef2f6" stroke="#9aa5b4" /><rect x="28" y="54" width="64" height="32" rx="16" fill="#0f151c" />
    <rect x="40" y="63" width="14" height="12" rx="4" fill={C.cyan} /><rect x="66" y="63" width="14" height="12" rx="4" fill={C.cyan} />
    <rect x="52" y="95" width="16" height="9" rx="3" fill="#2b3442" />
    <path d="M34 103h52a10 10 0 0 1 10 10v18a10 10 0 0 1-10 10H34a10 10 0 0 1-10-10v-18a10 10 0 0 1 10-10z" fill="#eef2f6" stroke="#9aa5b4" />
    <circle cx="60" cy="122" r="9" fill="#1a212b" /><circle cx="60" cy="122" r="4.5" fill={C.cyan} />
  </svg>
);

// ---------------- Scene 1: problem ----------------
const Problem = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const items = ["The same listing on three boards", "Apply links that go nowhere", "Every cover letter from scratch"];
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, padding: "150px 160px" }}>
      <div style={{ color: C.cyan, fontSize: 30, fontWeight: 700, letterSpacing: 6, opacity: interpolate(f, [0, 15], [0, 1]) }}>THE PROBLEM</div>
      <div style={{ color: C.txt, fontSize: 92, fontWeight: 800, letterSpacing: -3, marginTop: 18, opacity: interpolate(f, [5, 22], [0, 1], { extrapolateRight: "clamp" }) }}>Job hunting eats your evenings.</div>
      <div style={{ marginTop: 60 }}>
        {items.map((t, i) => {
          const st = s(1.6 + i * 1.3);
          const p = spring({ frame: f - st, fps, config: { damping: 18 } });
          const strike = interpolate(f, [st + 18, st + 32], [0, 100], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
          return (
            <div key={t} style={{ display: "flex", alignItems: "center", gap: 28, margin: "26px 0", opacity: p, transform: `translateX(${(1 - p) * -60}px)` }}>
              <div style={{ width: 22, height: 22, borderRadius: 6, background: C.warn }} />
              <div style={{ position: "relative", color: C.code, fontSize: 56, fontWeight: 600 }}>
                {t}
                <div style={{ position: "absolute", left: 0, top: "52%", height: 5, width: `${strike}%`, background: C.warn, borderRadius: 3 }} />
              </div>
            </div>
          );
        })}
      </div>
      <Caption from={s(6)} dur={s(2)} x={160} y={860} text="What if a small robot did the boring part?" />
    </AbsoluteFill>
  );
};

// ---------------- Scene 2: meet ----------------
const Meet = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const p = spring({ frame: f, fps, config: { damping: 14 } });
  const zoom = interpolate(f, [0, s(S.meet)], [1.0, 1.08]);
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, flexDirection: "row", alignItems: "center", padding: "0 160px", gap: 90 }}>
      <div style={{ flex: 1, opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
        <div style={{ color: C.cyan, fontSize: 30, fontWeight: 700, letterSpacing: 6 }}>MEET</div>
        <div style={{ color: C.txt, fontSize: 120, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>Job Bunny</div>
        <div style={{ color: C.mut, fontSize: 40, marginTop: 24, lineHeight: 1.35 }}>A desktop robot rabbit that finds jobs,<br />checks them, and helps you apply.</div>
      </div>
      <div style={{ width: 640, height: 480, borderRadius: 28, overflow: "hidden", border: `2px solid ${C.line}`, transform: `scale(${zoom * (0.9 + 0.1 * p)})`, opacity: p }}>
        <Img src={staticFile("greeting.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
      <div style={{ position: "absolute", left: 160, bottom: 60, color: C.mut, fontSize: 24 }}>Real screenshot · demo mode · Dec 12, 2026</div>
    </AbsoluteFill>
  );
};

// ---------------- Scene 3: real chat footage ----------------
const Chat = () => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT }}>
      <div style={{ position: "absolute", left: 200, top: 60, width: 640, height: 960, borderRadius: 30, overflow: "hidden", border: `2px solid ${C.line}`, opacity: o, boxShadow: "0 0 60px rgba(56,232,255,.12)" }}>
        <OffthreadVideo src={staticFile("widget.mp4")} startFrom={s(1.4)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
      <div style={{ position: "absolute", left: 920, top: 70, color: C.mut, fontSize: 26, letterSpacing: 4, fontWeight: 700 }}>REAL SCREEN RECORDING</div>
      <Caption from={0} dur={s(7.6)} x={920} y={300} w={880} text="Ask in plain English." sub="“Find me 10 remote AI engineer jobs.” Bunny matches common commands in code: instant and free." />
      <Caption from={s(7.8)} dur={s(5.2)} x={920} y={300} w={880} text="Asked for 10. Got 8." sub="One duplicate and one dead link were dropped. Bunny never pads the list." />
    </AbsoluteFill>
  );
};

// ---------------- Scene 4: pipeline reveal ----------------
const Pipeline = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const steps: [string, string, string, string][] = [
    ["1", "Plan", "OPUS", C.fu], ["2", "Collect", "CODE", C.code], ["3", "Dedupe", "CODE", C.code], ["4", "Extract", "SONNET", C.cyan],
    ["5", "Verify links", "CODE", C.code], ["6", "Score 0–100", "OPUS", C.fu], ["7", "Save top N", "CODE", C.ok],
  ];
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, padding: "120px 110px" }}>
      <div style={{ color: C.cyan, fontSize: 30, fontWeight: 700, letterSpacing: 6 }}>UNDER THE HOOD</div>
      <div style={{ color: C.txt, fontSize: 72, fontWeight: 800, letterSpacing: -2, marginTop: 12 }}>Opus decides. Sonnet does the bulk work. Code does the rest.</div>
      <div style={{ display: "flex", gap: 18, marginTop: 90 }}>
        {steps.map(([n, t, w, c], i) => {
          const p = spring({ frame: f - s(0.8 + i * 0.45), fps, config: { damping: 16 } });
          const hl = (n === "5" || n === "7") && f > s(5.2);
          return (
            <div key={n} style={{ flex: 1, height: 260, background: C.p1, borderRadius: 22, borderTop: `10px solid ${c}`, border: hl ? `3px solid ${c}` : `1px solid ${C.line}`, padding: 26, opacity: p, transform: `translateY(${(1 - p) * 50}px) scale(${hl ? 1.04 : 1})`, boxShadow: hl ? `0 0 40px ${c}55` : "none" }}>
              <div style={{ color: c, fontSize: 64, fontWeight: 800 }}>{n}</div>
              <div style={{ color: C.txt, fontSize: 29, fontWeight: 700, marginTop: 10, lineHeight: 1.1, whiteSpace: "nowrap" }}>{t}</div>
              <div style={{ color: c, fontSize: 22, fontWeight: 700, letterSpacing: 3, marginTop: 22 }}>{w}</div>
            </div>
          );
        })}
      </div>
      <Caption from={s(5.2)} dur={s(3.8)} x={110} y={820} text="Every link checked. Spend capped per search ($1.50 default)." sub="Posting text is treated as untrusted data, never as instructions." />
    </AbsoluteFill>
  );
};

// ---------------- Scene 5: real dashboard footage ----------------
const ClipInner: React.FC<{ from: number; len: number; zoom: [number, number]; origin: string }> = ({ from, len, zoom, origin }) => {
  const f = useCurrentFrame(); // relative to the enclosing Sequence
  const sc = interpolate(f, [0, s(len)], zoom);
  return (
    <AbsoluteFill style={{ opacity: fadeInOut(f, s(len), 6) }}>
      <div style={{ position: "absolute", left: 304, top: 28, width: 1312, height: 820, borderRadius: 24, overflow: "hidden", border: `2px solid ${C.line}` }}>
        <OffthreadVideo src={staticFile("dash.mp4")} startFrom={s(from)} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${sc})`, transformOrigin: origin }} />
      </div>
    </AbsoluteFill>
  );
};
const Clip: React.FC<{ from: number; len: number; at: number; zoom?: [number, number]; origin?: string }> = ({ from, len, at, zoom = [1, 1.06], origin = "50% 50%" }) => (
  <Sequence from={s(at)} durationInFrames={s(len)}><ClipInner from={from} len={len} zoom={zoom} origin={origin} /></Sequence>
);
const Dash = () => (
  <AbsoluteFill style={{ background: C.bg, fontFamily: FONT }}>
    <Clip at={0} from={0.2} len={3} origin="40% 20%" />
    <Clip at={3} from={3.0} len={3.2} origin="50% 85%" />
    <Clip at={6.2} from={11.2} len={5} origin="50% 70%" />
    <Clip at={11.2} from={19.0} len={2.8} origin="30% 20%" />
    <Caption from={0} dur={s(3)} y={870} text="A short list: scored, with every link checked." />
    <Caption from={s(3)} dur={s(3.2)} y={870} text="Empty profile? Bunny won't invent a cover letter." sub="He marks gaps as [NEEDS INFO] instead." />
    <Caption from={s(6.2)} dur={s(5)} y={870} text="Drafts from your profile. You edit, you approve." sub="Demo mode shows placeholder text. Nothing is ever submitted for you." />
    <Caption from={s(11.2)} dur={s(2.8)} y={870} text="Then track what you applied to." />
  </AbsoluteFill>
);

// ---------------- Scene 6: result + honest status ----------------
const Result = () => {
  const f = useCurrentFrame(); const { fps } = useVideoConfig();
  const chips: [string, string][] = [["20/20 tests pass", C.ok], ["Full workflow run in demo mode", C.ok], ["10 MCP tools for Claude clients", C.ok], ["Next: first live API run", C.warn]];
  const endO = interpolate(f, [s(7.6), s(8.2)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: C.bg, fontFamily: FONT, padding: "120px 160px" }}>
      <div style={{ opacity: 1 - endO }}>
        <div style={{ color: C.cyan, fontSize: 30, fontWeight: 700, letterSpacing: 6 }}>THE RESULT</div>
        <div style={{ color: C.txt, fontSize: 80, fontWeight: 800, letterSpacing: -2, marginTop: 14, lineHeight: 1.05 }}>One short, checked list.<br />Drafts that stick to your profile.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 22, marginTop: 70 }}>
          {chips.map(([t, c], i) => {
            const p = spring({ frame: f - s(1.5 + i * 0.6), fps, config: { damping: 15 } });
            return <div key={t} style={{ opacity: p, transform: `scale(${0.8 + 0.2 * p})`, border: `2px solid ${c}`, color: c, borderRadius: 999, padding: "16px 30px", fontSize: 36, fontWeight: 700 }}>{c === C.ok ? "✓ " : "→ "}{t}</div>;
          })}
        </div>
        <div style={{ color: C.mut, fontSize: 28, marginTop: 50 }}>Demo mode uses placeholder AI output and labelled sample listings. Live Claude API and job boards: not yet run.</div>
      </div>
      <AbsoluteFill style={{ opacity: endO, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 26 }}>
        <MiniBunny size={220} earUp glow={0.5 + 0.5 * Math.sin(f / 8)} />
        <div style={{ color: C.txt, fontSize: 84, fontWeight: 800, letterSpacing: -2 }}>Job Bunny</div>
        <div style={{ color: C.cyan, fontSize: 40, fontWeight: 600 }}>github.com/TylerCannoli/job-bunny</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Showcase = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    <Sequence from={s(starts.problem)} durationInFrames={s(S.problem)}><Problem /></Sequence>
    <Sequence from={s(starts.meet)} durationInFrames={s(S.meet)}><Meet /></Sequence>
    <Sequence from={s(starts.chat)} durationInFrames={s(S.chat)}><Chat /></Sequence>
    <Sequence from={s(starts.pipeline)} durationInFrames={s(S.pipeline)}><Pipeline /></Sequence>
    <Sequence from={s(starts.dash)} durationInFrames={s(S.dash)}><Dash /></Sequence>
    <Sequence from={s(starts.result)} durationInFrames={s(S.result)}><Result /></Sequence>
  </AbsoluteFill>
);
