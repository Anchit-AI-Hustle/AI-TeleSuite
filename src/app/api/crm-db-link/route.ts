import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { z } from 'zod';
import { fetchPublicUrl } from '@/lib/security/public-url';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { getCrmDb } from '@/lib/crm/db';
import {
  extractJsonRowsByPath,
  isValidSqlIdentifier,
  mapExternalRecordToLead,
  maskConnectionUrl,
  validateExternalDbUrl,
  validateReadOnlySqlQuery,
  type ColumnMapping,
  type ExternalDbType,
} from '@/lib/crm/db-connector';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

const columnMappingSchema = z
  .object({
    name: z.string().trim().max(80).optional(),
    phone: z.string().trim().max(80).optional(),
    email: z.string().trim().max(80).optional(),
    source: z.string().trim().max(80).optional(),
    consent: z.string().trim().max(80).optional(),
    cohort: z.string().trim().max(80).optional(),
    city: z.string().trim().max(80).optional(),
    company: z.string().trim().max(80).optional(),
    plan: z.string().trim().max(80).optional(),
    language: z.string().trim().max(80).optional(),
    profession: z.string().trim().max(80).optional(),
  })
  .default({});

const dbLinkInputSchema = z.object({
  action: z.enum(['test_and_preview', 'import_now', 'save_link', 'sync_saved']),
  linkId: z.string().uuid().optional(),
  name: z.string().trim().max(120).default('External CRM Database'),
  dbType: z.enum(['postgres_neon', 'supabase_rest', 'rest_json']).default('postgres_neon'),
  connectionUrl: z.string().trim().max(1000).default(''),
  apiKey: z.string().trim().max(1000).default(''),
  tableOrEndpoint: z.string().trim().max(240).default(''),
  customQuery: z.string().trim().max(2000).default(''),
  dataPath: z.string().trim().max(160).default(''),
  dbSchema: z.string().trim().max(80).default('public'),
  apiKeyHeader: z.string().trim().max(80).default('Authorization'),
  columnMapping: columnMappingSchema,
  product: z.string().trim().min(1).max(100).default('ET'),
  defaultSource: z.string().trim().min(1).max(120).default('Database Sync'),
  limit: z.number().int().min(1).max(500).default(100),
});

