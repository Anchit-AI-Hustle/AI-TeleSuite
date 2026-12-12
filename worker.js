// Worker entry. It wraps the OpenNext handler so a per-IP rate limit can run
// before any Next.js work happens, using Cloudflare's own rate limiting binding
// (a counter Cloudflare keeps for the Worker, so it survives isolate recycling -
// an in-memory counter does not, which is why the first version never tripped).
//
// Everything here fails open: if the binding is missing or the call throws, the
// request goes through exactly as it did before this file existed.
import openNextHandler from './.open-next/worker.js';

// Keep every named export the OpenNext worker ships (its Durable Object classes),
// so wrapping the entry does not change anything else about the deployment.
export * from './.open-next/worker.js';

const LIMITED_PATHS = new Set([
  '/api/knowledge-base',
  '/api/products',
  '/api/activity-log',
  '/api/product-knowledge',
]);

const LIMIT = 60;

function tooManyRequests() {
  return new Response(JSON.stringify({ error: 'rate_limited', retryAfter: 60 }), {
    status: 429,
    headers: {
      'content-type': 'application/json',
      'Retry-After': '60',
      'Cache-Control': 'no-store',
      'X-RateLimit-Limit': String(LIMIT),
      'X-RateLimit-Remaining': '0',
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    try {
      const { pathname } = new URL(request.url);
      if (LIMITED_PATHS.has(pathname) && env && env.RATE_LIMITER) {
        const ip =
          request.headers.get('cf-connecting-ip') ||
          (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
          'unknown';
        const { success } = await env.RATE_LIMITER.limit({ key: pathname + '|' + ip });
        if (!success) return tooManyRequests();
      }
    } catch (e) {
      // Never let the limiter break a request.
    }
    return openNextHandler.fetch(request, env, ctx);
  },
};
