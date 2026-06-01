from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field


# ── Inbound ──────────────────────────────────────────────────────────────────

class InboundFrame(BaseModel):
    data: str = Field(..., description="data:image/jpeg;base64,… or raw base64")
    scenario: Literal["outdoor", "window", "indoor"] = "outdoor"


class AnalyzeRequest(BaseModel):
    frames: list[InboundFrame] = Field(..., min_length=1)
    session_id: Optional[str] = None


# ── Per-frame result (mirrors TS FrameReading) ────────────────────────────────

class FrameReading(BaseModel):
    L: float
    a: float
    b: float
    undertone: Literal["warm", "cool", "olive", "neutral"]
    pixel_count: int
    rejection_rate: Optional[float] = None


# ── Aggregated skin tone (mirrors TS SkinToneReading) ─────────────────────────

class UndertoneResult(BaseModel):
    dominant: Literal["warm", "cool", "olive", "neutral"]
    probabilities: dict[str, float]
    confidence: float


class SkinToneReading(BaseModel):
    L: float
    a: float
    b: float
    undertone: UndertoneResult
    mst_estimate: int = Field(..., ge=1, le=10)
    confidence: float = Field(..., ge=0, le=100)
    frames_used: int
    frames_discarded: int


# ── Shade match (mirrors TS ShadeMatch) ───────────────────────────────────────

class SwatchLab(BaseModel):
    L: float
    a: float
    b: float


class ShadeMatch(BaseModel):
    brand: str
    product: str
    shade_name: str
    shade_number: str
    swatch_lab: SwatchLab
    undertone: str
    finish: str
    coverage: str
    delta_e: float
    match_score: int
    rating: Literal["A", "B", "C", "D"]
    available_nykaa: bool
    available_amazon_in: bool
    nykaa_url: Optional[str] = None
    price_inr: Optional[int] = None


# ── Full response (mirrors TS AnalysisResult) ─────────────────────────────────

class AnalysisResult(BaseModel):
    skin_tone: SkinToneReading
    matches: list[ShadeMatch]
    analysed_at: str
    session_id: str
