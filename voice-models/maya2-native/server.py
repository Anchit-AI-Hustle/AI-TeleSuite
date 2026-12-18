import asyncio
import hmac
import io
import os
from contextlib import asynccontextmanager
from typing import Literal

import numpy as np
import soundfile as sf
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

MODEL_ID = os.getenv("MAYA_TTS_MODEL_ID", "maya-research/maya2-native")
API_KEY = os.getenv("MAYA_TTS_API_KEY", "")
MAX_SEATS = max(1, int(os.getenv("MAYA_TTS_MAX_SEATS", "1")))
DEFAULT_VOICE = os.getenv("MAYA_TTS_DEFAULT_VOICE", "Ahana")

LANGUAGES = {"as", "bn", "en", "gu", "hi", "kn", "ml", "mr", "or", "pa", "ta", "te"}
VOICES = {
    "Ahana", "Vaidehi", "Malini", "Charvi", "Jahnavi", "Anirban", "Nakul",
    "Vasant", "Siddhant", "Satvik", "Abhay", "Nivedita", "Ishwari", "Ritvik",
    "Vrinda", "Sreekar", "Kayal", "Shaunak", "Akshat", "Tanushree",
}

class SpeechRequest(BaseModel):
    input: str = Field(min_length=1, max_length=5000)
    language: str = "hi"
    voice: str = DEFAULT_VOICE
    response_format: Literal["wav"] = "wav"
    normalize: bool = True

@asynccontextmanager
async def lifespan(app: FastAPI):
    if not API_KEY:
        raise RuntimeError("MAYA_TTS_API_KEY must be set before the service can start.")
    from maya3 import Maya3TTS
    app.state.tts = Maya3TTS.from_pretrained(MODEL_ID, max_seats=MAX_SEATS)
    app.state.inference_lock = asyncio.Lock()
    yield
    app.state.tts.close()

app = FastAPI(title="TeleSuite Maya 2 Native TTS", version="1.0.0", lifespan=lifespan)

def require_auth(authorization: str | None):
    expected = "Bearer " + API_KEY
    if not authorization or not hmac.compare_digest(authorization, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")

@app.post("/v1/audio/speech/stream")
async def speech_stream(request: SpeechRequest, authorization: str | None = Header(default=None)):
    require_auth(authorization)
    language = request.language.lower().split("-")[0]
    voice = request.voice.strip()
    if language not in LANGUAGES:
        raise HTTPException(status_code=400, detail=f"Unsupported language: {language}")
    if voice not in VOICES:
        raise HTTPException(status_code=400, detail=f"Unknown built-in voice: {voice}")
    if not request.input.strip():
        raise HTTPException(status_code=400, detail="Speech text is empty.")
    if not hasattr(app.state.tts, "astream"):
        raise HTTPException(status_code=501, detail="This model runtime does not expose async streaming.")

    async def pcm_chunks():
        async with app.state.inference_lock:
            async for chunk in app.state.tts.astream(
                request.input,
                lang=language,
                voice=voice,
                normalize=request.normalize,
            ):
                pcm = np.asarray(chunk)
                if pcm.dtype != np.int16:
                    pcm = np.clip(pcm.astype(np.float32), -1.0, 1.0)
                    pcm = (pcm * 32767.0).astype(np.int16)
                yield pcm.astype("<i2", copy=False).tobytes()

    return StreamingResponse(
        pcm_chunks(),
        media_type="audio/pcm",
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Model": MODEL_ID,
            "X-TTS-Language": language,
            "X-TTS-Voice": voice,
            "X-Audio-Sample-Rate": "24000",
            "X-Audio-Channels": "1",
            "X-Audio-Sample-Format": "s16le",
        },
    )

@app.get("/health")
async def health():
    return {
        "ok": True,
        "model": MODEL_ID,
        "languages": sorted(LANGUAGES),
        "maxSeats": MAX_SEATS,
    }

@app.get("/v1/voices")
async def voices(authorization: str | None = Header(default=None)):
    require_auth(authorization)
    return {
        "model": MODEL_ID,
        "defaultVoice": DEFAULT_VOICE,
        "voices": sorted(VOICES),
        "languages": sorted(LANGUAGES),
    }

@app.post("/v1/audio/speech")
async def speech(request: SpeechRequest, authorization: str | None = Header(default=None)):
    require_auth(authorization)
    language = request.language.lower().split("-")[0]
    voice = request.voice.strip()
    if language not in LANGUAGES:
        raise HTTPException(status_code=400, detail=f"Unsupported language: {language}")
    if voice not in VOICES:
        raise HTTPException(status_code=400, detail=f"Unknown built-in voice: {voice}")
    if not request.input.strip():
        raise HTTPException(status_code=400, detail="Speech text is empty.")

    async with app.state.inference_lock:
        waveform = await run_in_threadpool(
            app.state.tts.generate,
            request.input,
            lang=language,
            voice=voice,
            normalize=request.normalize,
        )

    audio = np.asarray(waveform, dtype=np.float32).reshape(-1)
    if audio.size == 0 or not np.isfinite(audio).all():
        raise HTTPException(status_code=502, detail="Model returned empty or invalid audio.")

    output = io.BytesIO()
    sf.write(output, audio, 24000, format="WAV", subtype="PCM_16")
    return Response(
        content=output.getvalue(),
        media_type="audio/wav",
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Model": MODEL_ID,
            "X-TTS-Language": language,
            "X-TTS-Voice": voice,
        },
    )
