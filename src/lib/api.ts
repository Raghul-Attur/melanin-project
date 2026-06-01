import type { AnalysisResult } from "@/types";
import type { CapturedFrame } from "@/components/camera/FrameCapture";

// Default: relative path → goes through the Next.js proxy route (src/app/api/analyze/route.ts)
// This avoids mixed-content errors and localhost-resolution problems on mobile.
// Override with NEXT_PUBLIC_API_URL to hit FastAPI directly (e.g. in production).
function analyzeUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL
    ? `${process.env.NEXT_PUBLIC_API_URL}/analyze`
    : "/api/analyze";
}

export async function analyzeFrames(frames: CapturedFrame[]): Promise<AnalysisResult> {
  const res = await fetch(analyzeUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      frames: frames.map((f) => ({ data: f.dataUrl, scenario: f.scenario })),
    }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.detail ?? `Server error ${res.status}`);
  }

  return res.json() as Promise<AnalysisResult>;
}
