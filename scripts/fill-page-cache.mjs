// Puts the built pages where the Worker's page cache reads them (see
// open-next.config.ts). Wrangler runs this before every deploy, because
// `opennextjs-cloudflare build` followed by a plain `wrangler deploy` does not.
// Files under cdn-cgi/ can be read by the Worker only, never by a visitor.
import { cpSync, existsSync, rmSync } from 'node:fs';

const from = '.open-next/cache';
const to = '.open-next/assets/cdn-cgi/_next_cache';

if (!existsSync(from)) {
  console.error(`${from} is missing: run "npm run cf:build" first.`);
  process.exit(1);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log(`Page cache copied to ${to}`);
