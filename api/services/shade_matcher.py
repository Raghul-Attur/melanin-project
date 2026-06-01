"""
Foundation shade matching service.

Matching logic:
  1. Compute CIEDE2000 colour distance from user Lab to each shade swatch
  2. Convert distance + undertone compatibility to a 0-100 match_score
  3. Return top 5 matches sorted by match_score descending

CIEDE2000 formula: ISO 11664-6 / CIE 142-2001
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Literal

import numpy as np

from models.schemas import FrameReading, ShadeMatch, SkinToneReading, SwatchLab, UndertoneResult

_SHADES_PATH = Path(__file__).parent.parent / "data" / "shades.json"


def _ciede2000(lab1: tuple[float, float, float], lab2: tuple[float, float, float]) -> float:
    """Return CIEDE2000 ΔE between two L*a*b* triplets."""
    L1, a1, b1 = lab1
    L2, a2, b2 = lab2
    kL = kC = kH = 1.0

    C1 = math.sqrt(a1 * a1 + b1 * b1)
    C2 = math.sqrt(a2 * a2 + b2 * b2)
    C_avg7 = ((C1 + C2) / 2.0) ** 7
    G = 0.5 * (1.0 - math.sqrt(C_avg7 / (C_avg7 + 25.0 ** 7)))

    a1p = a1 * (1.0 + G)
    a2p = a2 * (1.0 + G)
    C1p = math.sqrt(a1p * a1p + b1 * b1)
    C2p = math.sqrt(a2p * a2p + b2 * b2)

    h1p = math.degrees(math.atan2(b1, a1p)) % 360.0
    h2p = math.degrees(math.atan2(b2, a2p)) % 360.0

    dLp = L2 - L1
    dCp = C2p - C1p

    if C1p * C2p == 0.0:
        dhp = 0.0
    elif abs(h2p - h1p) <= 180.0:
        dhp = h2p - h1p
    elif h2p - h1p > 180.0:
        dhp = h2p - h1p - 360.0
    else:
        dhp = h2p - h1p + 360.0

    dHp = 2.0 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp / 2.0))

    Lp_avg = (L1 + L2) / 2.0
    Cp_avg = (C1p + C2p) / 2.0

    if C1p * C2p == 0.0:
        Hp_avg = h1p + h2p
    elif abs(h1p - h2p) <= 180.0:
        Hp_avg = (h1p + h2p) / 2.0
    elif h1p + h2p < 360.0:
        Hp_avg = (h1p + h2p + 360.0) / 2.0
    else:
        Hp_avg = (h1p + h2p - 360.0) / 2.0

    T = (
        1.0
        - 0.17 * math.cos(math.radians(Hp_avg - 30.0))
        + 0.24 * math.cos(math.radians(2.0 * Hp_avg))
        + 0.32 * math.cos(math.radians(3.0 * Hp_avg + 6.0))
        - 0.20 * math.cos(math.radians(4.0 * Hp_avg - 63.0))
    )

    SL = 1.0 + 0.015 * (Lp_avg - 50.0) ** 2 / math.sqrt(20.0 + (Lp_avg - 50.0) ** 2)
    SC = 1.0 + 0.045 * Cp_avg
    SH = 1.0 + 0.015 * Cp_avg * T

    d_theta = 30.0 * math.exp(-((Hp_avg - 275.0) / 25.0) ** 2)
    Cp_avg7 = Cp_avg ** 7
    RC = 2.0 * math.sqrt(Cp_avg7 / (Cp_avg7 + 25.0 ** 7))
    RT = -math.sin(math.radians(2.0 * d_theta)) * RC

    return math.sqrt(
        (dLp / (kL * SL)) ** 2
        + (dCp / (kC * SC)) ** 2
        + (dHp / (kH * SH)) ** 2
        + RT * (dCp / (kC * SC)) * (dHp / (kH * SH))
    )


def _undertone_probs(a: float, b: float) -> dict[str, float]:
    """Soft probability for each undertone using distance from Lab centroids."""
    centroids = {
        "warm":    (9.0, 20.0),
        "cool":    (12.0, 7.0),
        "olive":   (5.0, 14.0),
        "neutral": (9.0, 13.0),
    }
    scores = {k: -math.sqrt((a - ca) ** 2 + (b - cb) ** 2) for k, (ca, cb) in centroids.items()}
    vals = np.array(list(scores.values()), dtype=np.float64)
    exp_vals = np.exp(vals - vals.max())
    probs = exp_vals / exp_vals.sum()
    return {k: round(float(p), 3) for k, p in zip(scores.keys(), probs)}


def _lab_to_mst(L: float) -> int:
    """Approximate CIE L* → Monk Skin Tone scale (1–10)."""
    thresholds = [73, 65, 57, 49, 42, 36, 30, 24, 18]
    for i, thresh in enumerate(thresholds, start=1):
        if L > thresh:
            return i
    return 10


def _score(delta_e: float, user_undertone: str, shade_undertone: str) -> int:
    base = max(0.0, 100.0 - delta_e * 5.0)
    if user_undertone == shade_undertone:
        base = min(100.0, base + 8.0)
    elif user_undertone == "neutral" or shade_undertone == "neutral":
        base = min(100.0, base + 3.0)
    return round(base)


def _rating(score: int) -> Literal["A", "B", "C", "D"]:
    if score >= 85:
        return "A"
    if score >= 70:
        return "B"
    if score >= 50:
        return "C"
    return "D"


class ShadeMatcher:
    def __init__(self) -> None:
        self._shades: list[dict] = json.loads(_SHADES_PATH.read_text())

    def aggregate(self, readings: list[FrameReading], total_frames: int) -> SkinToneReading:
        Ls = [r.L for r in readings]
        as_ = [r.a for r in readings]
        bs = [r.b for r in readings]

        med_L = float(np.median(Ls))
        med_a = float(np.median(as_))
        med_b = float(np.median(bs))

        # Confidence: base 70, +5 per good frame, penalised by inter-frame L variance
        l_std = float(np.std(Ls)) if len(Ls) > 1 else 0.0
        confidence = max(0.0, min(100.0, 70.0 + len(readings) * 5.0 - l_std * 3.0))

        probs = _undertone_probs(med_a, med_b)
        dominant = max(probs, key=probs.__getitem__)

        return SkinToneReading(
            L=round(med_L, 2),
            a=round(med_a, 2),
            b=round(med_b, 2),
            undertone=UndertoneResult(
                dominant=dominant,
                probabilities=probs,
                confidence=probs[dominant],
            ),
            mst_estimate=_lab_to_mst(med_L),
            confidence=round(confidence, 1),
            frames_used=len(readings),
            frames_discarded=total_frames - len(readings),
        )

    def top_matches(self, skin: SkinToneReading, n: int = 5) -> list[ShadeMatch]:
        user_lab = (skin.L, skin.a, skin.b)
        user_undertone = skin.undertone.dominant

        results: list[ShadeMatch] = []
        for shade in self._shades:
            sl = shade["swatch_lab"]
            shade_lab = (sl["L"], sl["a"], sl["b"])
            de = round(_ciede2000(user_lab, shade_lab), 2)
            sc = _score(de, user_undertone, shade["undertone"])
            results.append(
                ShadeMatch(
                    brand=shade["brand"],
                    product=shade["product"],
                    shade_name=shade["shade_name"],
                    shade_number=shade["shade_number"],
                    swatch_lab=SwatchLab(**sl),
                    undertone=shade["undertone"],
                    finish=shade["finish"],
                    coverage=shade["coverage"],
                    delta_e=de,
                    match_score=sc,
                    rating=_rating(sc),
                    available_nykaa=shade["available_nykaa"],
                    available_amazon_in=shade["available_amazon_in"],
                    nykaa_url=shade.get("nykaa_url"),
                    price_inr=shade.get("price_inr"),
                )
            )

        results.sort(key=lambda m: m.match_score, reverse=True)
        return results[:n]
