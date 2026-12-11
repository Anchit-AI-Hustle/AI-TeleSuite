import { normalizeCrmPhone } from '../crm-phone.ts';

export type ExternalDbType = 'postgres_neon' | 'supabase_rest' | 'rest_json';

export interface ColumnMapping {
  name?: string;
  phone?: string;
  email?: string;
  source?: string;
  consent?: string;
  cohort?: string;
  city?: string;
  company?: string;
  plan?: string;
  language?: string;
  profession?: string;
}

export interface MappedExternalLead {
  name: string;
  phone: string;
  email: string;
  source: string;
  consent: boolean;
  cohort: string;
  city: string;
  company: string;
  plan: string;
  language: string;
  profession: string;
}

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^0\./,
  /^::1$/i,
  /^fc00:/i,
  /^fe80:/i,
];

export function validateExternalDbUrl(
  rawUrl: string,
  dbType: ExternalDbType
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Database connection URL is required.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid connection URL.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    PRIVATE_IP_PATTERNS.some((re) => re.test(hostname))
  ) {
    return { ok: false, error: 'Private or loopback hostnames are blocked for security.' };
  }

  if (dbType === 'postgres_neon') {
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return {
        ok: false,
        error: 'PostgreSQL / Neon URL must start with postgres:// or postgresql://',
      };
    }
    return { ok: true, url: parsed };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'External Supabase or REST database URLs must use https://',
    };
  }

  return { ok: true, url: parsed };
}

export function validateReadOnlySqlQuery(
  rawQuery: string
): { ok: true; query: string } | { ok: false; error: string } {
  const trimmed = rawQuery.trim().replace(/;+\s*$/, '');
  if (!trimmed) {
    return { ok: false, error: 'SQL query is empty.' };
  }
  if (trimmed.includes(';')) {
    return { ok: false, error: 'Multiple SQL statements are not allowed.' };
  }
  if (!/^(select|with)\b/i.test(trimmed)) {
    return { ok: false, error: 'Only read-only SELECT queries are permitted.' };
  }
  const forbidden =
    /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|execute|call|do)\b/i;
  if (forbidden.test(trimmed)) {
    return { ok: false, error: 'Write or DDL SQL keywords are blocked in read-only sync.' };
  }
  return { ok: true, query: trimmed };
}

export function isValidSqlIdentifier(identifier: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)?$/.test(identifier.trim());
}

export function maskConnectionUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.password) u.password = '****';
    if (u.username && u.username.length > 3) {
      u.username = `${u.username.slice(0, 2)}***`;
    }
    return u.toString();
  } catch {
    return '****';
  }
}

function pickField(
  row: Record<string, unknown>,
  explicitKey: string | undefined,
  fallbackKeys: string[]
): string {
  const normalizedMap = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    normalizedMap.set(k.toLowerCase().trim(), v);
  }

  if (explicitKey?.trim()) {
    const exact = row[explicitKey.trim()] ?? normalizedMap.get(explicitKey.trim().toLowerCase());
    if (exact !== undefined && exact !== null) return String(exact).trim();
  }

  for (const key of fallbackKeys) {
    const val = normalizedMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseConsentValue(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes' || v === 'y' || v === 'granted' || v === 'opted_in';
}

export function mapExternalRecordToLead(
  row: Record<string, unknown>,
  mapping: ColumnMapping = {},
  defaultSource = 'Database Sync'
): { lead: MappedExternalLead | null; reason?: string } {
  const name = pickField(row, mapping.name, [
    'name',
    'full_name',
    'fullname',
    'customer_name',
    'lead_name',
    'contact_name',
    'first_name',
  ]);
  const rawPhone = pickField(row, mapping.phone, [
    'phone',
    'mobile',
    'phone_number',
    'mobile_number',
    'contact_number',
    'whatsapp',
    'tel',
  ]);
  const phone = normalizeCrmPhone(rawPhone);

  if (!name || name.length < 2) {
    return { lead: null, reason: 'Missing or invalid name' };
  }
  if (!phone) {
    return { lead: null, reason: `Invalid phone number (${rawPhone || 'empty'})` };
  }

  const consentRaw = pickField(row, mapping.consent, [
    'consent',
    'opt_in',
    'opted_in',
    'marketing_consent',
    'dnc_cleared',
    'is_consented',
  ]);

  return {
    lead: {
      name: name.slice(0, 120),
      phone,
      email: pickField(row, mapping.email, ['email', 'email_address', 'mail']).slice(0, 254),
      source:
        pickField(row, mapping.source, ['source', 'lead_source', 'utm_source', 'channel']) ||
        defaultSource,
      consent: consentRaw ? parseConsentValue(consentRaw) : false,
      cohort: pickField(row, mapping.cohort, ['cohort', 'segment', 'stage_reason', 'bucket']),
      city: pickField(row, mapping.city, ['city', 'location', 'region']),
      company: pickField(row, mapping.company, ['company', 'organization', 'org', 'account']),
      plan: pickField(row, mapping.plan, ['plan', 'subscription_plan', 'tier']),
      language: pickField(row, mapping.language, ['language', 'preferred_language', 'lang']),
      profession: pickField(row, mapping.profession, ['profession', 'designation', 'role', 'title']),
    },
  };
}

export function extractJsonRowsByPath(payload: unknown, dataPath: string): Record<string, unknown>[] {
  let current: unknown = payload;
  const trimmed = dataPath.trim();
  if (trimmed) {
    for (const part of trimmed.split('.').filter(Boolean)) {
      if (current && typeof current === 'object' && !Array.isArray(current)) {
        current = (current as Record<string, unknown>)[part];
      } else {
        current = undefined;
        break;
      }
    }
  } else if (current && typeof current === 'object' && !Array.isArray(current)) {
    const obj = current as Record<string, unknown>;
    current = obj.rows ?? obj.data ?? obj.records ?? obj.leads ?? obj.items ?? obj.results;
  }

  if (!Array.isArray(current)) return [];
  return current.filter(
    (item): item is Record<string, unknown> =>
      typeof item === 'object' && item !== null && !Array.isArray(item)
  );
}
