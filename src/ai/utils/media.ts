/**
 * Utilities for preparing large audio/video-container files (including .mp4)
 * for Gemini multimodal prompts. Large inputs are uploaded via Gemini Files API.
 */
import { UserFacingError } from '../../lib/api/ai-error.ts';
import { fetchPublicUrl } from '../../lib/security/public-url.ts';

// Gemini caps the whole request at 20 MB and inline audio travels as base64,
// which is a third larger than the file: 14 MB becomes about 18.7 MB.
export const INLINE_MEDIA_SIZE_LIMIT_BYTES = 14 * 1024 * 1024;
const REMOTE_MEDIA_SIZE_LIMIT_BYTES = 40 * 1024 * 1024;
const REMOTE_MEDIA_TIMEOUT_MS = 60_000;
const GEMINI_UPLOAD_ENDPOINT = "https://generativelanguage.googleapis.com/upload/v1beta/files";
const GEMINI_FILES_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_FILE_STATUS_TIMEOUT_MS = 120_000;
const GEMINI_FILE_STATUS_INITIAL_DELAY_MS = 1000;
const GEMINI_FILE_STATUS_MAX_DELAY_MS = 3_000;

const SUPPORTED_MIME_SET = new Set<string>([
  'audio/mpeg',
  'audio/mp3',
  'audio/x-mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mp4a-latm',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/webm',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'audio/x-ogg',
  'audio/opus',
  'audio/aac',
  'audio/x-aac',
  'audio/3gpp',
  'audio/3gpp2',
  'audio/amr',
  'audio/x-ms-wma',
  'application/ogg',
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/3gpp',
  'video/3gpp2',
  'video/quicktime',
]);

const EXTENSION_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  webm: 'audio/webm',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  amr: 'audio/amr',
  opus: 'audio/opus',
  '3gp': 'audio/3gpp',
  mov: 'video/quicktime',
};

const MIME_ALIASES: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mp4a-latm': 'audio/mp4',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
  'audio/x-flac': 'audio/flac',
  'audio/x-ogg': 'audio/ogg',
  'application/ogg': 'audio/ogg',
  'audio/x-aac': 'audio/aac',
};

export function normalizeAudioMimeType(rawMime: string, fileName?: string): string {
  const baseMime = (rawMime || '').split(';')[0].trim().toLowerCase();

  if (baseMime === 'application/octet-stream' || !baseMime) {
    const ext = fileName?.split('.').pop()?.toLowerCase() || '';
    if (ext && EXTENSION_TO_MIME[ext]) {
      return EXTENSION_TO_MIME[ext];
    }
  }

  return MIME_ALIASES[baseMime] || baseMime;
}

export function isSupportedAudioFile(mimeType?: string, fileName?: string): boolean {
  const normalized = normalizeAudioMimeType(mimeType || '', fileName);
  if (SUPPORTED_MIME_SET.has(normalized) || normalized.startsWith('audio/')) {
    return true;
  }
  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  return Boolean(ext && EXTENSION_TO_MIME[ext]);
}

interface ParsedDataUri {
  mimeType: string;
  base64Data: string;
  sizeInBytes: number;
}

export interface GeminiMediaReference {
  url: string;
  contentType?: string;
}

type JsonRecord = Record<string, unknown>;

const toRecord = (value: unknown): JsonRecord | undefined =>
  typeof value === 'object' && value !== null ? (value as JsonRecord) : undefined;

const getStringValue = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const pickFilePayload = (parsed?: JsonRecord): JsonRecord | undefined => {
  if (!parsed) {
    return undefined;
  }
  const directFile = toRecord(parsed.file);
  if (directFile) {
    return directFile;
  }
  const filesValue = parsed.files;
  if (Array.isArray(filesValue)) {
    for (const entry of filesValue) {
      const record = toRecord(entry);
      if (record) {
        return record;
      }
    }
  }
  return parsed;
};

/**
 * Parse a Base64 data URI and return metadata + plain Base64 payload.
 */
export function parseDataUri(dataUri: string, displayName?: string): ParsedDataUri {
  const match = dataUri.match(/^data:(?<mime>[^;,]+)(?:;[^,]+)*;base64,(?<data>.+)$/);
  if (!match?.groups?.mime || !match?.groups?.data) {
    throw new Error("Invalid audio data URI provided.");
  }

  const base64Data = match.groups.data;
  const rawMime = match.groups.mime;
  const mimeType = normalizeAudioMimeType(rawMime, displayName);

  if (!SUPPORTED_MIME_SET.has(mimeType) && !mimeType.startsWith('audio/')) {
    throw new Error(
      `Unsupported audio format: ${rawMime}. Supported formats include MP3, MP4, M4A, WAV, WEBM, FLAC, OGG, AAC, AMR, OPUS, 3GPP, MOV.`
    );
  }

  const padding = base64Data.endsWith("==") ? 2 : base64Data.endsWith("=") ? 1 : 0;
  const sizeInBytes = Math.floor(base64Data.length * 0.75) - padding;

  return { mimeType, base64Data, sizeInBytes };
}

