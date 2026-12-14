import { currentWorkspaceId, getDb, plainAll } from './db.js';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'am', 'be', 'to', 'of', 'in', 'on', 'at', 'for',
  'with', 'and', 'or', 'do', 'does', 'did', 'can', 'could', 'you', 'your', 'my', 'me', 'we', 'our',
  'i', 'it', 'this', 'that', 'how', 'what', 'when', 'where', 'which', 'who', 'please', 'hi', 'hello',
  'kya', 'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'mein', 'aur', 'aap', 'hum', 'main', 'ji',
]);

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Split uploaded FAQ/price list text into meaningful searchable chunks
 * (blank-line paragraphs, Q/A pairs, or grouped bullet lines).
 */
export function chunkKnowledgeText(content) {
  const normalized = String(content || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks = [];
  for (const block of blocks) {
    if (block.length <= 420) {
      chunks.push(block);
      continue;
    }
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i += 3) {
      chunks.push(lines.slice(i, i + 3).join('\n'));
    }
  }
  return chunks;
}

/**
 * Pure-JS Okapi BM25 retrieval across all active knowledge docs for a niche (plus 'all').
 */
export function searchKnowledgeBase(niche, query, topK = 3) {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const docs = plainAll(
    getDb()
      .prepare("SELECT * FROM knowledge_docs WHERE workspace_id = ? AND niche IN (?, 'all') ORDER BY id DESC")
      .all(currentWorkspaceId(), niche)
  );
  if (docs.length === 0) return [];

  const corpus = [];
  for (const doc of docs) {
    const chunks = chunkKnowledgeText(doc.content);
    for (const chunk of chunks) {
      const tokens = tokenize(`${doc.title} ${chunk}`);
      if (tokens.length > 0) {
        corpus.push({ doc_id: doc.id, doc_code: doc.doc_code, title: doc.title, niche: doc.niche, chunk, tokens });
      }
    }
  }
  if (corpus.length === 0) return [];

  const N = corpus.length;
  const avgdl = corpus.reduce((acc, c) => acc + c.tokens.length, 0) / N;
  const k1 = 1.5;
  const b = 0.75;

  // Document frequency per query token
  const df = new Map();
  for (const qt of new Set(queryTokens)) {
    let count = 0;
    for (const item of corpus) {
      if (item.tokens.includes(qt)) count++;
    }
    df.set(qt, count);
  }

  const scored = [];
  for (const item of corpus) {
    const tfMap = new Map();
    for (const tok of item.tokens) {
      tfMap.set(tok, (tfMap.get(tok) || 0) + 1);
    }

    let score = 0;
    let matchedTerms = 0;
    for (const qt of queryTokens) {
      const tf = tfMap.get(qt) || 0;
      if (tf === 0) continue;
      matchedTerms++;
      const nq = df.get(qt) || 0;
      const idf = Math.log((N - nq + 0.5) / (nq + 0.5) + 1);
      const denom = tf + k1 * (1 - b + b * (item.tokens.length / avgdl));
      score += idf * ((tf * (k1 + 1)) / denom);
    }

    if (score > 0 && matchedTerms > 0) {
      // Slight boost for niche-specific doc over global 'all'
      const nicheBoost = item.niche === niche ? 1.15 : 1.0;
      scored.push({
        doc_id: item.doc_id,
        doc_code: item.doc_code,
        title: item.title,
        niche: item.niche,
        snippet: item.chunk,
        score: Math.round(score * nicheBoost * 100) / 100,
        matched_terms: matchedTerms,
      });
    }
  }

  scored.sort((a, bItem) => bItem.score - a.score);
  return scored.slice(0, topK);
}
