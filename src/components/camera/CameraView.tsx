"use client";

import { useEffect, useCallback, useState, useRef } from "react";
import { CameraPermissionState } from "@/types";

interface CameraViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onStreamReady?: (stream: MediaStream) => void;
  onPermissionChange?: (state: CameraPermissionState) => void;
  facingMode?: "user" | "environment";
  mirrored?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export default function CameraView({
  videoRef,
  onStreamReady,
  onPermissionChange,
  facingMode = "environment",
  mirrored,
  className = "",
  style,
}: CameraViewProps) {
  // Default: mirror front camera so it feels like a selfie mirror
  const shouldMirror = mirrored ?? facingMode === "user";
  const [permissionState, setPermissionState] =
    useState<CameraPermissionState>("idle");
  const [error, setError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const updatePermission = useCallback(
    (state: CameraPermissionState) => {
      setPermissionState(state);
      onPermissionChange?.(state);
    },
    [onPermissionChange]
  );

  const startCamera = useCallback(async () => {
    // Yield before touching state so this fn is safe to call from a useEffect body
    await Promise.resolve();
    updatePermission("requesting");
    setError(null);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    try {
      const preferred = facingMode === "user"
        ? [
            { facingMode: { exact: "user" }, width: { ideal: 1280 }, height: { ideal: 720 } },
            { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          ]
        : [
            { facingMode: { exact: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
            { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
          ];
      const attempts = [...preferred, true];

      let stream: MediaStream | null = null;
      let lastError: DOMException | null = null;

      for (const videoConstraint of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false,
          });
          console.log("Camera started:", JSON.stringify(videoConstraint));
          break;
        } catch (e) {
          lastError = e as DOMException;
          console.warn("Camera attempt failed:", JSON.stringify(videoConstraint));
          continue;
        }
      }

      if (!stream) throw lastError ?? new Error("All camera attempts failed");

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await new Promise<void>((resolve) => {
          if (!videoRef.current) return resolve();
          videoRef.current.onloadedmetadata = () => resolve();
          setTimeout(() => resolve(), 3000);
        });
        await videoRef.current.play();
        console.log("Video playing —", videoRef.current.videoWidth, "x", videoRef.current.videoHeight);
      }

      updatePermission("granted");
      onStreamReady?.(stream);

    } catch (err) {
      const domError = err as DOMException;
      console.error("Camera error:", domError.name, domError.message);
      if (domError.name === "NotAllowedError" || domError.name === "PermissionDeniedError") {
        updatePermission("denied");
        setError("Camera access denied. Allow camera access and reload.");
      } else if (domError.name === "NotFoundError") {
        updatePermission("unavailable");
        setError("No camera found on this device.");
      } else if (domError.name === "NotReadableError") {
        updatePermission("unavailable");
        setError("Camera is in use by another app.");
      } else {
        updatePermission("unavailable");
        setError(`Camera error: ${domError.name} — ${domError.message}`);
      }
    }
  }, [facingMode, onStreamReady, updatePermission, videoRef]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- camera init is async; setState calls inside startCamera run after the effect body returns
    void startCamera();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      } else {
        void startCamera();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [startCamera]);

  if (permissionState === "denied" || permissionState === "unavailable") {
    return (
      <div
        style={{
          ...style,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#000",
          padding: "1.5rem",
          textAlign: "center",
          gap: "1rem",
        }}
        className={className}
      >
        <p style={{ color: "rgba(255,255,255,0.7)", fontSize: "14px", lineHeight: 1.6 }}>
          {error}
        </p>
        {permissionState === "denied" && (
          <button
            onClick={() => void startCamera()}
            style={{
              padding: "12px 24px",
              background: "white",
              color: "black",
              borderRadius: "999px",
              fontSize: "14px",
              fontWeight: 500,
              border: "none",
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className={className}
      style={{
        position: "absolute",
        inset: 0,
        background: "#000",
        ...style,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: shouldMirror ? "scaleX(-1)" : "none",
          opacity: 1,
        }}
      />

      {permissionState !== "granted" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#000",
          }}
        >
          <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
}