import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { computeAeoMetrics } from '@/lib/aeo/metrics';
import {
  AeoProject,
  AeoPrompt,
  AeoRecommendationPlan,
  AeoResult,
  AeoRun,
} from '@/lib/aeo/types';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const ADVISOR_MODEL = 'openai/gpt-6-luna-pro';

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'OPENROUTER_API_KEY не найден на сервере' },
      { status: 500 }
    );
  }

  let body: { projectId?: string; runId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body.projectId || !body.runId) {
    return NextResponse.json(
      { error: 'projectId и runId обязательны' },
      { status: 400 }
    );
  }

  const [projRes, runRes, promptsRes, resultsRes] = await Promise.all([
    supabase.from('aeo_projects').select('*').eq('id', body.projectId).single(),
    supabase.from('aeo_runs').select('*').eq('id', body.runId).single(),
    supabase.from('aeo_prompts').select('*').eq('project_id', body.projectId),
    supabase.from('aeo_results').select('*').eq('run_id', body.runId),
  ]);

  if (projRes.error || !projRes.data || runRes.error || !runRes.data) {
    return NextResponse.json(
      { error: 'Проект или прогон не найден' },
      { status: 404 }
    );
  }

  const project = projRes.data as AeoProject;
  const run = runRes.data as AeoRun;
  const prompts = (promptsRes.data || []) as AeoPrompt[];
  const results = (resultsRes.data || []) as AeoResult[];

  const metrics = computeAeoMetrics(project, results, prompts);
  if (metrics.successfulChecks === 0) {
    return NextResponse.json(
      { error: 'В этом прогоне нет успешных ответов для анализа' },
      { status: 400 }
    );
  }

  const snapshot = {
    brand: {
      name: project.brand_name,
      domain: project.brand_domain,
      industry: project.industry,
      market_geo: project.location,
      language: project.language,
    },
    kpis: {
      visibilityScore: metrics.visibilityScore,
      shareOfVoice: metrics.shareOfVoice,
      citationRate: metrics.citationRate,
      avgRank: metrics.avgRank,
      avgSentiment: metrics.avgSentiment,
    },
    competitorLeaderboard: metrics.competitorLeaderboard.slice(0, 8),
    engineBreakdown: metrics.engineBreakdown,
    topThirdPartyDomains: metrics.topDomains
      .filter((d) => d.category === 'third_party')
      .slice(0, 12)
      .map((d) => ({
        domain: d.domain,
        count: d.count,
        sampleUrls: d.sampleUrls.slice(0, 2),
      })),
    promptGaps: metrics.promptGaps.slice(0, 12).map((g) => ({
      prompt: g.promptText,
      topic: g.topic,
      winningCompetitors: g.winningCompetitors,
      citedDomains: g.topCitations.map((c) => c.domain),
    })),
    discoveredBrands: metrics.discoveredBrands.slice(0, 8),
  };

  const systemPrompt = `Ты — senior AEO / GEO (Answer Engine Optimization) стратег.
На основе реальных данных проверки видимости бренда в ChatGPT, Perplexity, Gemini и Claude составь КОНКРЕТНЫЙ, практичный план действий на русском языке.

Верни ТОЛЬКО валидный JSON строго по схеме:
{
  "executiveSummary": string,
  "quickWins": [
    {
      "title": string,
      "priority": "high" | "medium" | "low",
      "category": "content" | "citations" | "comparison" | "technical",
      "why": string,
      "action": string,
      "targetPrompts": string[],
      "targetDomains": string[]
    }
  ],
  "contentPlan": [ ...та же структура (3-5 конкретных страниц/статей для своего сайта)... ],
  "outreachTargets": [ ...та же структура (3-5 конкретных внешних площадок/каталогов/обзоров из topThirdPartyDomains)... ]
}

Правила:
- Никакой воды вроде «пишите качественный контент». Указывай конкретные домены из topThirdPartyDomains, конкретных конкурентов из лидерборда и конкретные запросы из promptGaps.
- В quickWins дай 3-4 самых быстрых действия с максимальным эффектом (например: страницы сравнения "Brand vs Competitor", размещение на конкретных цитируемых площадках, FAQ/таблицы цен, исправление просадки в конкретной нейронке).
- В contentPlan дай конкретные заголовки страниц/статей для домена бренда и что внутри должно быть, чтобы нейронки цитировали именно эту страницу.
- В outreachTargets укажи конкретные сторонние домены из данных, куда нужно попасть (обзоры, рейтинги, G2/Capterra/Reddit/отраслевые медиа).`;

  try {
    const res = await fetch(OPENROUTER_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://contentzavod.local',
        'X-Title': 'ContentZavod AEO Advisor',
      },
      body: JSON.stringify({
        model: ADVISOR_MODEL,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: JSON.stringify(snapshot) },
        ],
        temperature: 0.4,
        response_format: { type: 'json_object' },
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return NextResponse.json(
        { error: `OpenRouter HTTP ${res.status}: ${txt.slice(0, 200)}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as Record<string, unknown>;
    const choices = Array.isArray(data.choices) ? data.choices : [];
    const content =
      typeof (choices[0] as Record<string, Record<string, unknown>>)?.message?.content === 'string'
        ? ((choices[0] as Record<string, Record<string, unknown>>).message.content as string)
        : '{}';

    const parsed = JSON.parse(content) as Partial<AeoRecommendationPlan>;

    const plan: AeoRecommendationPlan = {
      generatedAt: new Date().toISOString(),
      executiveSummary: parsed.executiveSummary || '',
      quickWins: Array.isArray(parsed.quickWins) ? parsed.quickWins : [],
      contentPlan: Array.isArray(parsed.contentPlan) ? parsed.contentPlan : [],
      outreachTargets: Array.isArray(parsed.outreachTargets)
        ? parsed.outreachTargets
        : [],
    };

    // Persist inside run.summary_metrics so it's cached across page reloads
    const updatedSummary = {
      ...(run.summary_metrics || {}),
      aiRecommendations: plan,
    };

    await supabase
      .from('aeo_runs')
      .update({ summary_metrics: updatedSummary })
      .eq('id', run.id);

    return NextResponse.json({ recommendations: plan });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Ошибка генерации рекомендаций' },
      { status: 500 }
    );
  }
}
