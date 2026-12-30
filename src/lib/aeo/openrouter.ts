import {
  AEO_ENGINES,
  AEO_LOCATIONS,
  AeoCitation,
  AeoCompetitor,
  AeoCompetitorMention,
  AeoEngineId,
} from './types';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
// Separate model bucket from ChatGPT default (gpt-6-luna-pro) to avoid competing for the same 20 RPM limit
const EVALUATOR_MODEL = 'openai/gpt-5.6-luna';

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchOpenRouterWithRetry(
  apiKey: string,
  title: string,
  payload: Record<string, unknown>,
  maxAttempts = 3
): Promise<Response> {
  let lastRes: Response | null = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://contentzavod.local',
        'X-Title': title,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok || (res.status !== 429 && res.status < 500)) {
      return res;
    }

    lastRes = res;
    if (attempt < maxAttempts) {
      const retryAfterSec = Number(res.headers.get('retry-after') || 0);
      const backoffMs =
        retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 20000)
          : attempt === 1
          ? 4000
          : 10000;
      await sleep(backoffMs);
    }
  }
  return lastRes!;
}

function getOpenRouterApiKey(): string {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'Не найден OPENROUTER_API_KEY в .env.local. Добавьте ключ OpenRouter и перезапустите сервер.'
    );
  }
  return key;
}

export function normalizeDomain(input: string): string {
  if (!input) return '';
  try {
    const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
    const url = new URL(withProtocol);
    return url.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return input
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split('/')[0]
      .trim()
      .toLowerCase();
  }
}

function extractCitationsFromResponse(
  rawAnswer: string,
  message: Record<string, unknown>,
  rootData: Record<string, unknown>
): AeoCitation[] {
  const byUrl = new Map<string, AeoCitation>();

  const addCitation = (urlRaw: unknown, title?: unknown, snippet?: unknown) => {
    if (typeof urlRaw !== 'string' || !urlRaw.startsWith('http')) return;
    const cleanUrl = urlRaw.trim().replace(/[),.;]+$/, '');
    const domain = normalizeDomain(cleanUrl);
    if (!domain) return;
    if (!byUrl.has(cleanUrl)) {
      byUrl.set(cleanUrl, {
        url: cleanUrl,
        domain,
        title: typeof title === 'string' && title.trim() ? title.trim() : undefined,
        snippet:
          typeof snippet === 'string' && snippet.trim()
            ? snippet.trim().slice(0, 300)
            : undefined,
      });
    }
  };

  // 1. OpenRouter standardized annotations (url_citation)
  const annotations = Array.isArray(message?.annotations) ? message.annotations : [];
  for (const ann of annotations) {
    if (ann && typeof ann === 'object') {
      const a = ann as Record<string, unknown>;
      if (a.type === 'url_citation' && a.url_citation && typeof a.url_citation === 'object') {
        const uc = a.url_citation as Record<string, unknown>;
        addCitation(uc.url, uc.title, uc.content);
      } else if (typeof a.url === 'string') {
        addCitation(a.url, a.title, a.content);
      }
    }
  }

  // 2. Perplexity / provider top-level citations array
  const topCitations = Array.isArray(rootData?.citations) ? rootData.citations : [];
  for (const c of topCitations) {
    if (typeof c === 'string') {
      addCitation(c);
    } else if (c && typeof c === 'object') {
      const obj = c as Record<string, unknown>;
      addCitation(obj.url, obj.title, obj.snippet);
    }
  }

  // 3. Markdown links in answer text as fallback
  const mdLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdLinkRegex.exec(rawAnswer)) !== null) {
    addCitation(match[2], match[1]);
  }

  return Array.from(byUrl.values());
}

