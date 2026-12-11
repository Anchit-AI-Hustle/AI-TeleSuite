/**
 * Centralized list of managed AI model identifiers used across TeleSuite flows.
 * Defaults to Google Gemini 3.5 Flash (fast, multimodal + structured JSON)
 * with Gemini 3.5 Flash-Lite as a distinct fallback, overridable via env vars.
 */

const PRIMARY_MULTIMODAL_MODEL =
  process.env.GOOGLE_AI_MULTIMODAL_MODEL || 'gemini-3.5-flash';
const SECONDARY_MULTIMODAL_MODEL =
  process.env.GOOGLE_AI_MULTIMODAL_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
const COST_EFFICIENT_MODEL =
  process.env.GOOGLE_AI_TEXT_MODEL || 'gemini-3.5-flash';
const BASIC_TEXT_MODEL =
  process.env.GOOGLE_AI_TEXT_FALLBACK_MODEL || 'gemini-3.5-flash-lite';

export const AI_MODELS = {
  /**
   * Fast, high-accuracy model for general text generation tasks.
   */
  COST_EFFICIENT: COST_EFFICIENT_MODEL,

  /**
   * Primary multimodal model (audio + text) for transcription and scoring.
   */
  MULTIMODAL_PRIMARY: PRIMARY_MULTIMODAL_MODEL,

  /**
   * Secondary multimodal model used as a distinct fallback.
   */
  MULTIMODAL_SECONDARY: SECONDARY_MULTIMODAL_MODEL,

  /**
   * Text-only model for pure language tasks when audio is already processed.
   */
  TEXT_ONLY: COST_EFFICIENT_MODEL,

  /**
   * Lightweight fallback model for quick text responses.
   */
  BASIC_TEXT: BASIC_TEXT_MODEL,
} as const;

export type AiModelKey = keyof typeof AI_MODELS;
