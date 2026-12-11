import type {KnowledgeArticle} from '../src/types/opsly.ts';

export function selectApprovedKnowledgeArticles(
  articles: KnowledgeArticle[],
  query: string,
  maxResults = 5,
): KnowledgeArticle[] {
  const now = Date.now();
  // STRICT SECURITY INVARIANT: Only approved, active, non-expired KB articles enter RAG context
  const approved = articles.filter((a) => {
    const status = a.status || 'approved';
    if (status !== 'approved') return false;
    if (a.expiresAt && new Date(a.expiresAt).getTime() < now) return false;
    return true;
  });

  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  if (tokens.length === 0) {
    return approved.slice(0, maxResults);
  }

  const scored = approved.map((art) => {
    const haystack =
      `${art.title} ${art.category} ${art.summary} ${art.content} ${(art.tags || []).join(' ')}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (art.title.toLowerCase().includes(token)) score += 4;
      if (art.category.toLowerCase().includes(token)) score += 3;
      if (haystack.includes(token)) score += 1;
    }
    return {art, score};
  });

  return scored
    .sort((a, b) => b.score - a.score || b.art.helpfulCount - a.art.helpfulCount)
    .slice(0, maxResults)
    .map((s) => s.art);
}
