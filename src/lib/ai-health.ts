import { AI_MODELS } from '@/ai/config/models';

export interface ProviderHealthReport {
  ok: boolean;
  providers: {
    googleAi: {
      configured: boolean;
      primaryTextModel: string;
      multimodalModel: string;
    };
    database: {
      configured: boolean;
    };
    sessionAuth: {
      configured: boolean;
    };
  };
  missing: string[];
  checkedAt: string;
}

export function getProviderHealthReport(): ProviderHealthReport {
  const hasGoogleKey = Boolean(process.env.GOOGLE_API_KEY?.trim());
  const hasDatabase = Boolean(
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim()
  );
  const hasSessionSecret = Boolean(
    process.env.SESSION_SECRET?.trim() ||
    process.env.APP_SESSION_SECRET?.trim() ||
    process.env.APP_PIN_HASH?.trim()
  );

  const missing: string[] = [];
  if (!hasGoogleKey) missing.push('GOOGLE_API_KEY');
  if (!hasDatabase) missing.push('DATABASE_URL');
  if (!hasSessionSecret) missing.push('SESSION_SECRET');

  return {
    ok: missing.length === 0,
    providers: {
      googleAi: {
        configured: hasGoogleKey,
        primaryTextModel: AI_MODELS.TEXT_ONLY,
        multimodalModel: AI_MODELS.MULTIMODAL_PRIMARY,
      },
      database: {
        configured: hasDatabase,
      },
      sessionAuth: {
        configured: hasSessionSecret,
      },
    },
    missing,
    checkedAt: new Date().toISOString(),
  };
}

export function assertGoogleAiConfigured(): void {
  if (!process.env.GOOGLE_API_KEY?.trim()) {
    throw new Error('GOOGLE_API_KEY is not configured. Add it in environment secrets before running AI workflows.');
  }
}
