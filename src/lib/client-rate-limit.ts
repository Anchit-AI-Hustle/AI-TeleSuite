// Client-side brake for the same endpoints. If the server answers 429, remember
// the window it asked for and stop asking until it expires: a loop that retries
// a 429 spends exactly as much as a loop that ignores it, so the retry has to be
// the thing that stops.
const blockedUntil = new Map<string, number>();

export function blockedFor(path: string): number {
  const until = blockedUntil.get(path) || 0;
  const now = Date.now();
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

export function noteRateLimited(path: string, retryAfterSeconds = 60): void {
  blockedUntil.set(path, Date.now() + Math.max(1, retryAfterSeconds) * 1000);
}

/** fetch() that refuses to call a path the server has just throttled. */
export async function guardedFetch(path: string, init?: RequestInit): Promise<Response> {
  // The data providers wrap every page, the sign-in page included. Nobody is
  // signed in there, so the answer is known without asking.
  if (typeof window !== 'undefined' && /^\/(login|signup)\/?$/.test(window.location.pathname)) {
    return new Response(JSON.stringify({ error: 'signed_out' }), { status: 401 });
  }
  const wait = blockedFor(path);
  if (wait > 0) {
    return new Response(JSON.stringify({ error: 'rate_limited', retryAfter: wait }), {
      status: 429,
      headers: { 'Retry-After': String(wait) },
    });
  }
  const res = await fetch(path, init);
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('Retry-After')) || 60;
    noteRateLimited(path, retryAfter);
  }
  return res;
}
