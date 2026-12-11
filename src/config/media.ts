export const MAX_AUDIO_FILE_SIZE_MB = 100;
export const MAX_AUDIO_FILE_SIZE_BYTES = MAX_AUDIO_FILE_SIZE_MB * 1024 * 1024;

export const SUPPORTED_AUDIO_EXTENSIONS = [
  '.mp3',
  '.mp4',
  '.m4a',
  '.wav',
  '.webm',
  '.flac',
  '.ogg',
  '.aac',
  '.amr',
  '.opus',
  '.3gp',
  '.mov',
] as const;

export const SUPPORTED_AUDIO_MIME_TYPES = [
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
  // Browsers commonly report .mp4, .webm, .ogg, .3gp, and .mov audio containers as video/*
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/3gpp',
  'video/3gpp2',
  'video/quicktime',
] as const;

export const AUDIO_FILE_ACCEPT = [
  'audio/*',
  'video/mp4',
  'video/webm',
  'video/ogg',
  'video/3gpp',
  'video/quicktime',
  ...SUPPORTED_AUDIO_EXTENSIONS,
].join(',');
