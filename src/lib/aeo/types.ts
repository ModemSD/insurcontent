export type AeoEngineId = 'chatgpt' | 'perplexity' | 'gemini' | 'claude';

export interface AeoEngineConfig {
  id: AeoEngineId;
  label: string;
  provider: string;
  modelSlug: string;
  webSearchMode: 'native' | 'default' | 'builtin';
  accentClass: string;
  description: string;
}

export const AEO_ENGINES: Record<AeoEngineId, AeoEngineConfig> = {
  chatgpt: {
    id: 'chatgpt',
    label: 'ChatGPT',
    provider: 'OpenAI',
    modelSlug: 'openai/gpt-6-luna-pro',
    webSearchMode: 'default',
    accentClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'OpenAI GPT-6 Luna Pro с веб-поиском',
  },
  perplexity: {
    id: 'perplexity',
    label: 'Perplexity',
    provider: 'Perplexity',
    modelSlug: 'perplexity/sonar',
    webSearchMode: 'builtin',
    accentClass: 'bg-sky-50 text-sky-700 border-sky-200',
    description: 'Perplexity Sonar (встроенный поиск и цитаты)',
  },
  gemini: {
    id: 'gemini',
    label: 'Gemini',
    provider: 'Google',
    modelSlug: 'google/gemini-helium',
    webSearchMode: 'native',
    accentClass: 'bg-blue-50 text-blue-700 border-blue-200',
    description: 'Google Gemini + Google Search Grounding',
  },
  claude: {
    id: 'claude',
    label: 'Claude',
    provider: 'Anthropic',
    modelSlug: 'anthropic/claude-haiku-5.5',
    webSearchMode: 'default',
    accentClass: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'Anthropic Claude Haiku 5.5 с веб-поиском',
  },
};

export const AEO_ENGINE_LIST: AeoEngineConfig[] = Object.values(AEO_ENGINES);

export interface AeoModelOption {
  id: string;
  name: string;
  promptPricePerM: number;
  completionPricePerM: number;
}

export type AeoModelOverrides = Partial<Record<AeoEngineId, string>>;

export interface AeoLocationOption {
  code: string;
  label: string;
  countryName: string;
}

export const AEO_LOCATIONS: AeoLocationOption[] = [
  { code: 'US', label: '🇺🇸 США (US)', countryName: 'United States' },
  { code: 'GB', label: '🇬🇧 Великобритания (UK)', countryName: 'United Kingdom' },
  { code: 'CA', label: '🇨🇦 Канада (CA)', countryName: 'Canada' },
  { code: 'AU', label: '🇦🇺 Австралия (AU)', countryName: 'Australia' },
  { code: 'DE', label: '🇩🇪 Германия (DE)', countryName: 'Germany' },
  { code: 'AE', label: '🇦🇪 ОАЭ (AE)', countryName: 'United Arab Emirates' },
  { code: 'RU', label: '🇷🇺 Россия (RU)', countryName: 'Russia' },
  { code: 'KZ', label: '🇰🇿 Казахстан (KZ)', countryName: 'Kazakhstan' },
  { code: 'GLOBAL', label: '🌍 Глобальный рынок', countryName: 'Global' },
];

export interface AeoCompetitor {
  name: string;
  domain?: string;
  aliases?: string[];
}

export interface AeoProject {
  id: string;
  name: string;
  brand_name: string;
  brand_domain: string;
  brand_aliases: string[];
  competitors: AeoCompetitor[];
  industry: string;
  language: string;
  location: string;
  created_at: string;
  updated_at: string;
}

export interface AeoPrompt {
  id: string;
  project_id: string;
  prompt_text: string;
  topic: string;
  intent: 'informational' | 'commercial' | 'transactional' | 'navigational';
  is_active: boolean;
  created_at: string;
}

export interface AeoCitation {
  url: string;
  domain: string;
  title?: string;
  snippet?: string;
}

export interface AeoCompetitorMention {
  name: string;
  mentioned: boolean;
  cited: boolean;
  rank: number | null;
  sentiment: number;
}

export interface AeoResult {
  id: string;
  run_id: string;
  project_id: string;
  prompt_id: string | null;
  prompt_text: string;
  engine_id: AeoEngineId;
  model_slug: string;
  raw_answer: string;
  citations: AeoCitation[];
  brand_mentioned: boolean;
  brand_cited: boolean;
  brand_rank: number | null;
  brand_sentiment: number;
  brand_sentiment_label: 'positive' | 'neutral' | 'negative' | 'absent';
  brand_context: string;
  competitor_mentions: AeoCompetitorMention[];
  other_brands: string[];
  cost_usd: number;
  latency_ms: number;
  error: string | null;
  created_at: string;
}

export interface AeoCompetitorStat {
  name: string;
  domain?: string;
  isOwnBrand: boolean;
  mentions: number;
  totalChecks: number;
  visibilityRate: number; // 0-100
  shareOfVoice: number;   // 0-100
  citationRate: number;   // 0-100
  avgRank: number | null;
  avgSentiment: number | null; // -100..+100
}

export interface AeoEngineStat {
  engineId: AeoEngineId;
  label: string;
  totalChecks: number;
  brandMentions: number;
  visibilityRate: number;
  citationRate: number;
  avgRank: number | null;
  avgSentiment: number | null;
}

export interface AeoDomainCitationStat {
  domain: string;
  count: number;
  category: 'own' | 'competitor' | 'third_party';
  matchedCompetitor?: string;
  sampleUrls: { url: string; title?: string }[];
}

export interface AeoPromptGap {
  promptId: string | null;
  promptText: string;
  topic: string;
  enginesChecked: AeoEngineId[];
  winningCompetitors: string[];
  topCitations: AeoCitation[];
}

export interface AeoRecommendationItem {
  title: string;
  priority: 'high' | 'medium' | 'low';
  category: 'content' | 'citations' | 'comparison' | 'technical';
  why: string;
  action: string;
  targetPrompts?: string[];
  targetDomains?: string[];
}

export interface AeoRecommendationPlan {
  generatedAt: string;
  executiveSummary: string;
  quickWins: AeoRecommendationItem[];
  contentPlan: AeoRecommendationItem[];
  outreachTargets: AeoRecommendationItem[];
}

export interface AeoSummaryMetrics {
  totalChecks: number;
  successfulChecks: number;
  brandMentions: number;
  visibilityScore: number;      // % checks where brand is mentioned
  weightedVisibility: number;   // rank-weighted 0-100
  shareOfVoice: number;         // % of brand mentions among (brand + competitors)
  citationRate: number;         // % checks where brand domain is cited
  avgRank: number | null;
  avgSentiment: number | null;  // -100..+100
  competitorLeaderboard: AeoCompetitorStat[];
  engineBreakdown: AeoEngineStat[];
  topDomains: AeoDomainCitationStat[];
  promptGaps: AeoPromptGap[];
  discoveredBrands: { name: string; count: number }[];
  aiRecommendations?: AeoRecommendationPlan;
}

export interface AeoRun {
  id: string;
  project_id: string;
  engines: AeoEngineId[];
  status: 'running' | 'completed' | 'failed';
  total_checks: number;
  completed_checks: number;
  summary_metrics: Partial<AeoSummaryMetrics>;
  total_cost_usd: number;
  created_at: string;
  completed_at: string | null;
}
