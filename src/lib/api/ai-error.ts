/** A problem the person can act on; its message is written for them. */
export class UserFacingError extends Error {
  readonly status: number;
  constructor(message: string, status = 422) {
    super(message);
    this.name = 'UserFacingError';
    this.status = status;
  }
}

export function describeAiError(error: unknown): { status: number; message: string } {
  if (error instanceof UserFacingError) return { status: error.status, message: error.message };
  const text = error instanceof Error ? error.message : String(error);
  if (/\b429\b|quota|too many requests|resource.?exhausted/i.test(text)) {
    return { status: 429, message: 'The AI service has reached its rate limit. Please try again later.' };
  }
  if (/api.?key|permission.?denied|\b40[13]\b/i.test(text)) {
    return { status: 503, message: 'The AI service is not set up correctly. An administrator needs to check the Google AI key.' };
  }
  if (/\b50[034]\b|overloaded|unavailable|timed? ?out|aborted/i.test(text)) {
    return { status: 503, message: 'The AI service is busy right now. Please try again in a minute.' };
  }
  if (/safety|blocked|prohibited/i.test(text)) {
    return { status: 422, message: 'The AI service declined this content under its safety rules. Rephrase the input and try again.' };
  }
  return { status: 502, message: 'The AI service returned an incomplete answer. Please try again.' };
}

/** A failed generation is a failed request, never a 200 with an apology inside. */
export function aiErrorResponse(error: unknown, feature: string): Response {
  const { status, message } = describeAiError(error);
  console.error(`${feature} failed:`, error instanceof Error ? error.message : error);
  return Response.json({ error: message }, { status });
}
