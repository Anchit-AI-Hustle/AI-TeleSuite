/** The reason the server gave, for showing to the person. `statusText` is empty over HTTP/2. */
export async function responseError(response: Response, fallback: string): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
  return new Error(typeof body?.error === 'string' && body.error ? body.error : `${fallback} (HTTP ${response.status})`);
}
