export function extractGoogleDriveFolderId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Direct Drive folder ID (typically 25-44 alphanumeric/dash/underscore chars)
  if (/^[a-zA-Z0-9_-]{15,64}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch?.[1]) return folderMatch[1];
    const idParam = url.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{15,64}$/.test(idParam)) return idParam;
  } catch {
    // Not a valid URL
  }
  return null;
}

export function buildDriveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

export interface ParsedDialerRecording {
  externalFileId: string;
  fileName: string;
  audioUrl: string;
  callerPhone: string;
  agentName: string;
}

export function parseDialerFeedPayload(raw: unknown): ParsedDialerRecording[] {
  const items: unknown[] = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && raw !== null
      ? ((raw as Record<string, unknown>).calls as unknown[]) ||
        ((raw as Record<string, unknown>).recordings as unknown[]) ||
        ((raw as Record<string, unknown>).files as unknown[]) ||
        ((raw as Record<string, unknown>).data as unknown[]) ||
        [raw]
      : [];

  if (!Array.isArray(items)) return [];

  const results: ParsedDialerRecording[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (typeof item !== 'object' || item === null) continue;
    const rec = item as Record<string, unknown>;
    const audioUrl = String(
      rec.audioUrl || rec.audio_url || rec.recordingUrl || rec.recording_url || rec.url || ''
    ).trim();
    if (!audioUrl.startsWith('http://') && !audioUrl.startsWith('https://')) continue;

    const externalFileId = String(
      rec.id || rec.callId || rec.call_id || rec.fileId || audioUrl
    ).trim();
    const fileName = String(
      rec.fileName || rec.file_name || rec.name || `dialer_call_${i + 1}.mp3`
    ).trim();
    const callerPhone = String(
      rec.callerPhone || rec.caller_phone || rec.phone || rec.customerNumber || rec.from || ''
    ).trim();
    const agentName = String(rec.agentName || rec.agent_name || rec.agent || '').trim();

    results.push({ externalFileId, fileName, audioUrl, callerPhone, agentName });
  }
  return results;
}
