"""
Face detection and skin-tone Lab extraction via OpenCV.

Pipeline per frame:
  1. Decode base64 JPEG → BGR numpy array
  2. Haar-cascade face detection → bounding box
  3. Crop inner 75% of face box (avoids hair edges, ears)
  4. Convert BGR → CIE L*a*b* (float, D65)
  5. Skin-pixel mask: filter out hair (too dark), sclera (too bright), lips (high a)
  6. Average valid pixels
  7. Apply illuminant correction for non-D65 lighting (warm indoor, window)
"""

from __future__ import annotations

import base64
from typing import Optional

import cv2
import numpy as np

from models.schemas import FrameReading


# Skin-pixel thresholds in standard CIE L*a*b* (float32 from OpenCV).
# These are calibrated for MST 5–10 (dark skin tones).
# L_MAX intentionally kept low: forehead highlights, background walls, and
# light clothing all score L > 60 and must be excluded.
_SKIN_L_MIN = 16.0   # darker → deep shadow / hair roots
_SKIN_L_MAX = 58.0   # brighter → forehead highlight / background wall
_SKIN_A_MIN = 4.0    # skin always has some red; grey walls are near 0
_SKIN_A_MAX = 22.0   # very high a → lip / mucosa
_SKIN_B_MIN = 4.0    # skin always has some yellow
_SKIN_B_MAX = 28.0   # very high b → saturated non-skin
_MIN_SKIN_PIXELS = 150

# Illuminant correction offsets (ΔL, Δa, Δb) subtracted from measured values.
# Camera AWB under-corrects for non-D65 sources; these empirical offsets
# push the result back toward neutral D65.
# "outdoor"  → daylight ≈ D65, reference point, no correction.
# "window"   → north-facing window is close to D65, very minor warm bias.
# "indoor"   → warm LED / tungsten (~2700–3200 K) leaves a yellow-red cast.
_ILLUMINANT_CORRECTION: dict[str, tuple[float, float, float]] = {
    "outdoor": (0.0,  0.0,  0.0),
    "window":  (0.0,  0.0, -1.0),
    "indoor":  (0.0, -1.0, -4.5),
}


def _classify_undertone(a: float, b: float) -> str:
    # b encodes yellow-blue; a encodes red-green
    if b > 16.0:
        return "warm"
    if b < 10.0:
        return "cool"
    # moderate yellow: check red channel to separate olive from neutral
    if a < 7.0:
        return "olive"
    return "neutral"


_HAAR = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"


class SkinAnalyzer:
    def __init__(self) -> None:
        self._cascade = cv2.CascadeClassifier(_HAAR)
        if self._cascade.empty():
            raise RuntimeError(f"Could not load Haar cascade from {_HAAR}")

    def close(self) -> None:
        pass  # CascadeClassifier has no explicit teardown

    # ── public ───────────────────────────────────────────────────────────────

    def analyze_frame(self, data_url: str, scenario: str = "outdoor") -> Optional[FrameReading]:
        img_bgr = self._decode(data_url)
        if img_bgr is None:
            return None

        bbox = self._detect_face(img_bgr)
        if bbox is None:
            return None

        return self._extract_lab(img_bgr, bbox, scenario)

    # ── internal ─────────────────────────────────────────────────────────────

    def _decode(self, data_url: str) -> Optional[np.ndarray]:
        try:
            payload = data_url.split(",", 1)[1] if "," in data_url else data_url
            raw = base64.b64decode(payload)
            arr = np.frombuffer(raw, np.uint8)
            img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            return img if img is not None and img.size > 0 else None
        except Exception:
            return None

    def _detect_face(
        self, img_bgr: np.ndarray
    ) -> Optional[tuple[int, int, int, int]]:
        gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
        h, w = img_bgr.shape[:2]
        faces = self._cascade.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(max(80, w // 10), max(80, h // 10)),
        )
        if not len(faces):
            return None
        # Use the largest detected face
        x, y, fw, fh = max(faces, key=lambda f: f[2] * f[3])
        return (int(x), int(y), int(fw), int(fh))

    def _extract_lab(
        self, img_bgr: np.ndarray, bbox: tuple[int, int, int, int], scenario: str = "outdoor"
    ) -> Optional[FrameReading]:
        x, y, fw, fh = bbox
        h, w = img_bgr.shape[:2]

        # Trim 12.5% from each horizontal edge, 10% from top/bottom to shed
        # hair, ears, and chin shadow before skin sampling
        # Horizontal: drop 18% each side (ears, shadow at jaw edge)
        # Vertical: skip top 28% (hairline + forehead highlight, always lightest)
        #           skip bottom 10% (chin, often in shadow)
        # This keeps the cheek / nose / mid-face band — most stable for tone.
        px = int(fw * 0.18)
        py_top = int(fh * 0.28)
        py_bot = int(fh * 0.10)
        x1, y1 = x + px, y + py_top
        x2, y2 = min(w, x + fw - px), min(h, y + fh - py_bot)

        if x2 <= x1 or y2 <= y1:
            return None

        face = img_bgr[y1:y2, x1:x2]

        # OpenCV float32 BGR → Lab gives L ∈ [0,100], a/b ∈ [-127,127]
        face_f = face.astype(np.float32) / 255.0
        lab = cv2.cvtColor(face_f, cv2.COLOR_BGR2Lab)

        L_ch = lab[:, :, 0]
        a_ch = lab[:, :, 1]
        b_ch = lab[:, :, 2]

        skin_mask = (
            (L_ch > _SKIN_L_MIN) & (L_ch < _SKIN_L_MAX)
            & (a_ch > _SKIN_A_MIN) & (a_ch < _SKIN_A_MAX)
            & (b_ch > _SKIN_B_MIN) & (b_ch < _SKIN_B_MAX)
        )

        total_px = L_ch.size
        valid_px = int(skin_mask.sum())

        if valid_px < _MIN_SKIN_PIXELS:
            return None

        # Median is far more robust than mean — a few bright highlight pixels
        # or stray background pixels cannot drag the result significantly.
        mean_L = float(np.median(L_ch[skin_mask]))
        mean_a = float(np.median(a_ch[skin_mask]))
        mean_b = float(np.median(b_ch[skin_mask]))
        rejection = 1.0 - valid_px / total_px

        dL, da, db = _ILLUMINANT_CORRECTION.get(scenario, (0.0, 0.0, 0.0))
        mean_L += dL
        mean_a += da
        mean_b += db

        return FrameReading(
            L=round(mean_L, 2),
            a=round(mean_a, 2),
            b=round(mean_b, 2),
            undertone=_classify_undertone(mean_a, mean_b),
            pixel_count=valid_px,
            rejection_rate=round(rejection, 3),
        )
