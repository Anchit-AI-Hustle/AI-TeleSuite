/** Provider failures that a second try can fix. A wrong or malformed answer is not one. */
const TRANSIENT =
  /\b(429|500|502|503|504)\b|\b(quota|rate limit|resource.?exhausted|overloaded|unavailable|timed? ?out|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up)\b/i;

export const isTransientError = (error: unknown): boolean =>
  TRANSIENT.test(error instanceof Error ? error.message : String(error));

export class RetryManager {
  private readonly attempts: number;
  private readonly firstDelayMs: number;

  constructor(attempts = 3, firstDelayMs = 2000) {
    this.attempts = attempts;
    this.firstDelayMs = firstDelayMs;
  }

  /** Every try already covers the fallback models, so a few are enough; the host ends the request at three minutes. */
  async execute<T>(operation: (_attempt: number) => Promise<T>, name = 'operation'): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await operation(attempt);
      } catch (error) {
        if (attempt >= this.attempts || !isTransientError(error)) throw error;
        const delay = this.firstDelayMs * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5);
        console.warn(`[${name}] attempt ${attempt} failed, retrying in ${Math.round(delay)}ms`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
}

export const transcriptionRetryManager = new RetryManager();
export const callScoringRetryManager = new RetryManager();
