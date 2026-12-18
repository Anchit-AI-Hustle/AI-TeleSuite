"use client";

import type { KnowledgeFile, ProductObject } from '@/types';
import { DEFAULT_KNOWLEDGE_BASE } from '@/lib/knowledge-base/defaults';
import { SYSTEM_TRAINING_KB_ENTRIES } from '@/lib/knowledge-base/system-training-kb';
import { buildRagKnowledgeContext } from '@/lib/knowledge-base/rag';
import { resolveCanonicalProductName } from '@/lib/products/catalog';

interface BuildContextOptions {
  customerCohort?: string;
  maxLength?: number;
  query?: string;
}

/**
 * Normalizes and retrieves the most relevant product & system-training knowledge base
 * entries using the shared RAG engine so every AI surface (Pitch Generator, Voice Sales,
 * Voice Support, Engagement Studio, Creative Studio) shares one grounded source of truth.
 */
export function buildProductKnowledgeBaseContext(
  knowledgeBaseFiles: KnowledgeFile[],
  productObject: ProductObject,
  { customerCohort, maxLength = 30000, query }: BuildContextOptions = {}
): string {
  if (!productObject || !Array.isArray(knowledgeBaseFiles)) {
    return "No product or knowledge base provided.";
  }

  const canonicalProduct = resolveCanonicalProductName(productObject.name);
  const limit = Math.max(0, Math.floor(maxLength));
  const mergedMap = new Map<string, KnowledgeFile>();
  for (const entry of SYSTEM_TRAINING_KB_ENTRIES) {
    mergedMap.set(entry.id, entry);
  }
  for (const entry of DEFAULT_KNOWLEDGE_BASE) {
    mergedMap.set(entry.id, entry);
  }
  for (const entry of knowledgeBaseFiles) {
    if (entry && entry.id) {
      mergedMap.set(entry.id, {
        ...entry,
        product: entry.product ? resolveCanonicalProductName(entry.product) : entry.product,
      });
    }
  }
  const allFiles = Array.from(mergedMap.values());

  return buildRagKnowledgeContext(allFiles, {
    product: canonicalProduct,
    productDisplayName: productObject.displayName,
    brandName: productObject.brandName,
    customerCohort,
    query: query?.trim() || '',
    maxChars: limit,
  });
}