function textMatchesAnyTerm(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  return terms
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2)
    .some((term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^a-zа-яё0-9])${escaped}([^a-zа-яё0-9]|$)`, 'i');
      return regex.test(lower);
    });
}

function citationsMatchDomain(citations: AeoCitation[], domainRaw?: string): boolean {
  const target = normalizeDomain(domainRaw || '');
  if (!target) return false;
  return citations.some(
    (c) => c.domain === target || c.domain.endsWith(`.${target}`)
  );
}

export interface EngineQueryResult {
  rawAnswer: string;
  citations: AeoCitation[];
  modelSlug: string;
  costUsd: number;
  latencyMs: number;
}

export async function queryAnswerEngine(
  engineId: AeoEngineId,
  promptText: string,
  options?: { language?: string; location?: string; modelOverride?: string }
): Promise<EngineQueryResult> {
  const apiKey = getOpenRouterApiKey();
  const engine = AEO_ENGINES[engineId];
  const activeModelSlug = options?.modelOverride?.trim() || engine.modelSlug;
  const startedAt = Date.now();

  const locationCode = (options?.location || 'US').toUpperCase();
  const locationInfo = AEO_LOCATIONS.find((l) => l.code === locationCode);
  const countryName = locationInfo?.countryName || locationCode;
  const geoHint =
    locationCode && locationCode !== 'GLOBAL'
      ? ` The user is located in ${countryName} (${locationCode}); prioritize companies, pricing, and solutions available in that market.`
      : '';

  const langHint =
    options?.language === 'ru'
      ? `Answer in Russian. Be concise, objective, and list specific products/companies with reasons.${geoHint}`
      : `Answer naturally as an AI search assistant. Recommend specific companies/products with brief reasoning and sources.${geoHint}`;

  const payload: Record<string, unknown> = {
    model: activeModelSlug,
    messages: [
      { role: 'system', content: langHint },
      { role: 'user', content: promptText },
    ],
    temperature: 0.3,
    max_tokens: 1400,
  };

  if (engine.webSearchMode === 'native') {
    payload.plugins = [{ id: 'web', engine: 'native', max_results: 5 }];
  } else if (engine.webSearchMode === 'default') {
    payload.plugins = [{ id: 'web', max_results: 5 }];
  }

  if (locationCode && locationCode !== 'GLOBAL' && locationCode.length === 2) {
    payload.web_search_options = {
      user_location: {
        type: 'approximate',
        approximate: {
          country: locationCode,
        },
      },
    };
  }

  const res = await fetchOpenRouterWithRetry(
    apiKey,
    'ContentZavod AEO Tracker',
    payload,
    3
  );

  const latencyMs = Date.now() - startedAt;

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenRouter (${engine.label}) HTTP ${res.status}: ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const firstChoice = (choices[0] || {}) as Record<string, unknown>;
  const message = (firstChoice.message || {}) as Record<string, unknown>;
  const rawAnswer = typeof message.content === 'string' ? message.content : '';
  const citations = extractCitationsFromResponse(rawAnswer, message, data);

  const usage = (data.usage || {}) as Record<string, unknown>;
  const costUsd = typeof usage.cost === 'number' ? usage.cost : 0;

  return {
    rawAnswer,
    citations,
    modelSlug: typeof data.model === 'string' ? data.model : activeModelSlug,
    costUsd,
    latencyMs,
  };
}

export interface AnswerEvaluation {
  brand_mentioned: boolean;
  brand_cited: boolean;
  brand_rank: number | null;
  brand_sentiment: number;
  brand_sentiment_label: 'positive' | 'neutral' | 'negative' | 'absent';
  brand_context: string;
  competitor_mentions: AeoCompetitorMention[];
  other_brands: string[];
  evalCostUsd: number;
}

export async function evaluateAnswer(params: {
  promptText: string;
  rawAnswer: string;
  citations: AeoCitation[];
  brandName: string;
  brandDomain?: string;
  brandAliases?: string[];
  competitors: AeoCompetitor[];
}): Promise<AnswerEvaluation> {
  const apiKey = getOpenRouterApiKey();
  const {
    promptText,
    rawAnswer,
    citations,
    brandName,
    brandDomain,
    brandAliases = [],
    competitors,
  } = params;

  const brandTerms = [brandName, ...brandAliases, ...(brandDomain ? [brandDomain] : [])].filter(
    Boolean
  );
  const deterministicBrandMention = textMatchesAnyTerm(rawAnswer, brandTerms);
  const deterministicBrandCited =
    citationsMatchDomain(citations, brandDomain) ||
    (brandDomain ? rawAnswer.toLowerCase().includes(normalizeDomain(brandDomain)) : false);

  const competitorSummary = competitors.map((c) => ({
    name: c.name,
    domain: c.domain || '',
    aliases: c.aliases || [],
  }));

  const systemPrompt = `You are an expert AEO (Answer Engine Optimization) analyst.
Analyze the AI search response below and return ONLY valid JSON matching this exact schema:
{
  "brand_mentioned": boolean,
  "brand_rank": number | null,
  "brand_sentiment": number,
  "brand_sentiment_label": "positive" | "neutral" | "negative" | "absent",
  "brand_context": string,
  "competitors": [
    {
      "name": string,
      "mentioned": boolean,
      "rank": number | null,
      "sentiment": number
    }
  ],
  "other_brands": string[]
}

