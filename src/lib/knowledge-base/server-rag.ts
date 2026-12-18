import type { KnowledgeFile } from '@/types';
import { DEFAULT_KNOWLEDGE_BASE } from '@/lib/knowledge-base/defaults';
import { SYSTEM_TRAINING_KB_ENTRIES } from '@/lib/knowledge-base/system-training-kb';
import { buildRagKnowledgeContext } from '@/lib/knowledge-base/rag';
import { DEFAULT_PRODUCTS, resolveCanonicalProductName } from '@/lib/products/catalog';
import { LIVE_KB_PREFIX } from '@/lib/product-sources';
import { getCrmDb } from '@/lib/crm/db';

interface ServerRagParams {
  userId?: string | null;
  product: string;
  productDisplayName?: string;
  brandName?: string;
  customerCohort?: string;
  query: string;
  maxChars?: number;
}

export async function loadServerKnowledgeCorpus(userId?: string | null): Promise<KnowledgeFile[]> {
  const map = new Map<string, KnowledgeFile>();

  for (const entry of SYSTEM_TRAINING_KB_ENTRIES) {
    map.set(entry.id, entry);
  }
  for (const entry of DEFAULT_KNOWLEDGE_BASE) {
    map.set(entry.id, entry);
  }

  try {
    const q = await getCrmDb();
    if (userId) {
      const userRows = (await q`
        select id, name, type, size, product, persona, category, upload_date, text_content, is_text_entry
        from ats_knowledge_base
        where owner_id = ${userId}::uuid
        order by upload_date desc
      `) as Array<Record<string, unknown>>;

      for (const r of userRows) {
        const id = String(r.id);
        map.set(id, {
          id,
          name: String(r.name || 'Knowledge Entry'),
          type: String(r.type || 'text/plain'),
          size: Number(r.size || 0),
          product: resolveCanonicalProductName(String(r.product || 'General')),
          persona: r.persona ? String(r.persona) : undefined,
          category: String(r.category || 'General'),
          uploadDate: r.upload_date ? new Date(String(r.upload_date)).toISOString() : new Date().toISOString(),
          textContent: r.text_content ? String(r.text_content) : undefined,
          isTextEntry: Boolean(r.is_text_entry),
        });
      }
    }

    const liveRows = (await q`
      select product, source_url, content, fetched_at
      from ats_public_product_knowledge
    `.catch(() => [])) as Array<Record<string, unknown>>;

    for (const r of liveRows) {
      const product = resolveCanonicalProductName(String(r.product || 'General'));
      const source = String(r.source_url || '');
      const content = String(r.content || '');
      if (!source || !content) continue;
      const id = `${LIVE_KB_PREFIX}${product}:${source}`;
      let pathname = source;
      try {
        pathname = new URL(source).pathname;
      } catch {
        // Keep raw source string
      }
      map.set(id, {
        id,
        name: `Official source — ${pathname}`,
        type: 'text/plain',
        size: content.length,
        product,
        category: 'Official Live Source',
        uploadDate: r.fetched_at ? new Date(String(r.fetched_at)).toISOString() : new Date().toISOString(),
        textContent: `SOURCE: ${source}\n${content}`,
        isTextEntry: true,
      });
    }
  } catch {
    // Gracefully fall back to static system + default KB corpus when DB is unavailable
  }

  return Array.from(map.values());
}

export async function retrieveServerRagContext({
  userId,
  product,
  productDisplayName,
  brandName,
  customerCohort,
  query,
  maxChars = 10000,
}: ServerRagParams): Promise<string> {
  const corpus = await loadServerKnowledgeCorpus(userId);
  const productInfo = DEFAULT_PRODUCTS.find((p) => p.name === product);
  return buildRagKnowledgeContext(corpus, {
    product,
    productDisplayName: productDisplayName || productInfo?.displayName || product,
    brandName: brandName || productInfo?.brandName,
    customerCohort,
    query,
    maxChars,
  });
}
