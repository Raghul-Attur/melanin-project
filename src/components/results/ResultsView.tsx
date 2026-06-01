"use client";

import type { AnalysisResult, ShadeMatch } from "@/types";

// Approximate hex values for Monk Skin Tone scale 1–10
const MST_COLORS: Record<number, string> = {
  1: "#f6ede4", 2: "#f3e7db", 3: "#f7ead0", 4: "#eadaba",
  5: "#d7bd96", 6: "#a07850", 7: "#825c43", 8: "#604134",
  9: "#3a312a", 10: "#292420",
};

const UNDERTONE_LABEL: Record<string, string> = {
  warm: "Warm", cool: "Cool", olive: "Olive", neutral: "Neutral",
};

const RATING_BG: Record<string, string> = {
  A: "#16a34a", B: "#2563eb", C: "#d97706", D: "#dc2626",
};

interface Props {
  result: AnalysisResult;
  onScanAgain: () => void;
}

export default function ResultsView({ result, onScanAgain }: Props) {
  const { skin_tone, matches } = result;
  const mstColor = MST_COLORS[skin_tone.mst_estimate] ?? "#825c43";

  return (
    <div style={{
      position: "fixed", inset: 0, background: "#0a0a0a",
      overflowY: "auto", WebkitOverflowScrolling: "touch",
      paddingBottom: "calc(env(safe-area-inset-bottom) + 2rem)",
    }}>

      {/* Header */}
      <div style={{
        position: "sticky", top: 0, zIndex: 10,
        background: "rgba(10,10,10,0.9)", backdropFilter: "blur(12px)",
        padding: "calc(env(safe-area-inset-top) + 1rem) 1.25rem 1rem",
        display: "flex", alignItems: "center", justifyContent: "space-between",
      }}>
        <h1 style={{ color: "#fff", fontSize: "17px", fontWeight: 600, margin: 0 }}>
          Your Shade Match
        </h1>
        <button
          onClick={onScanAgain}
          style={{
            background: "rgba(255,255,255,0.1)", border: "none",
            color: "#fff", fontSize: "13px", fontWeight: 500,
            padding: "6px 14px", borderRadius: "999px", cursor: "pointer",
          }}
        >
          Scan again
        </button>
      </div>

      <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1.25rem" }}>

        {/* Skin tone card */}
        <div style={{
          background: "#1a1a1a", borderRadius: "16px",
          padding: "1.25rem", display: "flex", gap: "1rem", alignItems: "center",
        }}>
          <div style={{
            width: 64, height: 64, borderRadius: "50%",
            background: mstColor, flexShrink: 0,
            boxShadow: `0 0 0 3px rgba(255,255,255,0.08)`,
          }} />
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.5rem" }}>
              <span style={{ color: "#fff", fontSize: "28px", fontWeight: 700, lineHeight: 1 }}>
                MST {skin_tone.mst_estimate}
              </span>
              <span style={{
                color: "rgba(255,255,255,0.5)", fontSize: "12px",
                background: "rgba(255,255,255,0.08)", padding: "2px 8px",
                borderRadius: "999px",
              }}>
                {UNDERTONE_LABEL[skin_tone.undertone.dominant]}
              </span>
            </div>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: "12px", margin: "6px 0 0" }}>
              L {skin_tone.L} · a {skin_tone.a} · b {skin_tone.b}
            </p>
            <div style={{ marginTop: "10px" }}>
              <UndertoneBar probs={skin_tone.undertone.probabilities} />
            </div>
          </div>
        </div>

        {/* Section label */}
        <p style={{ color: "rgba(255,255,255,0.35)", fontSize: "11px",
          fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase",
          margin: 0,
        }}>
          Top matches — {matches.length} shades
        </p>

        {/* Shade cards */}
        {matches.map((m, i) => (
          <ShadeCard key={i} match={m} />
        ))}

        {/* Disclaimer */}
        <p style={{ color: "rgba(255,255,255,0.2)", fontSize: "11px",
          textAlign: "center", margin: "0.5rem 0 0", lineHeight: 1.6,
        }}>
          Lab values measured under ambient light may vary from store swatches.
          Always test on your jawline before buying.
        </p>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function UndertoneBar({ probs }: { probs: Record<string, number> }) {
  const order = ["warm", "neutral", "olive", "cool"];
  const COLORS: Record<string, string> = {
    warm: "#f59e0b", neutral: "#a8a29e", olive: "#84cc16", cool: "#60a5fa",
  };
  return (
    <div style={{ display: "flex", gap: "3px", borderRadius: "4px", overflow: "hidden", height: "6px" }}>
      {order.map((k) => (
        <div key={k} style={{
          flex: probs[k] ?? 0,
          background: COLORS[k],
          opacity: 0.8,
        }} />
      ))}
    </div>
  );
}