// Resumable upload as documented at
// https://ai.google.dev/gemini-api/docs/files: "start" answers with the upload
// address in x-goog-upload-url, then the bytes go up with "upload, finalize".
async function uploadToGeminiFiles(
  buffer: Buffer,
  mimeType: string,
  displayName?: string
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Cannot upload large audio: GOOGLE_API_KEY is not configured.");
  }

  const fileSize = buffer.byteLength;

  const initResponse = await fetch(GEMINI_UPLOAD_ENDPOINT, {
    method: "POST",
    headers: {
      "x-goog-api-key": apiKey,
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(fileSize),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: displayName ?? `call-audio-${Date.now()}` } }),
    cache: "no-store",
  });

  const initResponseText = await initResponse.text();
  if (!initResponse.ok) {
    throw new Error(`Gemini resumable upload initiation failed (${initResponse.status}): ${initResponseText}`);
  }

  const uploadUrl = initResponse.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    throw new Error("Gemini resumable upload initiation did not return an upload URL.");
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "X-Goog-Upload-Offset": "0",
      "X-Goog-Upload-Command": "upload, finalize",
    },
    body: new Uint8Array(buffer),
    cache: "no-store",
  });

  const uploadResponseText = await uploadResponse.text();
  if (!uploadResponse.ok) {
    throw new Error(`Gemini file upload failed (${uploadResponse.status}): ${uploadResponseText}`);
  }

  let parsed: JsonRecord = {};
  try {
    const raw: unknown = JSON.parse(uploadResponseText);
    parsed = toRecord(raw) ?? {};
  } catch {
    throw new Error(`Gemini file upload returned non-JSON payload: ${uploadResponseText}`);
  }

  const filePayload = pickFilePayload(parsed);

  const fileName =
    getStringValue(parsed.name) ||
    getStringValue(parsed.resourceName) ||
    getStringValue(filePayload?.name) ||
    getStringValue(filePayload?.resourceName);

  let fileUri =
    getStringValue(parsed.fileUri) ||
    getStringValue(parsed.uri) ||
    getStringValue(filePayload?.fileUri) ||
    getStringValue(filePayload?.uri);

  if (!fileUri && fileName) {
    const sanitized = fileName.startsWith('/') ? fileName.slice(1) : fileName;
    fileUri = `${GEMINI_FILES_BASE_URL}/${sanitized}`;
  }

  if (!fileUri) {
    const keys = Object.keys(parsed);
    throw new Error(
      `Gemini file upload succeeded but no file URI was returned. Response keys: [${keys.join(', ')}]`
    );
  }

  await waitForGeminiFileActivation({
    fileUri,
    apiKey,
    fallbackFileName: fileName,
  });

  return fileUri;
}

/** Identify audio by its first bytes, for hosts that answer "application/octet-stream". */
export function sniffAudioMimeType(bytes: Uint8Array): string | undefined {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'audio/wav';
  if (ascii(0, 3) === 'ID3') return 'audio/mpeg';
  if (ascii(0, 4) === 'fLaC') return 'audio/flac';
  if (ascii(0, 4) === 'OggS') return 'audio/ogg';
  if (ascii(0, 5) === '#!AMR') return 'audio/amr';
  if (ascii(4, 8) === 'ftyp') return ascii(8, 11) === 'M4A' ? 'audio/mp4' : 'video/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'audio/webm';
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return 'audio/aac';
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg';
  return undefined;
}

/**
 * Fetch a recording ourselves. Gemini does not list audio among the types it
 * fetches from external links, and it needs the real media type either way.
 */
