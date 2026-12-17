export interface AudioDataUriInfo {
  mimeType: string;
  byteSize: number;
}

export function inspectAudioDataUri(value: unknown): AudioDataUriInfo | null {
  if (typeof value !== 'string') return null;
  const match = /^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=\r\n]+)$/i.exec(value);
  if (!match) return null;
  const encoded = match[2].replace(/\s+/g, '');
  if (!encoded || encoded.length % 4 !== 0) return null;
  const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
  const byteSize = Math.max(0, Math.floor(encoded.length * 3 / 4) - padding);
  return { mimeType: match[1].toLowerCase(), byteSize };
}

export const MAX_RECORDING_BYTES = 18 * 1024 * 1024;
