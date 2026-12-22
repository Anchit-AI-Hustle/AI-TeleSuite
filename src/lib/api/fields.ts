import { z } from 'zod';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Postgres raises on a malformed uuid, which reads as a server failure. */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

const emptyToNull = (value: unknown) => (value === '' || value === undefined ? null : value);

/** Optional date and time, stored as an exact instant. */
export const optionalTimestamp = z.preprocess(
  emptyToNull,
  z
    .string()
    .refine((v) => /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)), 'Enter a valid date and time.')
    .transform((v) => new Date(v).toISOString())
    .nullable()
);

/** Optional calendar date (YYYY-MM-DD). Rejects days that do not exist, such as 2026-02-30. */
export const optionalDate = z.preprocess(
  emptyToNull,
  z
    .string()
    .transform((v) => v.trim().slice(0, 10))
    .refine((v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      const date = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
    }, 'Enter a valid date (YYYY-MM-DD).')
    .nullable()
);
