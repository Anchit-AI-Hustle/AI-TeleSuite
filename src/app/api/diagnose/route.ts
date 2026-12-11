import { NextRequest, NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/auth/require-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAuthSession(req);
  if (!auth.ok) return auth.response;

  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (token) {
    return NextResponse.json({ ok: true, message: 'Blob storage token is configured.' });
  }
  return NextResponse.json({ ok: false, message: 'Blob storage token is missing.' }, { status: 500 });
}
