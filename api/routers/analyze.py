from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from models.schemas import AnalysisResult, AnalyzeRequest
from services.shade_matcher import ShadeMatcher
from services.skin_analyzer import SkinAnalyzer

router = APIRouter(prefix="/analyze", tags=["analyze"])


def _get_analyzer(request: Request) -> SkinAnalyzer:
    return request.app.state.analyzer


def _get_matcher(request: Request) -> ShadeMatcher:
    return request.app.state.matcher


@router.post("", response_model=AnalysisResult)
async def analyze(
    body: AnalyzeRequest,
    analyzer: Annotated[SkinAnalyzer, Depends(_get_analyzer)],
    matcher: Annotated[ShadeMatcher, Depends(_get_matcher)],
) -> AnalysisResult:
    readings = []
    for frame in body.frames:
        reading = analyzer.analyze_frame(frame.data, frame.scenario)
        if reading is not None:
            readings.append(reading)

    if not readings:
        raise HTTPException(
            status_code=422,
            detail=(
                "No face detected in any of the provided frames. "
                "Ensure good lighting and that your face fills the centre of the frame."
            ),
        )

    skin_tone = matcher.aggregate(readings, total_frames=len(body.frames))
    matches = matcher.top_matches(skin_tone)
    session_id = body.session_id or str(uuid.uuid4())

    return AnalysisResult(
        skin_tone=skin_tone,
        matches=matches,
        analysed_at=datetime.now(timezone.utc).isoformat(),
        session_id=session_id,
    )
