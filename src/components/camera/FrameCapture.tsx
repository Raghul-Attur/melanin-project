"use client";

import { useRef, useCallback, useState } from "react";
import { FrameQuality } from "@/types";

export interface CapturedFrame {
  dataUrl: string;         // base64 JPEG for sending to API
  quality: FrameQuality;
  scenario: "outdoor" | "window" | "indoor";
  capturedAt: number;
}

interface FrameCaptureProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  scenario: "outdoor" | "window" | "indoor";
  targetFrames?: number;   // how many good frames to collect (default 2)
  onFramesCaptured: (frames: CapturedFrame[]) => void;
  onProgress?: (current: number, target: number) => void;
  onQualityFeedback?: (feedback: string) => void;
}

const QUALITY = {
  MIN_LUMINANCE: 30,
  MAX_LUMINANCE: 235,
  JPEG_QUALITY: 0.92,
  CAPTURE_WIDTH: 1280,
  CAPTURE_HEIGHT: 720,
} as const;

// After this many failed attempts, bypass luminance check too
const FALLBACK_AFTER_ATTEMPTS = 10;

export default function FrameCapture({
  videoRef,
  scenario,
  targetFrames = 2,
  onFramesCaptured,
  onProgress,
  onQualityFeedback,
}: FrameCaptureProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedCount, setCapturedCount] = useState(0);
  const framesRef = useRef<CapturedFrame[]>([]);

  // Assess a single frame for usability before accepting it
  const assessQuality = useCallback(
    (canvas: HTMLCanvasElement): FrameQuality => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return { usable: false, reason: "no_face" };

      const { width, height } = canvas;

      // Sample the centre region — where the face should be
      const sampleX = Math.floor(width * 0.25);
      const sampleY = Math.floor(height * 0.2);
      const sampleH = Math.floor(height * 0.6);

      const imageData = ctx.getImageData(sampleX, sampleY, Math.floor(width * 0.5), sampleH);
      const pixels = imageData.data;

      // Luminance check
      let totalLuminance = 0;
      let pixelCount = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        // Rec.709 luminance coefficients
        totalLuminance += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        pixelCount++;
      }
      const luminance = totalLuminance / pixelCount;

      if (luminance < QUALITY.MIN_LUMINANCE) {
        return { usable: false, reason: "too_dark", luminance };
      }
      if (luminance > QUALITY.MAX_LUMINANCE) {
        return { usable: false, reason: "too_bright", luminance };
      }

      return { usable: true, luminance };
    },
    []
  );

  const getFeedbackMessage = (quality: FrameQuality): string => {
    switch (quality.reason) {
      case "too_dark":
        return "Too dark — move to better light";
      case "too_bright":
        return "Too bright — step back from the light";
      case "no_face":
        return "Centre your face in the frame";
      default:
        return "Adjusting...";
    }
  };

  const captureFrame = useCallback(async (ignoreQuality = false): Promise<CapturedFrame | null> => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return null;

    canvas.width = QUALITY.CAPTURE_WIDTH;
    canvas.height = QUALITY.CAPTURE_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const quality = assessQuality(canvas);

    if (!quality.usable && !ignoreQuality) {
      onQualityFeedback?.(getFeedbackMessage(quality));
      return null;
    }

    const dataUrl = canvas.toDataURL("image/jpeg", QUALITY.JPEG_QUALITY);
    return { dataUrl, quality, scenario, capturedAt: Date.now() };
  }, [videoRef, scenario, assessQuality, onQualityFeedback]);

  const startCapture = useCallback(async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    framesRef.current = [];
    setCapturedCount(0);

    const MAX_ATTEMPTS = 24;
    let attempts = 0;

    while (framesRef.current.length < targetFrames && attempts < MAX_ATTEMPTS) {
      attempts++;
      await new Promise((r) => setTimeout(r, 300));

      // After FALLBACK_AFTER_ATTEMPTS failures, bypass quality gate so the
      // user isn't stuck forever — the backend's face detector is more robust
      const ignoreQuality = attempts > FALLBACK_AFTER_ATTEMPTS && framesRef.current.length === 0;
      const frame = await captureFrame(ignoreQuality);

      if (frame) {
        framesRef.current.push(frame);
        const newCount = framesRef.current.length;
        setCapturedCount(newCount);
        onProgress?.(newCount, targetFrames);
        onQualityFeedback?.("");
      }
    }

    setIsCapturing(false);

    if (framesRef.current.length >= 1) {
      onFramesCaptured(framesRef.current);
    } else {
      onQualityFeedback?.("Couldn't capture — try moving to better light.");
    }
  }, [
    isCapturing,
    targetFrames,
    captureFrame,
    onFramesCaptured,
    onProgress,
    onQualityFeedback,
  ]);

  return (
    <>
      {/* Hidden canvas — only used for frame extraction */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <button
        onClick={startCapture}
        disabled={isCapturing}
        className={`
          w-20 h-20 rounded-full border-4 border-white
          flex items-center justify-center
          transition-all duration-200
          ${isCapturing
            ? "bg-white/20 scale-95"
            : "bg-white/10 active:scale-95 active:bg-white/30"
          }
        `}
        aria-label="Capture frame"
      >
        {isCapturing ? (
          <span className="text-white text-sm font-medium">
            {capturedCount}/{targetFrames}
          </span>
        ) : (
          <div className="w-14 h-14 rounded-full bg-white" />
        )}
      </button>
    </>
  );
}