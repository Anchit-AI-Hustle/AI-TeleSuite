import type { KnowledgeFile } from '@/types';

export interface KnowledgeChunk {
  id: string;
  docId: string;
  docName: string;
  product: string;
  category: string;
  persona?: string;
  chunkIndex: number;
  text: string;
  isOfficialLive: boolean;
}

export interface RetrieveOptions {
  product?: string;
  customerCohort?: string;
  topK?: number;
  maxChars?: number;
}

export interface BuildRagContextOptions {
  product: string;
  productDisplayName?: string;
  brandName?: string;
  customerCohort?: string;
  query?: string;
  maxChars?: number;
}

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'for', 'from',
  'have', 'how', 'i', 'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'our',
  'please', 'tell', 'that', 'the', 'this', 'to', 'us', 'was', 'we', 'what',
  'when', 'where', 'which', 'who', 'why', 'will', 'with', 'you', 'your',
  'hai', 'hain', 'ka', 'ke', 'ki', 'ko', 'kya', 'mein', 'se', 'toh', 'ye', 'woh',
]);

const SYNONYM_GROUPS: string[][] = [
  ['price', 'pricing', 'cost', 'rate', 'fee', 'fees', 'charge', 'charges', 'plan', 'plans', 'subscription', 'rupee', 'rupees', 'rs', 'inr', 'kitna', 'paise'],
  ['discount', 'offer', 'offers', 'deal', 'deals', 'coupon', 'promo', 'trial', 'free', 'saving', 'savings'],
  ['cancel', 'cancellation', 'refund', 'refunds', 'renew', 'renewal', 'autopay', 'billing', 'invoice'],
  ['login', 'signin', 'otp', 'password', 'account', 'access', 'error', 'issue', 'problem', 'support', 'help'],
  ['benefit', 'benefits', 'feature', 'features', 'include', 'includes', 'included', 'worth', 'value'],
  ['et', 'economic', 'prime', 'epaper', 'wealth', 'markets', 'stocks'],
  ['toi', 'times', 'plus', 'news'],
];

const SYNONYM_MAP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const word of group) {
    SYNONYM_MAP.set(word, group.filter((w) => w !== word));
  }
}

export function tokenizeForRag(text: string, expandSynonyms = false): string[] {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

  if (!expandSynonyms) return base;

  const expanded = new Set<string>(base);
  for (const token of base) {
    const syns = SYNONYM_MAP.get(token);
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
  }
  return Array.from(expanded);
}

function splitTextIntoChunks(text: string, chunkSize = 600, overlap = 100): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  const pushChunk = (value: string) => {
    const trimmed = value.trim();
    if (trimmed) chunks.push(trimmed);
  };

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if (p.length > chunkSize) {
      if (current) {
        pushChunk(current);
        current = '';
      }
      const lines = p.split(/\n/);
      let block = '';
      for (const line of lines) {
        if (!block) {
          block = line;
        } else if (block.length + 1 + line.length <= chunkSize) {
          block += '\n' + line;
        } else {
          pushChunk(block);
          const tail = overlap > 0 ? block.slice(-overlap) : '';
          block = tail ? `${tail}\n${line}`.slice(0, chunkSize) : line;
        }
      }
      if (block) pushChunk(block);
      continue;
    }

    if (!current) {
      current = p;
    } else if (current.length + 2 + p.length <= chunkSize) {
      current += '\n\n' + p;
    } else {
      pushChunk(current);
      const tail = overlap > 0 ? current.slice(-overlap).trim() : '';
      current = tail && tail.length + 2 + p.length <= chunkSize ? `${tail}\n\n${p}` : p;
    }
  }

  if (current) pushChunk(current);
  return chunks;
}

export function chunkKnowledgeFiles(
  files: readonly KnowledgeFile[],
  options: { chunkSize?: number; overlap?: number } = {}
): KnowledgeChunk[] {
  const chunkSize = options.chunkSize ?? 600;
  const overlap = options.overlap ?? 100;
  const chunks: KnowledgeChunk[] = [];

  for (const file of files) {
    const rawText = file.textContent?.trim();
    if (!rawText) continue;
    const isOfficialLive = file.category === 'Official Live Source' || file.id.startsWith('official-live:');
    const parts = splitTextIntoChunks(rawText, chunkSize, overlap);
    parts.forEach((part, idx) => {
      chunks.push({
        id: `${file.id}#${idx}`,
        docId: file.id,
        docName: file.name || 'Knowledge Entry',
        product: file.product || 'General',
        category: file.category || 'General',
        persona: file.persona,
        chunkIndex: idx,
        text: part,
        isOfficialLive,
      });
    });
  }

  return chunks;
}

