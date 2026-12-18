import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KNOWLEDGE_BASE } from '../src/lib/knowledge-base/defaults.ts';
import { SYSTEM_TRAINING_KB_ENTRIES } from '../src/lib/knowledge-base/system-training-kb.ts';
import {
  buildRagKnowledgeContext,
  chunkKnowledgeFiles,
  retrieveRelevantChunks,
  selectRagContextFromString,
} from '../src/lib/knowledge-base/rag.ts';

test('SYSTEM_TRAINING_KB_ENTRIES includes all products and platform architecture/compliance rules', () => {
  const ids = new Set(SYSTEM_TRAINING_KB_ENTRIES.map((e) => e.id));
  assert.ok(ids.has('system-catalog:ET'));
  assert.ok(ids.has('system-catalog:TOI'));
  assert.ok(ids.has('system-catalog:timeshealth'));
  assert.ok(!ids.has('system-catalog:timeshealth-yoga'));
  assert.ok(ids.has('system-platform:modules'));
  assert.ok(ids.has('system-platform:compliance-and-grounding'));
});

test('RAG retrieves pricing and rebuttal passages for pricing/objection queries across large corpus', () => {
  const corpus = [...SYSTEM_TRAINING_KB_ENTRIES, ...DEFAULT_KNOWLEDGE_BASE];
  const chunks = chunkKnowledgeFiles(corpus, { chunkSize: 500, overlap: 80 });
  assert.ok(chunks.length >= corpus.length);

  const pricingHits = retrieveRelevantChunks(chunks, 'What are the 1 year and 3 year pricing plans?', {
    product: 'ET',
    maxChars: 3000,
  });
  assert.ok(pricingHits.length > 0);
  assert.ok(pricingHits.some((c) => /1-Year|3-Year|pricing|plan/i.test(c.text)));

  const complianceCtx = buildRagKnowledgeContext(corpus, {
    product: 'General',
    query: 'What is the IST calling window and consent rule?',
    maxChars: 3500,
  });
  assert.match(complianceCtx, /09:00.*21:00 IST/);
});

test('selectRagContextFromString preserves relevant sections instead of truncating blindly', () => {
  const filler = 'General intro paragraph. '.repeat(200);
  const target = '[Source: ET Pricing | Category: Pricing]\nET Prime 1-Year and 2-Year plans include Stock Reports Plus and ePaper.';
  const combined = `${filler}\n\n${target}`;
  const selected = selectRagContextFromString(combined, 'Stock Reports Plus pricing plan', 1200);
  assert.match(selected, /Stock Reports Plus/);
});
