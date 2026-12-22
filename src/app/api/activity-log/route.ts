import { NextRequest, NextResponse } from 'next/server';
import { readJsonObject } from '@/lib/api/request';
import { getCrmDb } from '@/lib/crm/db';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { inspectAudioDataUri, MAX_RECORDING_BYTES } from '@/lib/recording-data';
import type { ActivityLogEntry } from '@/types';

function safeDetails(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? { ...(value as Record<string, unknown>) }
    : {};
}

export async function GET(req: NextRequest) {
  const authResult = await requireAuthSession(req, 'agent');
  if (!authResult.ok) return authResult.response;

  try {
    const q = await getCrmDb();
    const rows = (await q`
      select id, agent_name, module, product, details, created_at
      from ats_activity_logs
      where owner_id = ${authResult.auth.userId}::uuid
      order by created_at desc
      limit 100
    `) as Array<Record<string, unknown>>;

    const activities: ActivityLogEntry[] = rows.map((r) => {
      const id = String(r.id);
      const details = safeDetails(r.details);
      const legacyAudio = details.fullCallAudioDataUri;
      if (typeof legacyAudio === 'string') {
        const info = inspectAudioDataUri(legacyAudio);
        if (info) {
          details.recordingId = id;
          details.recordingMimeType = info.mimeType;
          details.recordingByteSize = info.byteSize;
        }
        // Never send large audio blobs with every activity-history response.
        delete details.fullCallAudioDataUri;
      }
      return {
        id,
        timestamp: r.created_at ? new Date(String(r.created_at)).toISOString() : new Date().toISOString(),
        agentName: r.agent_name ? String(r.agent_name) : undefined,
        module: String(r.module),
        product: String(r.product || 'General'),
        details: details as ActivityLogEntry['details'],
      };
    });

    return NextResponse.json({ ok: true, activities }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('GET /api/activity-log failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'Failed to load activity logs' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authResult = await requireAuthSession(req, 'agent');
  if (!authResult.ok) return authResult.response;
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return NextResponse.json({ ok: false, error: 'Invalid origin' }, { status: 403 });
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(contentLength) && contentLength > 26 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: 'Recording upload exceeds the 18 MB audio limit.' }, { status: 413 });
  }

  const parsed = await readJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  try {
    const entries = (Array.isArray(body.entries)
      ? body.entries.filter(Boolean)
      : body.id && body.module
        ? [body]
        : []) as ActivityLogEntry[];

    if (entries.length === 0) {
      return NextResponse.json({ ok: false, error: 'No activity entries provided' }, { status: 400 });
    }
    if (entries.length > 50) {
      return NextResponse.json({ ok: false, error: 'A maximum of 50 activity entries can be saved at once.' }, { status: 413 });
    }

    const q = await getCrmDb();
    let totalRecordingBytes = 0;
    for (const entry of entries) {
      const activityId = String(entry.id || '');
      const module = String(entry.module || '');
      if (!activityId || activityId.length > 120 || !module || module.length > 120 ||
          String(entry.product || 'General').length > 120 || String(entry.agentName || '').length > 120) {
        return NextResponse.json({ ok: false, error: 'Invalid activity identity, module, product or agent.' }, { status: 400 });
      }

      const timestamp = entry.timestamp ? new Date(entry.timestamp) : new Date();
      if (!Number.isFinite(timestamp.getTime())) {
        return NextResponse.json({ ok: false, error: 'Invalid activity timestamp.' }, { status: 400 });
      }

      const details = safeDetails(entry.details);
      const audioDataUri = typeof details.fullCallAudioDataUri === 'string'
        ? details.fullCallAudioDataUri
        : '';
      if (audioDataUri) {
        const info = inspectAudioDataUri(audioDataUri);
        if (!info) {
          return NextResponse.json({ ok: false, error: 'Recording format is invalid or unsupported.' }, { status: 400 });
        }
        totalRecordingBytes += info.byteSize;
        if (info.byteSize > MAX_RECORDING_BYTES || totalRecordingBytes > MAX_RECORDING_BYTES) {
          return NextResponse.json({ ok: false, error: 'Recording upload exceeds the 18 MB audio limit.' }, { status: 413 });
        }

        await q`
          insert into ats_call_recordings(owner_id,activity_id,mime_type,audio_data_uri,byte_size,recording_scope,updated_at)
          values (
            ${authResult.auth.userId}::uuid,
            ${activityId},
            ${info.mimeType},
            ${audioDataUri},
            ${info.byteSize},
            ${String(details.recordingScope || 'full')},
            now()
          )
          on conflict(owner_id,activity_id) do update set
            mime_type=excluded.mime_type,
            audio_data_uri=excluded.audio_data_uri,
            byte_size=excluded.byte_size,
            recording_scope=excluded.recording_scope,
            updated_at=now()
        `;
        details.recordingId = activityId;
        details.recordingMimeType = info.mimeType;
        details.recordingByteSize = info.byteSize;
        delete details.fullCallAudioDataUri;
      }

      const saved = await q`
        insert into ats_activity_logs (
          id, owner_id, agent_name, module, product, details, created_at
        ) values (
          ${activityId},
          ${authResult.auth.userId}::uuid,
          ${String(entry.agentName || '')},
          ${module},
          ${String(entry.product || 'General')},
          ${JSON.stringify(details)}::jsonb,
          ${timestamp.toISOString()}::timestamptz
        )
        on conflict (id) do update set
          details = excluded.details
        where ats_activity_logs.owner_id = excluded.owner_id
        returning id
      `;
      if (!saved.length) {
        return NextResponse.json({ ok: false, error: 'Activity record ownership conflict' }, { status: 409 });
      }
    }

    return NextResponse.json({ ok: true, count: entries.length });
  } catch (err) {
    console.error('POST /api/activity-log failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'Failed to save activity log or recording' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authResult = await requireAuthSession(req, 'agent');
  if (!authResult.ok) return authResult.response;
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return NextResponse.json({ ok: false, error: 'Invalid origin' }, { status: 403 });
  }
  const parsed = await readJsonObject(req);
  if (!parsed.ok) return parsed.response;
  const ids = parsed.data.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || !ids.every((id) => typeof id === 'string')) {
    return NextResponse.json({ ok: false, error: 'Provide 1 to 100 activity ids.' }, { status: 400 });
  }

  try {
    const q = await getCrmDb();
    const owner = authResult.auth.userId;
    await q`delete from ats_call_recordings where owner_id = ${owner}::uuid and activity_id = any(${ids}::text[])`;
    const gone = await q`
      delete from ats_activity_logs where owner_id = ${owner}::uuid and id = any(${ids}::text[]) returning id
    `;
    return NextResponse.json({ ok: true, count: gone.length });
  } catch (err) {
    console.error('DELETE /api/activity-log failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'Failed to delete activity' }, { status: 500 });
  }
}
