/**
 * Cache cleanup endpoint to prevent memory bloat
 * Automatically called by cron job daily (or by an authenticated admin).
 */
import { NextRequest, NextResponse } from 'next/server';
import { aiCache } from '@/lib/ai-cache';
import { requireAuthSession } from '@/lib/auth/require-auth';

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get('authorization') || '';
  const hasValidCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!hasValidCron) {
    const auth = await requireAuthSession(request, 'admin');
    if (!auth.ok) return auth.response;
  }

  try {
    const stats = aiCache.getStats();
    aiCache.clear();
    console.log('🧹 Cache cleanup completed:', stats);

    return NextResponse.json({
      success: true,
      message: 'Cache cleanup completed',
      previousStats: stats,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Cache cleanup failed:', error);
    return NextResponse.json(
      { success: false, error: 'Cache cleanup failed' },
      { status: 500 }
    );
  }
}
