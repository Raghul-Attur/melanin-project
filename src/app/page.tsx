"use client";

import { useRef, useState, useCallback } from "react";
import CameraView from "@/components/camera/CameraView";
import FrameCapture, { CapturedFrame } from "@/components/camera/FrameCapture";
import ResultsView from "@/components/results/ResultsView";
import { analyzeFrames } from "@/lib/api";
import type { AnalysisResult } from "@/types";
import type { CameraPermissionState } from "@/types";

type AppState = "camera" | "analyzing" | "results";
type Lighting = "outdoor" | "window" | "indoor";

const LIGHTING_OPTIONS: { value: Lighting; label: string; hint: string }[] = [
  { value: "outdoor", label: "☀️ Daylight",   hint: "Outdoors or bright sun" },
  { value: "window",  label: "🪟 Window",     hint: "Near a window indoors" },
  { value: "indoor",  label: "💡 Warm light", hint: "Indoor lamp or LED" },
];

export default function Home() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isReady, setIsReady] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [permState, setPermState] = useState<CameraPermissionState>("idle");
  const [appState, setAppState] = useState<AppState>("camera");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lighting, setLighting] = useState<Lighting>("outdoor");
  const [facing, setFacing] = useState<"environment" | "user">("environment");

  const handleFlip = useCallback(() => {
    setIsReady(false);
    setFacing((f) => f === "environment" ? "user" : "environment");
  }, []);

  const handleFramesCaptured = useCallback(async (frames: CapturedFrame[]) => {
    setAppState("analyzing");
    setError(null);
    try {
      const data = await analyzeFrames(frames);
      setResult(data);
      setAppState("results");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Analysis failed";
      setError(msg);
      setAppState("camera");
    }
  }, []);

  const handleScanAgain = useCallback(() => {
    setResult(null);
    setError(null);
    setFeedback("");
    setAppState("camera");
  }, []);

  if (appState === "results" && result) {
    return <ResultsView result={result} onScanAgain={handleScanAgain} />;
  }

  return (
    <div style={{ position: "fixed", inset: 0, width: "100dvw", height: "100dvh", background: "#000", overflow: "hidden" }}>

      {/* key={facing} forces a clean remount (stops old stream, starts new) on flip */}
      <CameraView
        key={facing}
        videoRef={videoRef}
        facingMode={facing}
        onStreamReady={() => setIsReady(true)}
        onPermissionChange={setPermState}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />

      {/* Bottom gradient */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0, height: "220px",
        background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 100%)",
        pointerEvents: "none", zIndex: 10,
      }} />

      {/* Face oval guide — darkens outside the oval so the user knows where to position */}
      {appState === "camera" && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 11, pointerEvents: "none",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <div style={{
            width: "68vw", height: "88vw",
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.5)",
            marginTop: "-8vh",
            boxShadow: "0 0 0 9999px rgba(0,0,0,0.35)",
          }} />
        </div>
      )}

      {/* Analysing overlay */}
      {appState === "analyzing" && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 50,
          background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)",
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: "1rem",
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: "50%",
            border: "3px solid rgba(255,255,255,0.2)",
            borderTopColor: "#fff",
            animation: "spin 0.8s linear infinite",
          }} />
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "15px", fontWeight: 500 }}>
            Analysing your skin tone…
          </p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </div>
      )}

      {/* UI overlay (camera mode) */}
      {appState === "camera" && (
        <div style={{
          position: "absolute", inset: 0, zIndex: 20,
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "flex-end",
          paddingBottom: "calc(env(safe-area-inset-bottom) + 2.5rem)",
        }}>
          {/* Debug badge */}
          <div style={{
            position: "absolute", top: "1rem", left: "1rem",
            background: "rgba(0,0,0,0.7)", color: "white",
            fontSize: "11px", padding: "4px 10px",
            borderRadius: "999px", fontFamily: "monospace",
          }}>
            {permState} · ready: {isReady.toString()}
          </div>

          {/* Flip camera button */}
          <button
            type="button"
            onClick={handleFlip}
            style={{
              position: "absolute", top: "1rem", right: "1rem",
              width: 44, height: 44, borderRadius: "50%",
              background: "rgba(0,0,0,0.5)", border: "1.5px solid rgba(255,255,255,0.3)",
              display: "flex", alignItems: "center", justifyContent: "center",
              cursor: "pointer",
            }}
            aria-label="Flip camera"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 7h-9"/>
              <path d="M14 17H5"/>
              <polyline points="15 2 20 7 15 12"/>
              <polyline points="9 22 4 17 9 12"/>
            </svg>
          </button>

          <div style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            gap: "12px", marginBottom: "2rem", textAlign: "center", padding: "0 1.5rem",
          }}>
            {error && (
              <p style={{
                color: "#f87171", fontSize: "13px",
                background: "rgba(0,0,0,0.5)", padding: "6px 16px", borderRadius: "999px",
              }}>
                {error}
              </p>
            )}

            {feedback ? (
              <p style={{
                color: "#fcd34d", fontSize: "13px",
                background: "rgba(0,0,0,0.4)", padding: "6px 16px", borderRadius: "999px",
              }}>
                {feedback}
              </p>
            ) : (
              <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "14px" }}>
                Fill the oval with your face
              </p>
            )}
          </div>

          {/* Lighting picker */}
          <div style={{
            display: "flex", gap: "8px", marginBottom: "1.5rem",
          }}>
            {LIGHTING_OPTIONS.map((opt) => (
              <button
                type="button"
                key={opt.value}
                onClick={() => setLighting(opt.value)}
                style={{
                  padding: "6px 12px", borderRadius: "999px", fontSize: "12px",
                  fontWeight: 500, cursor: "pointer", border: "1.5px solid",
                  borderColor: lighting === opt.value ? "#fff" : "rgba(255,255,255,0.3)",
                  background: lighting === opt.value ? "rgba(255,255,255,0.15)" : "transparent",
                  color: lighting === opt.value ? "#fff" : "rgba(255,255,255,0.5)",
                  transition: "all 0.15s",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div style={{ opacity: isReady ? 1 : 0, pointerEvents: isReady ? "auto" : "none" }}>
            <FrameCapture
              videoRef={videoRef}
              scenario={lighting}
              targetFrames={2}
              onFramesCaptured={handleFramesCaptured}
              onQualityFeedback={setFeedback}
              onProgress={(current, target) => console.log(`Frame ${current}/${target}`)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
