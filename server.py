"""FastAPI inference server for the ASL YOLOv11 model."""

from __future__ import annotations

import base64
import binascii
from contextlib import asynccontextmanager
import io
import os
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from pydantic import BaseModel
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = Path(os.getenv("MODEL_PATH", str(BASE_DIR / "weights.pt")))
API_KEY = os.getenv("API_KEY", "").strip()


def _parse_origins(raw: str) -> list[str]:
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or ["*"]


def _normalize_threshold(value: float, name: str) -> float:
    """Accept either 0..1 floats or Roboflow-style 0..100 percentages."""
    normalized = value / 100.0 if value > 1.0 else value
    if not 0.0 <= normalized <= 1.0:
        raise HTTPException(status_code=422, detail=f"{name} must be between 0 and 1 (or 0 and 100).")
    return normalized


def _verify_api_key(
    x_api_key: Optional[str] = Header(default=None),
    api_key: Optional[str] = Query(default=None),
) -> None:
    if not API_KEY:
        return
    if x_api_key == API_KEY or api_key == API_KEY:
        return
    raise HTTPException(status_code=401, detail="Invalid or missing API key.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model weights not found at {MODEL_PATH}")
    app.state.model = YOLO(str(MODEL_PATH))
    yield


app = FastAPI(title="ASL Detection API", version="1.0.0", lifespan=lifespan)

allowed_origins = _parse_origins(os.getenv("ALLOWED_ORIGINS", "*"))
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials="*" not in allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


class Base64PredictRequest(BaseModel):
    image: str
    confidence: float = 0.4
    overlap: float = 0.45


def _run_inference(image_bytes: bytes, confidence: float, overlap: float) -> dict:
    conf = _normalize_threshold(confidence, "confidence")
    iou = _normalize_threshold(overlap, "overlap")

    try:
        image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Invalid image payload.") from exc

    model: YOLO = app.state.model
    results = model.predict(source=image, conf=conf, iou=iou, verbose=False)
    result = results[0]

    predictions = []
    if result.boxes is not None:
        for box in result.boxes:
            cx, cy, bw, bh = box.xywh[0].tolist()
            cls_id = int(box.cls[0].item())
            score = float(box.conf[0].item())
            predictions.append(
                {
                    "x": round(cx, 2),
                    "y": round(cy, 2),
                    "width": round(bw, 2),
                    "height": round(bh, 2),
                    "confidence": round(score, 4),
                    "class": model.names[cls_id],
                    "class_id": cls_id,
                }
            )

    return {
        "image": {"width": image.width, "height": image.height},
        "predictions": predictions,
    }


@app.get("/health")
def health() -> dict:
    model: YOLO = app.state.model
    return {
        "status": "ok",
        "model": MODEL_PATH.name,
        "task": model.task,
        "classes": model.names,
    }


@app.post("/predict", dependencies=[Depends(_verify_api_key)])
async def predict_file(
    file: UploadFile = File(...),
    confidence: float = Query(default=0.4),
    overlap: float = Query(default=0.45),
) -> dict:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    return _run_inference(image_bytes, confidence, overlap)


@app.post("/predict/base64", dependencies=[Depends(_verify_api_key)])
def predict_base64(payload: Base64PredictRequest) -> dict:
    raw = payload.image.strip()
    if "," in raw and raw.lower().startswith("data:"):
        raw = raw.split(",", 1)[1]
    try:
        image_bytes = base64.b64decode(raw, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Invalid base64 image string.") from exc
    return _run_inference(image_bytes, payload.confidence, payload.overlap)