Rules:
- "brand_rank" / "rank": 1-based ordinal position in which the brand/product is recommended or listed in the answer (1 = first recommendation, 2 = second, etc.). Use null if not mentioned.
- "brand_sentiment" / "sentiment": integer from -100 (very negative) to +100 (very positive). 0 if neutral or absent.
- "brand_sentiment_label": "absent" if not mentioned, "positive" if sentiment >= 20, "negative" if sentiment <= -20, otherwise "neutral".
- "brand_context": 1 concise sentence (in Russian) explaining how the target brand was described, or why it wasn't mentioned.
- "competitors": include an entry for EVERY tracked competitor provided, keeping exact "name".
- "other_brands": up to 8 notable competing software/company/brand names mentioned in the answer that are NOT the target brand and NOT in the tracked competitors list.`;

  const userPayload = JSON.stringify({
    prompt: promptText,
    target_brand: {
      name: brandName,
      domain: brandDomain || '',
      aliases: brandAliases,
    },
    tracked_competitors: competitorSummary,
    ai_answer: rawAnswer.slice(0, 8000),
  });

  let evalCostUsd = 0;

  try {
    const res = await fetchOpenRouterWithRetry(
      apiKey,
      'ContentZavod AEO Evaluator',
      {
        model: EVALUATOR_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPayload },
        ],
        temperature: 0,
        response_format: { type: 'json_object' },
      },
      3
    );

    if (!res.ok) {
      throw new Error(`Evaluator HTTP ${res.status}`);
    }

    const data = (await res.json()) as Record<string, unknown>;
    const usage = (data.usage || {}) as Record<string, unknown>;
    evalCostUsd = typeof usage.cost === 'number' ? usage.cost : 0;

    const choices = Array.isArray(data.choices) ? data.choices : [];
    const content =
      typeof (choices[0] as Record<string, Record<string, unknown>>)?.message?.content === 'string'
        ? ((choices[0] as Record<string, Record<string, unknown>>).message.content as string)
        : '{}';

    const parsed = JSON.parse(content) as Record<string, unknown>;

    const brandMentioned = Boolean(parsed.brand_mentioned) || deterministicBrandMention;
    const brandSentiment = brandMentioned
      ? Math.max(-100, Math.min(100, Math.round(Number(parsed.brand_sentiment) || 0)))
      : 0;

    let label: 'positive' | 'neutral' | 'negative' | 'absent' = 'absent';
    if (brandMentioned) {
      if (brandSentiment >= 20) label = 'positive';
      else if (brandSentiment <= -20) label = 'negative';
      else label = 'neutral';
    }

    const parsedCompetitors = Array.isArray(parsed.competitors) ? parsed.competitors : [];
    const compMap = new Map<string, Record<string, unknown>>();
    for (const c of parsedCompetitors) {
      if (c && typeof c === 'object' && typeof (c as Record<string, unknown>).name === 'string') {
        compMap.set(((c as Record<string, unknown>).name as string).toLowerCase(), c as Record<string, unknown>);
      }
    }

    const competitor_mentions: AeoCompetitorMention[] = competitors.map((comp) => {
      const llmComp = compMap.get(comp.name.toLowerCase());
      const terms = [comp.name, ...(comp.aliases || []), ...(comp.domain ? [comp.domain] : [])];
      const mentioned = Boolean(llmComp?.mentioned) || textMatchesAnyTerm(rawAnswer, terms);
      const cited =
        citationsMatchDomain(citations, comp.domain) ||
        (comp.domain ? rawAnswer.toLowerCase().includes(normalizeDomain(comp.domain)) : false);
      const rank =
        mentioned && typeof llmComp?.rank === 'number' && llmComp.rank > 0
          ? Math.round(llmComp.rank)
          : null;
      const sentiment = mentioned
        ? Math.max(-100, Math.min(100, Math.round(Number(llmComp?.sentiment) || 0)))
        : 0;

      return {
        name: comp.name,
        mentioned,
        cited,
        rank,
        sentiment,
      };
    });

    const trackedLower = new Set(
      [brandName, ...brandAliases, ...competitors.map((c) => c.name)].map((s) =>
        s.trim().toLowerCase()
      )
    );
    const other_brands = Array.isArray(parsed.other_brands)
      ? parsed.other_brands
          .filter((b): b is string => typeof b === 'string' && b.trim().length > 1)
          .map((b) => b.trim())
          .filter((b) => !trackedLower.has(b.toLowerCase()))
          .slice(0, 8)
      : [];

    return {
      brand_mentioned: brandMentioned,
      brand_cited: deterministicBrandCited,
      brand_rank:
        brandMentioned && typeof parsed.brand_rank === 'number' && parsed.brand_rank > 0
          ? Math.round(parsed.brand_rank)
          : null,
      brand_sentiment: brandSentiment,
      brand_sentiment_label: label,
      brand_context: typeof parsed.brand_context === 'string' ? parsed.brand_context : '',
      competitor_mentions,
      other_brands,
      evalCostUsd,
    };
  } catch {
    // Graceful deterministic fallback if evaluator LLM fails
    const competitor_mentions: AeoCompetitorMention[] = competitors.map((comp) => {
      const terms = [comp.name, ...(comp.aliases || []), ...(comp.domain ? [comp.domain] : [])];
      const mentioned = textMatchesAnyTerm(rawAnswer, terms);
      const cited = citationsMatchDomain(citations, comp.domain);
      return {
        name: comp.name,
        mentioned,
        cited,
        rank: null,
        sentiment: 0,
      };
    });

    return {
      brand_mentioned: deterministicBrandMention,
      brand_cited: deterministicBrandCited,
      brand_rank: null,
      brand_sentiment: 0,
      brand_sentiment_label: deterministicBrandMention ? 'neutral' : 'absent',
      brand_context: deterministicBrandMention
        ? 'Бренд найден по текстовому совпадению.'
        : 'Бренд не упомянут в ответе.',
      competitor_mentions,
      other_brands: [],
      evalCostUsd,
    };
  }
}

export async function generatePromptsForBrand(params: {
  brandName: string;
  brandDomain?: string;
  industry?: string;
  competitors?: AeoCompetitor[];
  language?: string;
  location?: string;
  count?: number;
}): Promise<{ prompt_text: string; topic: string; intent: 'informational' | 'commercial' | 'transactional' | 'navigational' }[]> {
  const apiKey = getOpenRouterApiKey();
  const count = params.count || 8;
  const lang = params.language === 'ru' ? 'Russian' : 'English';

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://contentzavod.local',
      'X-Title': 'ContentZavod AEO Prompt Generator',
    },
    body: JSON.stringify({
      model: EVALUATOR_MODEL,
      messages: [
        {
          role: 'system',
          content: `You generate realistic buyer prompts that potential customers type into ChatGPT, Perplexity, or Gemini when researching solutions in a given industry.
