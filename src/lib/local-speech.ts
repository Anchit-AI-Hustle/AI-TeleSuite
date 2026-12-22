/**
 * The speech model a developer can run on their own machine. A visitor's browser
 * must not be sent to its own loopback address: nothing is there, every page
 * logs a failure, and browsers ask permission for it.
 */
export function localSpeechUrl(hostname = globalThis.location?.hostname): string | null {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ? 'http://127.0.0.1:8000' : null;
}
