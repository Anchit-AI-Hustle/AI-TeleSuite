import { NextRequest, NextResponse } from 'next/server';
import { getCrmDb } from '@/lib/crm/db';
import { requireAuthSession } from '@/lib/auth/require-auth';
import { inspectAudioDataUri, MAX_RECORDING_BYTES } from '@/lib/recording-data';

function jsonError(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req, 'agent');
  if (!auth.ok) return auth.response;
  const activityId = req.nextUrl.searchParams.get('activityId')?.trim() || '';
  if (!activityId || activityId.length > 120) return jsonError('A valid activityId is required.', 400);

  try {
    const q = await getCrmDb();
    const rows = await q`
      select mime_type,audio_data_uri,byte_size,recording_scope
      from ats_call_recordings
      where owner_id=${auth.auth.userId}::uuid and activity_id=${activityId}
      limit 1
    `;
    if (rows.length) {
      const row = rows[0];
      return NextResponse.json({
        ok: true,
        activityId,
        audioDataUri: String(row.audio_data_uri),
        mimeType: String(row.mime_type),
        byteSize: Number(row.byte_size || 0),
        recordingScope: String(row.recording_scope || 'full'),
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    // Lazy migration for recordings saved by older releases inside activity JSON.
    const legacy = await q`
      select details from ats_activity_logs
      where owner_id=${auth.auth.userId}::uuid and id=${activityId}
      limit 1
    `;
    if (!legacy.length || !legacy[0].details || typeof legacy[0].details !== 'object') {
      return jsonError('Recording not found for this activity.', 404);
    }
    const details = { ...(legacy[0].details as Record<string, unknown>) };
    const audioDataUri = typeof details.fullCallAudioDataUri === 'string' ? details.fullCallAudioDataUri : '';
    const info = inspectAudioDataUri(audioDataUri);
    if (!info) return jsonError('No valid saved recording exists for this activity.', 404);
    if (info.byteSize > MAX_RECORDING_BYTES) return jsonError('Legacy recording exceeds the current 18 MB retrieval limit.', 413);

    const recordingScope = String(details.recordingScope || 'full');
    await q`
      insert into ats_call_recordings(owner_id,activity_id,mime_type,audio_data_uri,byte_size,recording_scope)
      values (${auth.auth.userId}::uuid,${activityId},${info.mimeType},${audioDataUri},${info.byteSize},${recordingScope})
      on conflict(owner_id,activity_id) do update set
        mime_type=excluded.mime_type,
        audio_data_uri=excluded.audio_data_uri,
        byte_size=excluded.byte_size,
        recording_scope=excluded.recording_scope,
        updated_at=now()
    `;
    delete details.fullCallAudioDataUri;
    details.recordingId = activityId;
    details.recordingMimeType = info.mimeType;
    details.recordingByteSize = info.byteSize;
    await q`
      update ats_activity_logs
      set details=${JSON.stringify(details)}::jsonb
      where owner_id=${auth.auth.userId}::uuid and id=${activityId}
    `;

    return NextResponse.json({
      ok: true,
      activityId,
      audioDataUri,
      mimeType: info.mimeType,
      byteSize: info.byteSize,
      recordingScope,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('GET /api/voice-recordings failed:', err instanceof Error ? err.message : err);
    return jsonError('Could not load the saved recording.', 503);
  }
}
