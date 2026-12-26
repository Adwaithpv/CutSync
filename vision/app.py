"""Loopback-only CutSync worker. No outbound calls or client media written to disk."""
import base64
import io
import re
from contextlib import asynccontextmanager
from threading import Lock

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from PIL import Image, ImageOps

from .engine import HairStudio, PortraitError
from .hair_scan import scan_hair

# One request in flight to keep model and decoded image memory bounded.
gate = Lock()
cv2.setNumThreads(2)


@asynccontextmanager
async def lifespan(api):
    api.state.engine = HairStudio()
    try:
        yield
    finally:
        api.state.engine.close()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


class AnalysisRequest(BaseModel):
    source: str = Field(max_length=16 * 1024 * 1024 + 64)


class HairScanRequest(BaseModel):
    source: str = Field(max_length=6 * 1024 * 1024)
    side: str = Field(max_length=6 * 1024 * 1024)
    crown: str = Field(max_length=6 * 1024 * 1024)


class TransferRequest(AnalysisRequest):
    reference: str = Field(max_length=16 * 1024 * 1024 + 64)
    keepColor: bool = True
    scale: float = Field(1.0, ge=.7, le=1.3)
    dx: float = Field(0, ge=-.25, le=.25)
    dy: float = Field(0, ge=-.25, le=.25)


@app.exception_handler(RequestValidationError)
async def validation_failure(_, exc):
    # Never echo a malformed uploaded data URL.
    return JSONResponse(status_code=422, content={"detail": "Check the photo format or placement controls."})


@app.exception_handler(PortraitError)
async def portrait_failure(_, exc):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


def decode(url, who, *, scan=False):
    try:
        prefix, data = url.split(",", 1)
        if not re.fullmatch("data:image/(jpeg|jpg|png|webp);base64", prefix, re.IGNORECASE):
            raise ValueError
        raw = base64.b64decode(data, validate=True)
        if len(raw) > 12 * 1024 * 1024:
            raise ValueError
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as photo:
            w, h = photo.size
            if min(w, h) < 120 or w * h > 20_000_000 or max(w, h) > 6500:
                raise ValueError
            if scan and max(w, h) > 1280:
                raise PortraitError(f"{who} is too large. Resize to at most 1280 px on the longer side.")
            img = ImageOps.exif_transpose(photo)
            # Protect the original pixel grid. Never silently rescale the source.
            if who == "Selfie" and max(w, h) > 2304:
                raise PortraitError("Please resize your selfie to 2304 px on the long side or smaller.")
            if who == "Reference":
                img.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            return np.asarray(img.convert("RGB")).copy()
    except (ValueError, OSError, Image.DecompressionBombError, SyntaxError) as exc:
        raise PortraitError(f"{who} needs a readable JPG, PNG or WebP photo up to 12 MB.") from exc


def png(img):
    if img.ndim == 3:
        img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
    ok, data = cv2.imencode(".png", img, [cv2.IMWRITE_PNG_COMPRESSION, 2])
    if not ok:
        raise HTTPException(500, "Could not export this preview.")
    return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


@app.get("/health")
def health():
    return {"ok": True, "engine": "mediapipe-opencv", "local": True}


@app.post("/analyze")
def analyze(request: AnalysisRequest):
    with gate:
        return app.state.engine.analyze(decode(request.source, "Selfie"))


@app.post("/hair-scan")
def hair_scan(request: HairScanRequest):
    with gate:
        return scan_hair(
            app.state.engine, decode(request.source, "Front photo", scan=True),
            decode(request.side, "Side photo", scan=True), decode(request.crown, "Top photo", scan=True),
        )


@app.post("/transfer")
def transfer(request: TransferRequest):
    with gate:
        src = decode(request.source, "Selfie")
        ref = decode(request.reference, "Reference")
        result, lock, notes = app.state.engine.transfer(
            src, ref, request.keepColor, request.scale, request.dx, request.dy
        )
        encoded = png(result)
        # Verify the actual export against the original decoded RGB.
        saved = cv2.imdecode(np.frombuffer(base64.b64decode(encoded.split(",")[1]), np.uint8),
                             cv2.IMREAD_COLOR)[:, :, ::-1]
        changed = int(np.count_nonzero(np.any(saved != src, axis=-1) & lock))
        if changed:
            raise HTTPException(500, "Preview failed the face protection check.")
        return {"image": encoded, "mask": png(lock.astype(np.uint8) * 255),
                "protectedPixels": int(lock.sum()), "changedProtected": changed, "notes": notes}