async function fetchRowsFromExternalDb(params: {
  dbType: ExternalDbType;
  connectionUrl: string;
  apiKey: string;
  tableOrEndpoint: string;
  customQuery: string;
  dataPath: string;
  dbSchema?: string;
  apiKeyHeader?: string;
  limit: number;
}): Promise<Record<string, unknown>[]> {
  const urlCheck = validateExternalDbUrl(params.connectionUrl, params.dbType);
  if (!urlCheck.ok) {
    throw new Error(urlCheck.error);
  }

  if (params.dbType === 'postgres_neon') {
    let extSql;
    try {
      extSql = neon(params.connectionUrl.trim());
    } catch {
      throw new Error('Invalid Neon/PostgreSQL connection string.');
    }
    let sqlToRun = '';

    if (params.customQuery.trim()) {
      const qCheck = validateReadOnlySqlQuery(params.customQuery);
      if (!qCheck.ok) throw new Error(qCheck.error);
      sqlToRun = /\blimit\b/i.test(qCheck.query)
        ? qCheck.query
        : `${qCheck.query} limit ${params.limit}`;
    } else {
      const table = params.tableOrEndpoint.trim();
      if (!table || !isValidSqlIdentifier(table)) {
        throw new Error('Provide a valid table name (e.g. leads or public.leads) or a read-only SELECT query.');
      }
      const quotedTable = table
        .split('.')
        .map((part) => `"${part.trim()}"`)
        .join('.');
      sqlToRun = `select * from ${quotedTable} limit ${params.limit}`;
    }

    try {
      const result = await extSql.query(sqlToRun);
      if (!Array.isArray(result)) return [];
      return result as Record<string, unknown>[];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/fetch failed|enotfound|econnrefused|neon/i.test(msg) && !urlCheck.url.hostname.includes('neon.tech')) {
        throw new Error(
          `Could not query non-Neon PostgreSQL host (${urlCheck.url.hostname}) over HTTP. Use a Neon serverless PostgreSQL URL (*.neon.tech), Supabase REST API, or External REST / JSON API.`
        );
      }
      throw err;
    }
  }

  if (params.dbType === 'supabase_rest') {
    const table = params.tableOrEndpoint.trim().replace(/^\/+/, '');
    if (!table || !isValidSqlIdentifier(table)) {
      throw new Error('Provide a valid Supabase table or view name (e.g. leads).');
    }
    if (!params.apiKey.trim()) {
      throw new Error('Supabase API Key / Service or Anon key is required.');
    }
    const base = params.connectionUrl.trim().replace(/\/+$/, '');
    // Supabase takes the schema in a header, not in the path.
    const [tableName, tableSchema] = table.split('.').reverse();
    const endpoint = `${base}/rest/v1/${encodeURIComponent(tableName)}?select=*&limit=${params.limit}`;
    const schemaHeader = tableSchema || params.dbSchema?.trim() || 'public';
    const res = await fetchPublicUrl(endpoint, {
      method: 'GET',
      headers: {
        apikey: params.apiKey.trim(),
        Authorization: `Bearer ${params.apiKey.trim()}`,
        'Accept-Profile': schemaHeader,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Supabase REST returned HTTP ${res.status}`);
    }
    const payload = await res.json();
    return extractJsonRowsByPath(payload, '');
  }

  // rest_json
  const base = params.connectionUrl.trim();
  const suffix = params.tableOrEndpoint.trim();
  const targetUrl = suffix
    ? `${base.replace(/\/+$/, '')}/${suffix.replace(/^\/+/, '')}`
    : base;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (params.apiKey.trim()) {
    const hdrName = params.apiKeyHeader?.trim() || 'Authorization';
    if (hdrName.toLowerCase() === 'authorization') {
      headers[hdrName] = params.apiKey.trim().toLowerCase().startsWith('bearer ')
        ? params.apiKey.trim()
        : `Bearer ${params.apiKey.trim()}`;
    } else {
      headers[hdrName] = params.apiKey.trim();
    }
  }
  const res = await fetchPublicUrl(targetUrl, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`External REST endpoint returned HTTP ${res.status}`);
  }
  const payload = await res.json();
  return extractJsonRowsByPath(payload, params.dataPath).slice(0, params.limit);
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return auth.response;

  try {
    const q = await getCrmDb();
    const rows = await q`
      select id, name, db_type, connection_url, table_or_endpoint, custom_query, data_path,
             column_mapping, default_product, default_source, last_synced_at, last_sync_count,
             created_at, updated_at
      from ats_crm_db_links
      where owner_id=${auth.auth.userId}
      order by updated_at desc
      limit 50
    `;
    const links = rows.map((r) => ({
      ...r,
      masked_url: maskConnectionUrl(String(r.connection_url ?? '')),
      connection_url: undefined,
    }));
    return reply({ links });
  } catch {
    return reply({ error: 'Database links unavailable' }, 503);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return auth.response;
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = dbLinkInputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }
  const v = parsed.data;

  try {
    const q = await getCrmDb();

    let effective = {
      name: v.name,
      dbType: v.dbType,
      connectionUrl: v.connectionUrl,
      apiKey: v.apiKey,
      tableOrEndpoint: v.tableOrEndpoint,
      customQuery: v.customQuery,
      dataPath: v.dataPath,
      dbSchema: v.dbSchema,
      apiKeyHeader: v.apiKeyHeader,
      columnMapping: v.columnMapping,
      product: v.product,
      defaultSource: v.defaultSource,
      limit: v.limit,
    };

    if (v.action === 'sync_saved') {
      if (!v.linkId) return reply({ error: 'linkId is required for sync_saved' }, 400);
      const savedRows = await q`
        select * from ats_crm_db_links
        where owner_id=${auth.auth.userId} and id=${v.linkId}
        limit 1
      `;
      if (!savedRows.length) return reply({ error: 'Saved database link not found' }, 404);
      const s = savedRows[0];
      effective = {
        name: String(s.name),
        dbType: String(s.db_type) as ExternalDbType,
        connectionUrl: String(s.connection_url),
        apiKey: String(s.api_key ?? ''),
        tableOrEndpoint: String(s.table_or_endpoint ?? ''),
        customQuery: String(s.custom_query ?? ''),
        dataPath: String(s.data_path ?? ''),
        dbSchema: String(s.db_schema || v.dbSchema),
        apiKeyHeader: String(s.api_key_header || v.apiKeyHeader),
        columnMapping: (s.column_mapping ?? {}) as ColumnMapping,
        product: String(s.default_product || v.product),
        defaultSource: String(s.default_source || v.defaultSource),
        limit: v.limit,
      };
    }

    if (v.action === 'save_link') {
      const urlCheck = validateExternalDbUrl(effective.connectionUrl, effective.dbType);
      if (!urlCheck.ok) return reply({ error: urlCheck.error }, 400);

      const saved = await q`
        insert into ats_crm_db_links (
          owner_id, name, db_type, connection_url, api_key, table_or_endpoint,
          custom_query, data_path, column_mapping, default_product, default_source,
          db_schema, api_key_header
        ) values (
          ${auth.auth.userId}, ${effective.name}, ${effective.dbType}, ${effective.connectionUrl},
          ${effective.apiKey}, ${effective.tableOrEndpoint}, ${effective.customQuery},
          ${effective.dataPath}, ${JSON.stringify(effective.columnMapping)}::jsonb,
          ${effective.product}, ${effective.defaultSource}, ${effective.dbSchema}, ${effective.apiKeyHeader}
        )
        returning id, name, db_type, table_or_endpoint, default_product, default_source, created_at
      `;
      return reply({ ok: true, link: saved[0] }, 201);
    }

    // Fetch live rows from external DB
    const rawRows = await fetchRowsFromExternalDb(effective);
    const detectedColumns = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
    const mappedPreview: Array<Record<string, unknown>> = [];
    const invalidRows: Array<{ row: number; reason: string }> = [];

    const leads: Array<Record<string, unknown>> = [];

    for (let i = 0; i < rawRows.length; i++) {
      const mapped = mapExternalRecordToLead(
        rawRows[i],
        effective.columnMapping,
        effective.defaultSource
      );
      if (!mapped.lead) {
        invalidRows.push({ row: i + 1, reason: mapped.reason || 'Invalid row' });
        continue;
      }

      if (mappedPreview.length < 10) {
        mappedPreview.push({ ...mapped.lead });
      }

      if (v.action === 'import_now' || v.action === 'sync_saved') {
        const { name, phone, source, consent, ...details } = mapped.lead;
        leads.push({ name, phone, source, consent, details });
      }
    }

    // One statement, not one per row: hosts cap the calls a request may make.
    const insertedRows = leads.length
      ? await q`
          insert into ats_crm_leads (owner_id, name, phone, product, source, consent, stage, details)
          select ${auth.auth.userId}::uuid, r.name, r.phone, ${effective.product}, r.source, r.consent, 'new', r.details
          from jsonb_to_recordset(${JSON.stringify(leads)}::jsonb) as r(name text, phone text, source text, consent boolean, details jsonb)
          on conflict (owner_id, phone, product) do nothing
          returning id
        `
      : [];
    const inserted = insertedRows.length;
    const duplicates = leads.length - inserted;

    if (v.action === 'sync_saved' && v.linkId) {
      await q`
        update ats_crm_db_links
        set last_synced_at=now(), last_sync_count=${inserted}, updated_at=now()
        where owner_id=${auth.auth.userId} and id=${v.linkId}
      `;
    }

    return reply({
      ok: true,
      action: v.action,
      totalFetched: rawRows.length,
      detectedColumns,
      validCount: rawRows.length - invalidRows.length,
      invalidCount: invalidRows.length,
      invalidSample: invalidRows.slice(0, 10),
      preview: mappedPreview,
      inserted,
      duplicates,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'External database connection failed';
    return reply({ error: msg }, 400);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return auth.response;
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) {
    return reply({ error: 'Valid link id is required' }, 400);
  }

  try {
    const q = await getCrmDb();
    await q`delete from ats_crm_db_links where owner_id=${auth.auth.userId} and id=${id}`;
    return reply({ ok: true });
  } catch {
    return reply({ error: 'Failed to delete database link' }, 503);
  }
}
