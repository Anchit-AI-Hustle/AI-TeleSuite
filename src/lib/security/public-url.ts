/**
 * One rule for "may the server fetch this address?".
 *
 * Addresses come from users, dialer feeds and webhooks, so a private-network
 * address must be refused before the request is made, and again for every
 * redirect: a public URL may answer with a redirect to a private one.
 */
import { UserFacingError } from '../api/ai-error.ts';

const MAX_REDIRECTS = 5;

/** URL.hostname keeps the brackets on IPv6 literals, so "[::1]" never equals "::1". */
function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

export function isPrivateHost(hostname: string): boolean {
  const host = bareHost(hostname);
  if (!host) return true;
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home|corp)$/.test(host)) return true;
  if (host.includes(':')) {
    // Only global unicast (2000::/3) is public. That excludes loopback,
    // link-local, unique-local and IPv4-mapped (::ffff:7f00:1) addresses.
    // 6to4 (2002::/16) and Teredo (2001::/32) wrap an IPv4 address that may be private.
    return !/^[23][0-9a-f]{3}:/.test(host) || /^(2002:|2001:(0:|:))/.test(host);
  }
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!v4) return !host.includes('.');
  const [a, b, c] = [Number(v4[1]), Number(v4[2]), Number(v4[3])];
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && c === 0))) ||
    (a === 198 && (b === 18 || b === 19))
  );
}

export function isSafePublicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !isPrivateHost(url.hostname);
  } catch {
    return false;
  }
}

type FetchLike = (_url: string, _init: RequestInit) => Promise<Response>;

/** fetch() for an address someone else supplied. Checks the address and every redirect. */
export async function fetchPublicUrl(
  value: string,
  init: RequestInit = {},
  fetchImpl: FetchLike = fetch
): Promise<Response> {
  let current = value;
  let headers = init.headers;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isSafePublicHttpsUrl(current)) {
      throw new UserFacingError('The address must be a public https:// link.');
    }
    const response = await fetchImpl(current, { ...init, headers, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location) return response;
    const next = new URL(location, current);
    // Credentials meant for one host must not follow a redirect to another.
    if (next.origin !== new URL(current).origin) headers = undefined;
    current = next.toString();
  }
  throw new UserFacingError('The address redirected too many times.');
}