async function downloadRecording(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const response = await fetchPublicUrl(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(REMOTE_MEDIA_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new UserFacingError(`The recording link could not be opened (HTTP ${response.status}).`);
  }
  const tooLarge = () =>
    new UserFacingError(`The recording is larger than ${REMOTE_MEDIA_SIZE_LIMIT_BYTES / 1024 / 1024} MB.`);
  if (Number(response.headers.get("content-length") || 0) > REMOTE_MEDIA_SIZE_LIMIT_BYTES) {
    await response.body?.cancel();
    throw tooLarge();
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > REMOTE_MEDIA_SIZE_LIMIT_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const buffer = Buffer.concat(chunks);
  if (!size) throw new UserFacingError("The recording link returned an empty file.");

  const declared = normalizeAudioMimeType(
    response.headers.get("content-type") || "",
    new URL(url).pathname
  );
  const mimeType = SUPPORTED_MIME_SET.has(declared) ? declared : sniffAudioMimeType(buffer);
  if (!mimeType) {
    throw new UserFacingError("The recording link did not return an audio file. Check that it is a direct, public download link.");
  }
  return { buffer, mimeType };
}

export async function resolveGeminiAudioReference(
  audioUrlOrDataUri: string,
  options?: { inlineSizeLimitBytes?: number; displayName?: string }
): Promise<GeminiMediaReference> {
  if (!audioUrlOrDataUri) {
    throw new Error("Audio input is required for transcription or scoring.");
  }

  const targetLimit = options?.inlineSizeLimitBytes ?? INLINE_MEDIA_SIZE_LIMIT_BYTES;

  if (/^https?:\/\//i.test(audioUrlOrDataUri)) {
    const { buffer, mimeType } = await downloadRecording(audioUrlOrDataUri);
    if (buffer.byteLength <= targetLimit) {
      return { url: `data:${mimeType};base64,${buffer.toString("base64")}`, contentType: mimeType };
    }
    return { url: await uploadToGeminiFiles(buffer, mimeType, options?.displayName), contentType: mimeType };
  }

  if (!audioUrlOrDataUri.startsWith("data:")) {
    throw new Error("Unsupported audio input format. Provide a data URI or Gemini file URL.");
  }

  const { base64Data, mimeType, sizeInBytes } = parseDataUri(audioUrlOrDataUri, options?.displayName);

  if (sizeInBytes <= targetLimit) {
    return {
      url: `data:${mimeType};base64,${base64Data}`,
      contentType: mimeType,
    };
  }

  const fileUri = await uploadToGeminiFiles(Buffer.from(base64Data, "base64"), mimeType, options?.displayName);
  return { url: fileUri, contentType: mimeType };
}

async function waitForGeminiFileActivation(params: {
  fileUri: string;
  apiKey: string;
  fallbackFileName?: string;
}): Promise<void> {
  const { fileUri, apiKey, fallbackFileName } = params;
  const deadline = Date.now() + GEMINI_FILE_STATUS_TIMEOUT_MS;
  let delayMs = GEMINI_FILE_STATUS_INITIAL_DELAY_MS;
  let lastState: string | undefined;
  let lastPayload: JsonRecord | undefined;

  const buildStatusUrl = () => {
    try {
      const url = new URL(fileUri.startsWith("http") ? fileUri : `${GEMINI_FILES_BASE_URL}/${fileUri.replace(/^\/?/, "")}`);
      url.searchParams.set("key", apiKey);
      return url.toString();
    } catch {
      const sanitized = fileUri.startsWith("/") ? fileUri.slice(1) : fileUri;
      const candidate = sanitized.startsWith("files/") ? sanitized : `files/${sanitized}`;
      const url = new URL(`${GEMINI_FILES_BASE_URL}/${candidate}`);
      url.searchParams.set("key", apiKey);
      return url.toString();
    }
  };

  const statusUrl = buildStatusUrl();

  while (Date.now() < deadline) {
    const response = await fetch(statusUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    const responseText = await response.text();
    if (!response.ok) {
      throw new Error(`Gemini file status poll failed (${response.status}): ${responseText}`);
    }

    let parsed: JsonRecord | undefined;
    try {
      parsed = responseText ? toRecord(JSON.parse(responseText)) : undefined;
    } catch {
      throw new Error(`Gemini file status poll returned non-JSON payload: ${responseText}`);
    }

    const filePayload = pickFilePayload(parsed);

    const state = getStringValue(parsed?.state) || getStringValue(filePayload?.state);
    lastState = state;
    lastPayload = filePayload ?? parsed;

    if (state === "ACTIVE") {
      return;
    }

    if (state === "FAILED") {
      const name =
        getStringValue(parsed?.name) ||
        getStringValue(filePayload?.name) ||
        fallbackFileName ||
        "unknown";
      throw new Error(`Gemini file processing failed for ${name}. Details: ${JSON.stringify(lastPayload ?? {})}`);
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
    delayMs = Math.min(delayMs * 1.5, GEMINI_FILE_STATUS_MAX_DELAY_MS);
  }

  const descriptiveState = lastState ?? "UNKNOWN";
  throw new Error(
    `Gemini file did not become ACTIVE within ${GEMINI_FILE_STATUS_TIMEOUT_MS}ms. Last observed state: ${descriptiveState}. Payload: ${JSON.stringify(
      lastPayload ?? {}
    )}`
  );
}
