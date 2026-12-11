import { normPhone } from './auth/phone.ts';
/** India-first mobile input, while preserving explicitly international numbers. */
export function normalizeCrmPhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let raw = value.trim().replace(/[()\s.\-]/g, '');
  if (!/^\+?\d+$/.test(raw)) return null;
  if (/^91[6-9]\d{9}$/.test(raw)) raw = '+' + raw;
  if (raw.startsWith('00')) raw = '+' + raw.slice(2);
  if (raw.startsWith('+91') || !raw.startsWith('+')) return normPhone(raw)?.e164 ?? null;
  return /^\+[1-9]\d{7,14}$/.test(raw) ? raw : null;
}
