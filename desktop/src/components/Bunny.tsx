import type { BunnyState } from "../lib/types";

/**
 * Job Bunny — an original robotic rabbit drawn in SVG.
 * White/graphite armor, cyan illuminated details, digital eyes, segmented ears.
 * Resting pose: left ear upright, right ear folded. In "excited"/"success" the
 * right ear springs upright via CSS (see index.css). All motion is CSS-driven so
 * it is cheap, GPU-friendly and automatically disabled under prefers-reduced-motion.
 */
export function Bunny({ state = "idle", size = 150, onClick, title }: { state?: BunnyState; size?: number; onClick?: () => void; title?: string }) {
  const eye = state === "error" ? "#ff6b6b" : state === "sleeping" ? "#4fb6c9" : "#38e8ff";
  const glow = state === "error" ? "#ff6b6b" : "#38e8ff";
  const earFoldDeg = state === "excited" || state === "success" ? 0 : 68;
  return (
    <div
      className={`state-${state} select-none`}
      style={{ width: size, height: size * 1.25, cursor: onClick ? "pointer" : "default" }}
      onClick={onClick}
      role={onClick ? "button" : "img"}
      aria-label={title ?? `Job Bunny is ${state}`}
      tabIndex={onClick ? 0 : -1}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <svg viewBox="0 0 120 150" width={size} height={size * 1.25} xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <defs>
          <linearGradient id="armor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#d9dee6" />
          </linearGradient>
          <linearGradient id="graphite" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2b3442" />
            <stop offset="1" stopColor="#141a22" />
          </linearGradient>
          <radialGradient id="visor" cx="50%" cy="40%" r="70%">
            <stop offset="0" stopColor="#1b2530" />
            <stop offset="1" stopColor="#0a0e13" />
          </radialGradient>
          <clipPath id="visorClip">
            <rect x="30" y="58" width="60" height="24" rx="12" />
          </clipPath>
        </defs>

        {/* Zz for sleeping */}
        {state === "sleeping" && (
          <text className="bunny-zz" x="88" y="40" fontSize="14" fontWeight="700" fill="#7cf4ff" fontFamily="Inter, sans-serif">
            z
          </text>
        )}

        <g className="bunny-body">
          {/* ---- Ears ---- */}
          <g className="bunny-ear-left">
            <path d="M38 48 C30 30, 32 8, 42 6 C52 8, 52 32, 46 48 Z" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1.2" />
            <path d="M40 44 C36 30, 37 14, 42 12 C47 14, 47 32, 44 44 Z" fill="url(#graphite)" />
            <rect x="40.5" y="16" width="3" height="26" rx="1.5" fill={glow} className="bunny-glow" opacity=".95" />
            {/* joint segments */}
            <line x1="35" y1="30" x2="49" y2="30" stroke="#9aa5b4" strokeWidth="1" opacity=".7" />
            <line x1="36.5" y1="20" x2="48" y2="20" stroke="#9aa5b4" strokeWidth="1" opacity=".7" />
          </g>
          <g className="bunny-ear-right" style={{ transform: `rotate(${earFoldDeg}deg)` }}>
            <path d="M74 48 C68 32, 68 8, 78 6 C88 8, 90 30, 82 48 Z" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1.2" />
            <path d="M76 44 C73 30, 73 14, 78 12 C83 14, 84 32, 80 44 Z" fill="url(#graphite)" />
            <rect x="76.5" y="16" width="3" height="26" rx="1.5" fill={glow} className="bunny-glow" opacity=".95" />
            <line x1="71" y1="30" x2="85" y2="30" stroke="#9aa5b4" strokeWidth="1" opacity=".7" />
            <line x1="72" y1="20" x2="84" y2="20" stroke="#9aa5b4" strokeWidth="1" opacity=".7" />
          </g>
          {/* ear joints */}
          <circle cx="42" cy="49" r="4" fill="url(#graphite)" stroke="#9aa5b4" strokeWidth="1" />
          <circle cx="78" cy="49" r="4" fill="url(#graphite)" stroke="#9aa5b4" strokeWidth="1" />

          {/* ---- Head ---- */}
          <rect x="24" y="44" width="72" height="52" rx="22" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1.4" />
          {/* graphite faceplate */}
          <rect x="28" y="54" width="64" height="32" rx="16" fill="url(#visor)" />
          {/* digital eyes */}
          <g clipPath="url(#visorClip)">
            <g className="bunny-eyes">
              <g className="bunny-pupils">
                <rect x="40" y="63" width="14" height="12" rx="4" fill={eye} className="bunny-glow" />
                <rect x="66" y="63" width="14" height="12" rx="4" fill={eye} className="bunny-glow" />
                {/* pixel highlights */}
                <rect x="43" y="65" width="3" height="3" fill="#ffffff" opacity=".9" />
                <rect x="69" y="65" width="3" height="3" fill="#ffffff" opacity=".9" />
              </g>
            </g>
            {/* search sweep line */}
            <rect className="bunny-sweep" x="30" y="68" width="60" height="3" fill={glow} opacity="0" />
          </g>
          {/* nose + mouth lights */}
          <rect x="56" y="88" width="8" height="3" rx="1.5" fill={glow} opacity=".9" className="bunny-glow" />
          <path d="M50 93 Q60 98 70 93" stroke="#9aa5b4" strokeWidth="1.2" fill="none" />
          {/* cheek vents */}
          <g stroke="#9aa5b4" strokeWidth="1" opacity=".6">
            <line x1="29" y1="80" x2="34" y2="80" /> <line x1="29" y1="84" x2="34" y2="84" />
            <line x1="86" y1="80" x2="91" y2="80" /> <line x1="86" y1="84" x2="91" y2="84" />
          </g>

          {/* ---- Neck + body ---- */}
          <rect x="52" y="95" width="16" height="8" rx="3" fill="url(#graphite)" />
          <path d="M34 103 h52 a10 10 0 0 1 10 10 v18 a10 10 0 0 1 -10 10 h-52 a10 10 0 0 1 -10 -10 v-18 a10 10 0 0 1 10 -10 z" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1.4" />
          {/* chest core */}
          <circle cx="60" cy="122" r="9" fill="url(#graphite)" stroke="#9aa5b4" strokeWidth="1" />
          <circle cx="60" cy="122" r="4.5" fill={glow} className="bunny-glow" />
          {/* shoulder joints */}
          <circle cx="30" cy="112" r="5" fill="url(#graphite)" stroke="#9aa5b4" strokeWidth="1" />
          <circle cx="90" cy="112" r="5" fill="url(#graphite)" stroke="#9aa5b4" strokeWidth="1" />
          {/* little arms */}
          <rect x="21" y="114" width="7" height="18" rx="3.5" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1" />
          <rect x="92" y="114" width="7" height="18" rx="3.5" fill="url(#armor)" stroke="#9aa5b4" strokeWidth="1" />
          {/* feet */}
          <rect x="34" y="139" width="20" height="8" rx="4" fill="url(#graphite)" />
          <rect x="66" y="139" width="20" height="8" rx="4" fill="url(#graphite)" />
          <rect x="37" y="142" width="14" height="2" rx="1" fill={glow} opacity=".7" />
          <rect x="69" y="142" width="14" height="2" rx="1" fill={glow} opacity=".7" />
        </g>
      </svg>
    </div>
  );
}