function inferQueryCategories(queryTokens: readonly string[]): Set<string> {
  const intents = new Set<string>();
  const joined = queryTokens.join(' ');
  if (/\b(price|pricing|cost|plan|fee|charge|discount|offer|deal|rs|inr|rupee|subscription)\b/.test(joined)) {
    intents.add('Pricing');
    intents.add('Official Live Source');
  }
  if (/\b(expensive|costly|free|already|no time|busy|later|think|objection)\b/.test(joined)) {
    intents.add('Rebuttals');
  }
  if (/\b(login|otp|password|cancel|refund|error|bug|issue|account|help|how|support)\b/.test(joined)) {
    intents.add('Product Description');
    intents.add('Official Live Source');
  }
  if (/\b(benefit|feature|what|about|tell|explain|pitch|summary)\b/.test(joined)) {
    intents.add('Product Description');
    intents.add('Pitch');
  }
  return intents;
}

export function retrieveRelevantChunks(
  allChunks: readonly KnowledgeChunk[],
  query: string,
  options: RetrieveOptions = {}
): KnowledgeChunk[] {
  const { product, customerCohort, topK = 14, maxChars = 9000 } = options;
  if (allChunks.length === 0) return [];

  const productChunks = product
    ? allChunks.filter((c) => c.product === product || c.product === 'General')
    : [...allChunks];

  const pool = productChunks.length > 0 ? productChunks : [...allChunks];
  const queryTokens = tokenizeForRag(query, true);
  const exactTokens = tokenizeForRag(query, false);

  if (queryTokens.length === 0) {
    // No query tokens: return balanced chunks across categories/docs within maxChars
    const selected: KnowledgeChunk[] = [];
    let usedChars = 0;
    const seenDocs = new Set<string>();
    const prioritized = [...pool].sort((a, b) => {
      if (a.isOfficialLive !== b.isOfficialLive) return a.isOfficialLive ? -1 : 1;
      return a.chunkIndex - b.chunkIndex;
    });
    for (const chunk of prioritized) {
      if (seenDocs.has(chunk.docId) && selected.length < Math.min(pool.length, 6)) continue;
      if (usedChars + chunk.text.length > maxChars && selected.length > 0) break;
      selected.push(chunk);
      seenDocs.add(chunk.docId);
      usedChars += chunk.text.length;
      if (selected.length >= topK) break;
    }
    return selected;
  }

  // Build BM25 corpus stats
  const N = pool.length;
  const docFreq = new Map<string, number>();
  const tokenizedPool = pool.map((chunk) => {
    const tokens = tokenizeForRag(`${chunk.docName} ${chunk.category} ${chunk.persona || ''} ${chunk.text}`, false);
    const unique = new Set(tokens);
    for (const t of unique) {
      docFreq.set(t, (docFreq.get(t) ?? 0) + 1);
    }
    return tokens;
  });

  const avgDl = tokenizedPool.reduce((sum, t) => sum + t.length, 0) / Math.max(1, N);
  const k1 = 1.5;
  const b = 0.75;
  const intentCategories = inferQueryCategories(queryTokens);
  const cohortTokens = customerCohort ? tokenizeForRag(customerCohort, false) : [];
  const lowerQuery = query.toLowerCase().trim();

  const scored = pool.map((chunk, idx) => {
    const tokens = tokenizedPool[idx];
    const dl = tokens.length || 1;
    const tfMap = new Map<string, number>();
    for (const t of tokens) {
      tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
    }

    let score = 0;
    for (const qToken of queryTokens) {
      const tf = tfMap.get(qToken) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(qToken) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const weight = exactTokens.includes(qToken) ? 1.35 : 0.65;
      const bm25 = (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dl) / avgDl));
      score += bm25 * weight;
    }

    // Exact substring / phrase boost
    if (lowerQuery.length >= 4 && chunk.text.toLowerCase().includes(lowerQuery)) {
      score += 4.0;
    }

    // Product match boost over 'General'
    if (product && chunk.product === product) {
      score += 1.25;
    }

    // Official live source boost
    if (chunk.isOfficialLive) {
      score += 1.0;
    }

    // Category-intent alignment boost
    if (intentCategories.has(chunk.category)) {
      score += 1.5;
    }

    // Customer cohort alignment boost
    if (cohortTokens.length > 0 && chunk.persona) {
      const personaLower = chunk.persona.toLowerCase();
      if (cohortTokens.some((ct) => personaLower.includes(ct))) {
        score += 1.2;
      }
    }

    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score || a.chunk.chunkIndex - b.chunk.chunkIndex);

  const selected: KnowledgeChunk[] = [];
  const perDocCount = new Map<string, number>();
  let usedChars = 0;

  for (const item of scored) {
    if (selected.length >= topK) break;
    const docCount = perDocCount.get(item.chunk.docId) ?? 0;
    if (docCount >= 3 && scored.length > topK) continue;
    if (usedChars + item.chunk.text.length > maxChars && selected.length > 0) continue;

    selected.push(item.chunk);
    perDocCount.set(item.chunk.docId, docCount + 1);
    usedChars += item.chunk.text.length;
  }

  return selected;
}