Return ONLY valid JSON: { "prompts": [{ "prompt_text": string, "topic": string, "intent": "informational" | "commercial" | "transactional" | "navigational" }] }.
Mix unbranded discovery queries (like "best ... software for ..."), use-case queries, and 1-2 comparison/alternative queries involving the competitors. Do NOT mention the target brand in unbranded discovery prompts! Write prompts in ${lang}.`,
        },
        {
          role: 'user',
          content: JSON.stringify({
            brand_name: params.brandName,
            brand_domain: params.brandDomain || '',
            industry: params.industry || 'B2B SaaS',
            target_market_geo: params.location || 'US',
            competitors: (params.competitors || []).map((c) => c.name),
            count,
          }),
        },
      ],
      temperature: 0.7,
      response_format: { type: 'json_object' },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ошибка генерации промптов: HTTP ${res.status} ${errText.slice(0, 200)}`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const content =
    typeof (choices[0] as Record<string, Record<string, unknown>>)?.message?.content === 'string'
      ? ((choices[0] as Record<string, Record<string, unknown>>).message.content as string)
      : '{"prompts":[]}';

  const parsed = JSON.parse(content) as { prompts?: unknown[] };
  if (!Array.isArray(parsed.prompts)) return [];

  return parsed.prompts
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p) => {
      const intentRaw = String(p.intent || 'commercial');
      const intent = (
        ['informational', 'commercial', 'transactional', 'navigational'].includes(intentRaw)
          ? intentRaw
          : 'commercial'
      ) as 'informational' | 'commercial' | 'transactional' | 'navigational';
      return {
        prompt_text: String(p.prompt_text || '').trim(),
        topic: String(p.topic || 'General').trim(),
        intent,
      };
    })
    .filter((p) => p.prompt_text.length > 5);
}
