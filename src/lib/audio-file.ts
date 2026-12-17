const AUDIO_EXTENSION_BY_MIME: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/aac': 'aac',
};

export function audioExtensionFromDataUri(dataUri: string): string {
  const mime = /^data:([^;,]+)/i.exec(dataUri)?.[1]?.toLowerCase() || '';
  return AUDIO_EXTENSION_BY_MIME[mime] || 'audio';
}
