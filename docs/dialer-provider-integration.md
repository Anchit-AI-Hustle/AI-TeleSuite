# Dialer Portal and provider integration

## Reference architecture

The portal is modelled around capabilities found in mature contact-centre platforms:

- **Campaign control plane:** audience/lead eligibility, consent and suppression, campaign schedules, attempt caps, time windows, capacity allocation, pause/resume and retry policy.
- **Dialing control plane:** manual/preview, progressive, power and predictive modes. Automated pacing must be supplied by a provider/campaign engine; the UI must never simulate a successful dial.
- **Call state plane:** stable TeleSuite call-attempt ID plus provider call ID, idempotent status callbacks, agent/customer legs, recording metadata and terminal disposition.
- **Conversation intelligence:** transcript, rubric score, category, disposition, conversion readiness, QA flags and follow-up tasks linked to the same call record.
- **Media plane:** real-time bidirectional audio, interruption/barge-in, codec conversion and stream health. This is separate from the HTTP call-control API.

Amazon Connect's outbound campaign documentation describes agent-assisted and automated voice channels, dialing-capacity allocation and predictive pacing. Exotel's Connect Two Numbers API rings an agent and customer in sequence and reports status via callbacks. Its separate Connect Voice AI/AgentStream API streams 20 ms media frames over a bidirectional WebSocket. These are separate control and media planes, not one generic HTTP endpoint.

## Current TeleSuite implementation

### Call record lifecycle

1. A consented CRM lead is checked before a call can be initiated.
2. TeleSuite creates a local UUID and a pending `ats_call_logs` row **before** calling the provider.
3. The provider call ID is stored separately in `provider_call_id`; the local ID remains stable for wrap-up and webhook correlation.
4. Webhook events update the existing row. Exotel uses a per-call HMAC token derived from the dialer's stored webhook secret and the local call UUID, carried with `CustomField`.
5. The webhook acknowledges quickly and defers transcription/scoring to a background task. Duplicate provider retries are idempotent.
6. Recording ingestion from webhooks, manual wrap-up and recording sources all link back to `ats_call_logs`.
7. The call log shows telephony status and AI scoring status separately. Recent pending calls refresh automatically; failed jobs can be retried.

A missed/failed call is marked not scoreable. A completed call without a recording remains awaiting recording. TeleSuite does not invent a transcript or score when no recording is available.

### Exotel adapter

Set these server-side secrets in the deployment environment:

- `EXOTEL_ACCOUNT_SID`
- `EXOTEL_API_KEY`
- `EXOTEL_API_TOKEN`
- `EXOTEL_CALLER_ID` (or configure caller ID on the dialer record)
- `EXOTEL_AGENT_PHONE` (optional fallback; preferably maintain each agent's phone in Agent Roster)
- `EXOTEL_API_HOST` (defaults to `api.in.exotel.com`; only India and Singapore hosts are accepted)

The adapter uses Exotel's **Connect Two Numbers** API: it rings the selected agent first (`From`), then the customer (`To`), presents the ExoPhone caller ID, records dual-channel audio and sends answered/terminal callbacks. It passes the local attempt ID in `CustomField` and signs the callback with a per-call HMAC token. The webhook maps `CallSid`, `Status`, `To`, `From`, `RecordingUrl`, `ConversationDuration` and `Direction` back to the TeleSuite call record. The End Call control queries Exotel's active legs and issues the documented hangup action; the record stays in an `ending` state until the terminal callback confirms completion.

The current Exotel adapter intentionally supports manual/preview two-leg calls. It rejects progressive/power/predictive mode selection because a single-call Connect request is not a campaign pacing engine. Configure a campaign-capable adapter before enabling those modes.

### Generic provider adapter

A custom HTTPS adapter can be configured with `api_endpoint`. Its hostname must be listed in `DIALER_ALLOWED_HOSTS`. It receives `clientCallId`, `to`, `callerId`, `agentName`, `product`, `leadId` and `dialingMode`. It should return a provider call ID and send status/recording callbacks to `/api/dialer/webhook?dialerId=...` using the configured webhook secret.

## Important integration boundary

The Apple Silicon Maya 2 Native runner is a local browser-side TTS service. It is useful for voice-agent preview and local synthesis; Exotel cannot connect to a Mac's loopback address. To speak to real PSTN callers with Maya 2, deploy a secured public `wss://` media gateway and implement the provider's bidirectional audio protocol, STT, turn-taking, interruption handling, TTS chunking and telephony codec conversion. The current HTTP WAV/PCM endpoints are not a substitute for that WebSocket media gateway.

## Production acceptance gates

- Provider credentials stay server-side; never expose API keys in the browser.
- Verify webhook authentication, idempotency, replay handling and duplicate events.
- Test all call terminal states, delayed recordings, missing recordings and provider timeouts.
- Verify consent, DNC, local time windows, attempt caps and frequency limits before campaign automation.
- Validate recording retention, access control and channel separation.
- Test real call audio at the provider's negotiated sample rate and codec before enabling voice-agent campaigns.
- Do not enable automated pacing until the provider's capacity, abandonment and retry controls are implemented and measured.
