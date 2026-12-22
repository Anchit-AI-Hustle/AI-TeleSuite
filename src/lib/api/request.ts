import type { ZodTypeAny, z } from 'zod';

type Parsed<T> = { ok: true; data: T } | { ok: false; response: Response };

function badRequest(error: string): { ok: false; response: Response } {
  return { ok: false, response: Response.json({ ok: false, error }, { status: 400 }) };
}

/** A malformed body is the caller's mistake (400), never a server failure (500). */
export async function readJson(req: Request): Promise<Parsed<unknown>> {
  try {
    return { ok: true, data: await req.json() };
  } catch {
    return badRequest('The request body is not valid JSON.');
  }
}

/** Read a JSON object, for routes that enrich the body before validating it. */
export async function readJsonObject(req: Request): Promise<Parsed<Record<string, unknown>>> {
  const body = await readJson(req);
  if (!body.ok) return body;
  if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) {
    return badRequest('The request body must be a JSON object.');
  }
  return { ok: true, data: body.data as Record<string, unknown> };
}

export function validate<S extends ZodTypeAny>(schema: S, value: unknown): Parsed<z.output<S>> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, data: parsed.data as z.output<S> };
  return badRequest(
    parsed.error.issues
      .slice(0, 5)
      .map((issue) => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message))
      .join('; ')
  );
}

export async function parseJson<S extends ZodTypeAny>(req: Request, schema: S): Promise<Parsed<z.output<S>>> {
  const body = await readJson(req);
  return body.ok ? validate(schema, body.data) : body;
}
