import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { z } from 'zod';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { databaseUrl } from '@/lib/auth/users';
import { DEFAULT_PRODUCT_NAMES, DEFAULT_PRODUCTS, mergeWithDefaultProducts, productIdentityKey } from '@/lib/products/catalog';
import type { ProductObject } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const brandIdentitySchema = z
  .object({
    primaryColor: z.string().max(30),
    accentColor: z.string().max(30),
    tone: z.string().max(200),
    tagline: z.string().max(200),
  })
  .optional();

const offerRuleSchema = z.object({
  code: z.string().max(60),
  title: z.string().max(120),
  eligibility: z.string().max(240),
  discountSummary: z.string().max(240),
});

const crossSellTargetSchema = z.object({
  targetProduct: z.string().max(100),
  useCase: z.string().max(200),
  triggerSignals: z.array(z.string().max(80)).max(20),
  pitchAngle: z.string().max(500),
  suppressionRule: z.string().max(300),
});

const productSchema = z.object({
  name: z.string().trim().min(1).max(100),
  displayName: z.string().trim().min(1).max(120),
  vertical: z.string().trim().max(100).optional(),
  description: z.string().max(2000).optional(),
  brandName: z.string().max(120).optional(),
  brandUrl: z.string().max(300).optional(),
  brandIdentity: brandIdentitySchema,
  customerCohorts: z.array(z.string().max(120)).max(50).optional(),
  salesPlans: z.array(z.string().max(120)).max(50).optional(),
  specialPlanConfigurations: z.array(z.string().max(160)).max(50).optional(),
  approvedBenefits: z.array(z.string().max(300)).max(30).optional(),
  eligibleOffers: z.array(offerRuleSchema).max(20).optional(),
  crossSellTargets: z.array(crossSellTargetSchema).max(20).optional(),
});

async function access(req: NextRequest) {
  return verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value, sessionSecret());
}

async function db() {
  const url = databaseUrl();
  if (!url) throw new Error('Database unavailable');
  const q = neon(url);
  await q`create table if not exists ats_products (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null,
    name text not null,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(owner_id, name)
  )`;
  return q;
}

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);

  try {
    const q = await db();
    const rows = await q`select name, data from ats_products where owner_id=${owner} order by created_at asc`;
    const grouped = new Map<string, Array<{ name: string; data: ProductObject }>>();
    for (const row of rows) {
      const data = row.data as ProductObject;
      const key = productIdentityKey(data);
      if (!key) continue;
      const group = grouped.get(key) || [];
      group.push({ name: String(row.name), data });
      grouped.set(key, group);
    }

    // One-time, owner-scoped repair: merge legacy duplicate rows into a single
    // canonical record before returning the catalogue.
    for (const [key, group] of grouped) {
      if (group.length < 2) continue;
      const canonical = DEFAULT_PRODUCTS.find((item) => productIdentityKey(item) === key);
      const mergedProduct = mergeWithDefaultProducts(group.map((item) => item.data))
        .find((item) => productIdentityKey(item) === key);
      if (!mergedProduct) continue;
      const canonicalName = canonical?.name || group[0].name;
      const saved = {
        ...mergedProduct,
        name: canonicalName,
        displayName: canonical?.displayName || mergedProduct.displayName,
      };
      const canonicalRow = group.find((item) => item.name === canonicalName);
      if (canonicalRow) {
        await q`update ats_products set data=${JSON.stringify(saved)}::jsonb, updated_at=now() where owner_id=${owner} and name=${canonicalName}`;
      } else {
        await q`update ats_products set name=${canonicalName}, data=${JSON.stringify(saved)}::jsonb, updated_at=now() where owner_id=${owner} and name=${group[0].name}`;
      }
      for (const duplicate of group) {
        if (duplicate.name !== canonicalName && !( !canonicalRow && duplicate.name === group[0].name)) {
          await q`delete from ats_products where owner_id=${owner} and name=${duplicate.name}`;
        }
      }
    }

    const stored = rows.map((r) => r.data as ProductObject);
    const merged = mergeWithDefaultProducts(stored);
    return reply({ products: merged, syncedFromDb: true });
  } catch {
    return reply({ error: 'Product database unavailable' }, 503);
  }
}

export async function POST(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = productSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return reply(
      { error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') },
      400
    );
  }

  const product = parsed.data;
  try {
    const q = await db();
    const existingRows = await q`select name, data from ats_products where owner_id=${owner}`;
    const identity = productIdentityKey(product);
    const duplicate = existingRows.find((row) => productIdentityKey(row.data as ProductObject) === identity);
    if (duplicate && String(duplicate.name) !== product.name) {
      return reply({
        error: 'A product with the same name or brand already exists. Edit the existing catalogue record instead of creating a duplicate.',
        existingName: String(duplicate.name),
        existingProduct: (duplicate.data as ProductObject).displayName,
      }, 409);
    }
    await q`
      insert into ats_products (owner_id, name, data)
      values (${owner}, ${product.name}, ${JSON.stringify(product)}::jsonb)
      on conflict (owner_id, name)
      do update set data = ${JSON.stringify(product)}::jsonb, updated_at = now()
    `;
    return reply({ ok: true, product }, 201);
  } catch {
    return reply({ error: 'Failed to save product' }, 503);
  }
}

export async function PUT(req: NextRequest) {
  return POST(req);
}

export async function DELETE(req: NextRequest) {
  const owner = await access(req);
  if (!owner) return reply({ error: 'Sign in required' }, 401);
  if (req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ error: 'Invalid origin' }, 403);
  }

  const parsed = z
    .object({ name: z.string().trim().min(1).max(100) })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Invalid product name' }, 400);

  if (DEFAULT_PRODUCT_NAMES.includes(parsed.data.name)) {
    return reply({ error: 'Default products cannot be deleted' }, 403);
  }

  try {
    const q = await db();
    await q`delete from ats_products where owner_id=${owner} and name=${parsed.data.name}`;
    return reply({ ok: true });
  } catch {
    return reply({ error: 'Failed to delete product' }, 503);
  }
}
