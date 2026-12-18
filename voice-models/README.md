# Native Indian voice model — Maya 2 Native

This folder contains an optional self-hosted TTS service for AI TeleSuite. It is not enabled in production until the model server is running and the application environment variables are configured.

## Why this model

- **Maya 2 Native**: Apache-2.0 weights and inference engine; 12 languages (Assamese, Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu); 20 built-in voices; streaming support in the reference engine.
- **Runtime requirement**: the documented reference runtime targets Linux, Python 3.10–3.12 and NVIDIA CUDA 12.8. Start with one seat. The model card reports approximately 9.2 GB peak loading memory for one seat; use a 12 GB or larger NVIDIA GPU to leave headroom.
- **Not a free cloud service**: model weights and code are available without a hosted API key, but local GPU hardware, electricity, storage and operations still cost money. The documented reference engine does not establish Apple MPS or CPU support; this Docker setup is for a Linux/NVIDIA machine.
- **Voice cloning**: only use a voice belonging to a speaker who has explicitly consented to cloning and commercial telecalling. Preserve the consent record and the exact source recording/transcript. The model's reference cloning is approximate and must pass language-specific quality checks.

## Run locally

1. Use a Linux host with NVIDIA drivers compatible with CUDA 12.8, Docker Engine and the NVIDIA Container Toolkit.
2. Copy `.env.example` to `.env` and set a long random `MAYA_TTS_API_KEY`.
3. Start the service:

   ```bash
   docker compose up --build -d
   docker compose logs -f maya2-native
   ```

4. Check health locally:

   ```bash
   curl http://127.0.0.1:8080/health
   ```

5. Test synthesis locally:

   ```bash
   curl --fail-with-body -sS http://127.0.0.1:8080/v1/audio/speech \
     -H "Authorization: Bearer $MAYA_TTS_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{"input":"नमस्ते, मैं आपकी सहायता के लिए कॉल कर रहा हूँ।","language":"hi","voice":"Ahana","response_format":"wav"}' \
     --output sample-hi.wav
   ```

The service binds only to loopback on the host by default. Do not expose port 8080 publicly. If TeleSuite is hosted remotely, connect it through a private authenticated tunnel or a reverse proxy with TLS and access controls. The API key is an additional control, not a substitute for network isolation.

## Connect AI TeleSuite

Set these server-side environment variables only after the local service is healthy and reachable from the TeleSuite server:

- `MAYA_TTS_ENABLED=true`
- `MAYA_TTS_API_URL=https://your-private-tls-endpoint/v1/audio/speech`
- `MAYA_TTS_API_KEY=<same secret as the local service>`
- Optional: `MAYA_TTS_DEFAULT_VOICE=Ahana`

The UI will then expose Maya 2 Native language profiles. The app will not silently switch a selected Maya voice to Google or browser speech if this provider fails.

## Quality gates before production calling

- Evaluate every supported language separately, including Indian English and code-switching.
- Build a fixed script set covering names, addresses, rupee amounts, dates, times, product names, plan terms, acronyms, and common objections.
- Review pronunciation with native speakers; measure intelligibility, MOS, first-audio latency, real-time factor, interruption recovery and 8 kHz telephony-codec quality.
- Test in noisy call conditions and across carrier codecs. A model sample that sounds good on a laptop is not sufficient for production calls.
- Keep an explicit synthetic-voice disclosure and consent policy. Never clone a real person's voice without permission.

## Model and data options

- Maya 2 Native is the first self-hosted provider for this adapter.
- AI4Bharat IndicF5 is a smaller MIT-licensed alternative for 11 Indian languages, but requires a reference audio clip and its transcript for synthesis. It is a separate engine and is not wired into this service.
- IndicVoices-R is a 1,704-hour, 10,496-speaker corpus across 22 languages under CC-BY-4.0. Review attribution, speaker privacy, dataset access conditions and downstream model licenses before using it to train or fine-tune a commercial voice.
- Indic-Speak is deliberately not selected for TeleSuite outbound dialers: its published license summary prohibits robocalls and auto-dialers and has additional hosted-service conditions.

This service currently uses the model's built-in voices. It does not claim that TeleSuite has trained a new foundation model or cloned a speaker. A later fine-tuning project needs a documented consented dataset, a separate training/evaluation pipeline and a model card for the resulting voice.
