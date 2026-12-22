import { NextRequest, NextResponse } from 'next/server';
import { getCrmDb } from '@/lib/crm/db';
import { authorizedUserId } from '@/lib/auth/require-auth';
import { readJsonObject } from '@/lib/api/request';
import type { KnowledgeFile } from '@/types';

async function requireUserId(req: NextRequest): Promise<string | null> {
  return authorizedUserId(req, 'agent');
}

export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const q = await getCrmDb();
    const rows = (await q`
      select id, name, type, size, product, persona, category, upload_date, text_content, is_text_entry
      from ats_knowledge_base
      where owner_id = ${userId}::uuid
      order by upload_date desc
    `) as Array<Record<string, unknown>>;

    const files: KnowledgeFile[] = rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      type: String(r.type || 'text/plain'),
      size: Number(r.size || 0),
      product: String(r.product || 'General'),
      persona: r.persona ? String(r.persona) : undefined,
      category: String(r.category || 'General'),
      uploadDate: r.upload_date ? new Date(String(r.upload_date)).toISOString() : new Date().toISOString(),
      textContent: r.text_content ? String(r.text_content) : undefined,
      isTextEntry: Boolean(r.is_text_entry),
    }));

    return NextResponse.json({ files });
  } catch (err) {
    console.error('GET /api/knowledge-base failed:', err);
    return NextResponse.json({ error: 'Failed to load knowledge base' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const parsed = await readJsonObject(req);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const entries = (Array.isArray(body.entries) ? body.entries : body.id ? [body] : []) as KnowledgeFile[];

    if (entries.length === 0) {
      return NextResponse.json({ error: 'No knowledge base entries provided' }, { status: 400 });
    }

    if (entries.some((entry) => !entry?.id || (entry.uploadDate && Number.isNaN(Date.parse(String(entry.uploadDate)))))) {
      return NextResponse.json({ error: 'Every entry needs an id and a valid upload date.' }, { status: 400 });
    }

    const q = await getCrmDb();
    for (const entry of entries) {
      await q`
        insert into ats_knowledge_base (
          id, owner_id, name, type, size, product, persona, category, upload_date, text_content, is_text_entry
        ) values (
          ${String(entry.id)},
          ${userId}::uuid,
          ${String(entry.name || 'Untitled')},
          ${String(entry.type || 'text/plain')},
          ${Number(entry.size || 0)},
          ${String(entry.product || 'General')},
          ${entry.persona ? String(entry.persona) : null},
          ${String(entry.category || 'General')},
          ${entry.uploadDate ? new Date(entry.uploadDate).toISOString() : new Date().toISOString()}::timestamptz,
          ${entry.textContent ?? null},
          ${Boolean(entry.isTextEntry)}
        )
        on conflict (owner_id, id) do update set
          name = excluded.name,
          type = excluded.type,
          size = excluded.size,
          product = excluded.product,
          persona = excluded.persona,
          category = excluded.category,
          text_content = excluded.text_content,
          is_text_entry = excluded.is_text_entry
      `;
    }

    return NextResponse.json({ ok: true, count: entries.length });
  } catch (err) {
    console.error('POST /api/knowledge-base failed:', err);
    return NextResponse.json({ error: 'Failed to save knowledge base entry' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = await requireUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const id = typeof body?.id === 'string' ? body.id : null;
    const clearAll = Boolean(body?.clearAll);

    const q = await getCrmDb();
    if (clearAll) {
      await q`delete from ats_knowledge_base where owner_id = ${userId}::uuid`;
    } else if (id) {
      await q`delete from ats_knowledge_base where id = ${id} and owner_id = ${userId}::uuid`;
    } else {
      return NextResponse.json({ error: 'Provide id or clearAll' }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/knowledge-base failed:', err);
    return NextResponse.json({ error: 'Failed to delete knowledge base entry' }, { status: 500 });
  }
}