function ShadeCard({ match }: { match: ShadeMatch }) {
  const ratingBg = RATING_BG[match.rating] ?? "#555";

  return (
    <div style={{
      background: "#1a1a1a", borderRadius: "14px", padding: "1rem",
      display: "flex", gap: "0.875rem", alignItems: "flex-start",
    }}>
      {/* Swatch */}
      <div style={{
        width: 44, height: 44, borderRadius: "10px", flexShrink: 0,
        background: labToHex(match.swatch_lab.L, match.swatch_lab.a, match.swatch_lab.b),
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08)",
      }} />

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "0.5rem" }}>
          <div>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: "11px", margin: 0 }}>
              {match.brand}
            </p>
            <p style={{ color: "#fff", fontSize: "14px", fontWeight: 600, margin: "2px 0 0" }}>
              {match.shade_name}
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px", flexShrink: 0 }}>
            <span style={{
              background: ratingBg, color: "#fff",
              fontSize: "11px", fontWeight: 700,
              width: 22, height: 22, borderRadius: "6px",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              {match.rating}
            </span>
            <span style={{ color: "rgba(255,255,255,0.35)", fontSize: "11px" }}>
              ΔE {match.delta_e}
            </span>
          </div>
        </div>

        {/* Tags */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "8px" }}>
          {[match.undertone, match.finish, match.coverage].map((tag) => (
            <span key={tag} style={{
              background: "rgba(255,255,255,0.07)", color: "rgba(255,255,255,0.5)",
              fontSize: "10px", padding: "2px 7px", borderRadius: "999px",
              textTransform: "capitalize",
            }}>
              {tag}
            </span>
          ))}
          {match.available_nykaa && (
            <span style={{
              background: "rgba(252,100,100,0.12)", color: "#fc6464",
              fontSize: "10px", padding: "2px 7px", borderRadius: "999px",
            }}>
              Nykaa
            </span>
          )}
          {match.available_amazon_in && (
            <span style={{
              background: "rgba(255,165,0,0.12)", color: "#ffa500",
              fontSize: "10px", padding: "2px 7px", borderRadius: "999px",
            }}>
              Amazon
            </span>
          )}
        </div>

        {match.price_inr && (
          <p style={{ color: "rgba(255,255,255,0.4)", fontSize: "12px", margin: "6px 0 0" }}>
            ₹{match.price_inr.toLocaleString("en-IN")}
          </p>
        )}
      </div>
    </div>
  );
}

// Convert CIE L*a*b* → approximate hex for display swatches
function labToHex(L: number, a: number, b: number): string {
  // Lab → XYZ (D65)
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const d = 0.008856;
  const X = (fx ** 3 > d ? fx ** 3 : (fx - 16 / 116) / 7.787) * 0.95047;
  const Y = fy ** 3 > d ? fy ** 3 : (fy - 16 / 116) / 7.787;
  const Z = (fz ** 3 > d ? fz ** 3 : (fz - 16 / 116) / 7.787) * 1.08883;

  // XYZ → linear sRGB
  let r =  X *  3.2406 + Y * -1.5372 + Z * -0.4986;
  let g =  X * -0.9689 + Y *  1.8758 + Z *  0.0415;
  let bv = X *  0.0557 + Y * -0.2040 + Z *  1.0570;

  // Gamma
  const gamma = (v: number) => v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : 12.92 * v;
  const clamp = (v: number) => Math.max(0, Math.min(1, gamma(v)));

  const toHex = (v: number) => Math.round(clamp(v) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(bv)}`;
}
