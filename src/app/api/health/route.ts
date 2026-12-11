import { NextResponse } from 'next/server';
import { getProviderHealthReport } from '@/lib/ai-health';

export async function GET() {
  const report = getProviderHealthReport();
  return NextResponse.json(report, { status: report.ok ? 200 : 503 });
}
