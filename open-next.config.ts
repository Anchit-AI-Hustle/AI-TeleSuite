import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Every page is built ahead of time and never revalidated, so visits are served
// from the built copy instead of starting the Next.js server and rendering the
// page again. Without this, a few people browsing at once pushed the Worker over
// Cloudflare's CPU and memory limits (error 1102). src/proxy.ts still runs first,
// so pages stay behind sign-in.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
