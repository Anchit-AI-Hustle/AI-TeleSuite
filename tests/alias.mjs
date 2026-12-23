import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

/** Lets a test import modules that use the app's "@/..." paths. Import this first, then import() the module. */
const src = new URL('../src/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    const base = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), src)
      : /^\.\.?\//.test(specifier) && context.parentURL?.startsWith(src.href)
        ? new URL(specifier, context.parentURL)
        : null;
    if (base) {
      for (const ending of ['', '.ts', '.tsx', '/index.ts']) {
        const url = base.href + ending;
        if (/\.tsx?$/.test(url) && existsSync(fileURLToPath(url))) return next(url, context);
      }
    }
    return next(specifier, context);
  },
});