export function buildRagKnowledgeContext(
  files: readonly KnowledgeFile[],
  options: BuildRagContextOptions
): string {
  const {
    product,
    productDisplayName,
    brandName,
    customerCohort,
    query = '',
    maxChars = 12000,
  } = options;

  const headerLines = [
    `--- START OF RAG KNOWLEDGE BASE CONTEXT FOR PRODUCT: ${productDisplayName || product} ---`,
    `Brand Name: ${brandName || 'Not provided'}`,
  ];
  if (customerCohort) {
    headerLines.push(`Target Customer Cohort: ${customerCohort}`);
  }
  headerLines.push('--------------------------------------------------');
  const header = headerLines.join('\n') + '\n\n';
  const footer = '\n--- END OF KNOWLEDGE BASE CONTEXT ---';
  const bodyBudget = Math.max(800, maxChars - header.length - footer.length);

  const chunks = chunkKnowledgeFiles(files);
  if (chunks.length === 0) {
    return `${header}No specific knowledge base files or text entries were found for this product. Never invent product facts, pricing, benefits or offers.${footer}`;
  }

  const retrieved = retrieveRelevantChunks(chunks, query, {
    product,
    customerCohort,
    topK: 16,
    maxChars: bodyBudget,
  });

  const body = retrieved
    .map(
      (chunk) =>
        `[Source: ${chunk.docName} | Category: ${chunk.category}${chunk.isOfficialLive ? ' | Official Live' : ''}]\n${chunk.text}`
    )
    .join('\n\n');

  return `${header}${body.slice(0, bodyBudget)}${footer}`;
}

export function selectRagContextFromString(
  rawKbContext: string,
  query: string,
  maxChars = 8000
): string {
  if (!rawKbContext || rawKbContext.length <= maxChars) {
    return rawKbContext;
  }

  const parts = rawKbContext
    .split(/\n(?=--- Item:|\[Source:)/)
    .map((p) => p.trim())
    .filter(Boolean);

  const syntheticFiles: KnowledgeFile[] = parts.map((part, idx) => {
    const firstLine = part.split('\n')[0] || '';
    return {
      id: `inline-${idx}`,
      name: firstLine.replace(/^---\s*Item:\s*|^\[Source:\s*|\]$/g, '').trim() || `Section ${idx + 1}`,
      type: 'text/plain',
      size: part.length,
      product: 'General',
      category: /pricing|price|plan/i.test(part)
        ? 'Pricing'
        : /rebuttal|objection/i.test(part)
          ? 'Rebuttals'
          : /official/i.test(part)
            ? 'Official Live Source'
            : 'Product Description',
      uploadDate: new Date().toISOString(),
      textContent: part,
      isTextEntry: true,
    };
  });

  const chunks = chunkKnowledgeFiles(syntheticFiles, { chunkSize: 650, overlap: 80 });
  const retrieved = retrieveRelevantChunks(chunks, query, {
    topK: 14,
    maxChars,
  });

  if (retrieved.length === 0) {
    return rawKbContext.slice(0, maxChars);
  }

  return retrieved.map((c) => c.text).join('\n\n').slice(0, maxChars);
}
