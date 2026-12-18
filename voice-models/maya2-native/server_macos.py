import io
import os
import threading
from typing import Literal

import numpy as np
import soundfile as sf
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool
from mlx_audio.tts.utils import load

MODEL_ID = os.getenv("MAYA_TTS_MODEL_ID", "maya-research/maya2-native")
APP_ORIGIN = os.getenv("TELESUITE_ORIGIN", "https://ai-tele-suite.anchit-tandon.com")
DEFAULT_VOICE = os.getenv("MAYA_TTS_DEFAULT_VOICE", "Ahana")
LANGUAGES = {"as", "bn", "en", "gu", "hi", "kn", "ml", "mr", "or", "pa", "ta", "te"}
VOICES = [
    "Ahana", "Vaidehi", "Malini", "Charvi", "Jahnavi", "Anirban", "Nakul",
    "Vasant", "Siddhant", "Satvik", "Abhay", "Nivedita", "Ishwari", "Ritvik",
    "Vrinda", "Sreekar", "Kayal", "Shaunak", "Akshat", "Tanushree",
]

class SpeechRequest(BaseModel):
    input: str = Field(min_length=1, max_length=5000)
    language: str = "hi"
    voice: str = DEFAULT_VOICE
    response_format: Literal["wav", "pcm"] = "wav"
    stream: bool = False
    streaming_interval: float = Field(default=0.32, ge=0.16, le=1.0)

model_lock = threading.Lock()
model = load(MODEL_ID)

api = FastAPI(title="TeleSuite Maya 2 Native — Apple Silicon", version="1.0.0")
api.add_middleware(
    CORSMiddleware,
    allow_origins=[APP_ORIGIN],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)

class PrivateNetworkAccessMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        is_private_network_preflight = (
            scope.get("type") == "http"
            and any(
                key.lower() == b"access-control-request-private-network" and value.lower() == b"true"
                for key, value in scope.get("headers", [])
            )
        )

        async def send_with_private_network_header(message):
            if is_private_network_preflight and message.get("type") == "http.response.start":
                headers = list(message.get("headers", []))
                headers.append((b"access-control-allow-private-network", b"true"))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_private_network_header)

@api.get("/health")
async def health():
    return {
        "ok": True,
        "model": MODEL_ID,
        "runtime": "mlx-apple-silicon",
        "languages": sorted(LANGUAGES),
        "voices": len(VOICES),
    }

@api.get("/v1/voices")
async def voices():
    return {"model": MODEL_ID, "defaultVoice": DEFAULT_VOICE, "voices": VOICES, "languages": sorted(LANGUAGES)}

def _synthesise(request: SpeechRequest):
    language = request.language.lower().split("-")[0]
    if language not in LANGUAGES:
        raise ValueError("Unsupported language: " + language)
    if request.voice not in VOICES:
        raise ValueError("Unknown built-in voice: " + request.voice)
    with model_lock:
        result = next(model.generate(
            request.input,
            voice=request.voice,
            lang_code=language,
            stream=False,
        ))
    return np.asarray(result.audio, dtype=np.float32).reshape(-1), int(result.sample_rate)

@api.post("/v1/audio/speech")
async def speech(request: SpeechRequest):
    try:
        audio, sample_rate = await run_in_threadpool(_synthesise, request)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(status_code=502, detail="Maya 2 Native synthesis failed. Check unified memory and model logs.") from error
    if audio.size == 0 or not np.isfinite(audio).all():
        raise HTTPException(status_code=502, detail="Model returned empty or invalid audio.")
    output = io.BytesIO()
    sf.write(output, audio, sample_rate, format="WAV", subtype="PCM_16")
    return Response(
        content=output.getvalue(),
        media_type="audio/wav",
        headers={"Cache-Control": "no-store", "X-TTS-Model": MODEL_ID, "X-TTS-Language": request.language},
    )

@api.post("/v1/audio/speech/stream")
async def speech_stream(request: SpeechRequest):
    language = request.language.lower().split("-")[0]
    if language not in LANGUAGES:
        raise HTTPException(status_code=400, detail="Unsupported language: " + language)
    if request.voice not in VOICES:
        raise HTTPException(status_code=400, detail="Unknown built-in voice: " + request.voice)

    def pcm_chunks():
        with model_lock:
            for chunk in model.generate(
                request.input,
                voice=request.voice,
                lang_code=language,
                stream=True,
                streaming_interval=request.streaming_interval,
            ):
                pcm = np.asarray(chunk.audio, dtype=np.float32).reshape(-1)
                pcm = np.clip(pcm, -1.0, 1.0)
                yield (pcm * 32767.0).astype("<i2").tobytes()

    return StreamingResponse(
        pcm_chunks(),
        media_type="audio/pcm",
        headers={
            "Cache-Control": "no-store",
            "X-TTS-Model": MODEL_ID,
            "X-TTS-Language": language,
            "X-Audio-Sample-Rate": "24000",
            "X-Audio-Channels": "1",
            "X-Audio-Sample-Format": "s16le",
        },
    )

app = PrivateNetworkAccessMiddleware(api)
