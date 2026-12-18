import { NextRequest, NextResponse } from 'next/server';
import { neon } from '@neondatabase/serverless';
import { z } from 'zod';
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from '@/lib/auth/session';
import { databaseUrl } from '@/lib/auth/users';
import {
  DEFAULT_PRODUCT_NAMES,
  findDuplicateProduct,
  mergeWithDefaultProducts,
  resolveCanonicalProductName,
} from '@/lib/products/catalog';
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
    const rows = await q`select data from ats_products where owner_id=${owner} order by created_at asc`;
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

  const rawProduct = parsed.data;
  const canonicalName = resolveCanonicalProductName(rawProduct.name);
  const product: ProductObject = {
    ...rawProduct,
    name: canonicalName,
    displayName: rawProduct.displayName.trim(),
  };

  try {
    const q = await db();
    const existingRows = await q`select data from ats_products where owner_id=${owner}`;
    const existingMerged = mergeWithDefaultProducts(
      existingRows.map((r) => r.data as ProductObject)
    );
    const duplicate = findDuplicateProduct(existingMerged, product, product.name);
    if (duplicate) {
      return reply(
        {
          error: `A product matching "${duplicate.displayName}" already exists. Product names must be unique.`,
        },
        409
      );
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

  const canonicalDeleteName = resolveCanonicalProductName(parsed.data.name);
  if (
    DEFAULT_PRODUCT_NAMES.includes(parsed.data.name) ||
    DEFAULT_PRODUCT_NAMES.includes(canonicalDeleteName)
  ) {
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
