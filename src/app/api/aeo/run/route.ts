import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { evaluateAnswer, queryAnswerEngine } from '@/lib/aeo/openrouter';
import { computeAeoMetrics } from '@/lib/aeo/metrics';
import {
  AEO_ENGINES,
  AeoEngineId,
  AeoProject,
  AeoPrompt,
  AeoResult,
} from '@/lib/aeo/types';

export const maxDuration = 300;

async function runWithConcurrency<T>(
  tasks: (() => Promise<T>)[],
  limit: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let nextIndex = 0;

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= tasks.length) break;
      results[idx] = await tasks[idx]();
    }
  });

  await Promise.all(workers);
  return results;
}

export async function POST(req: NextRequest) {
  if (!process.env.OPENROUTER_API_KEY?.trim()) {
    return NextResponse.json(
      {
        error:
          'OPENROUTER_API_KEY не найден на сервере. Добавьте OPENROUTER_API_KEY в Vercel → Settings → Environment Variables (и сделайте Redeploy) или перезапустите локальный dev-сервер.',
      },
      { status: 500 }
    );
  }

  let body: {
    projectId?: string;
    engines?: AeoEngineId[];
    promptIds?: string[];
    modelOverrides?: Partial<Record<AeoEngineId, string>>;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const projectId = body.projectId;
  if (!projectId) {
    return NextResponse.json({ error: 'projectId is required' }, { status: 400 });
  }

  const requestedEngines = (
    Array.isArray(body.engines) && body.engines.length > 0
      ? body.engines
      : ['chatgpt', 'perplexity', 'gemini']
  ).filter((e): e is AeoEngineId => Boolean(AEO_ENGINES[e as AeoEngineId]));

  if (requestedEngines.length === 0) {
    return NextResponse.json(
      { error: 'Выберите хотя бы один движок' },
      { status: 400 }
    );
  }

  // 1. Load project
  const { data: projectData, error: projErr } = await supabase
    .from('aeo_projects')
    .select('*')
    .eq('id', projectId)
    .single();

  if (projErr || !projectData) {
    return NextResponse.json({ error: 'Проект не найден' }, { status: 404 });
  }
  const project = projectData as AeoProject;

  // 2. Load prompts
  let promptsQuery = supabase
    .from('aeo_prompts')
    .select('*')
    .eq('project_id', projectId)
    .eq('is_active', true);

  if (Array.isArray(body.promptIds) && body.promptIds.length > 0) {
    promptsQuery = promptsQuery.in('id', body.promptIds);
  }

  const { data: promptsData, error: promptsErr } = await promptsQuery;
  if (promptsErr) {
    return NextResponse.json({ error: promptsErr.message }, { status: 500 });
  }

  const prompts = (promptsData || []) as AeoPrompt[];
  if (prompts.length === 0) {
    return NextResponse.json(
      { error: 'Добавьте хотя бы один промпт для проверки' },
      { status: 400 }
    );
  }

  const totalChecks = prompts.length * requestedEngines.length;

  // 3. Create run record
  const { data: runData, error: runErr } = await supabase
    .from('aeo_runs')
    .insert({
      project_id: projectId,
      engines: requestedEngines,
      status: 'running',
      total_checks: totalChecks,
      completed_checks: 0,
      total_cost_usd: 0,
    })
    .select()
    .single();

  if (runErr || !runData) {
    return NextResponse.json(
      { error: runErr?.message || 'Не удалось создать прогон' },
      { status: 500 }
    );
  }

  const runId = runData.id as string;

  // 4. Build (prompt x engine) jobs
  const jobs: { prompt: AeoPrompt; engineId: AeoEngineId }[] = [];
  for (const prompt of prompts) {
    for (const engineId of requestedEngines) {
      jobs.push({ prompt, engineId });
    }
  }

  let completedChecks = 0;
  let totalCostUsd = 0;

  const savedResults = await runWithConcurrency(
    jobs.map(({ prompt, engineId }) => async () => {
      try {
        const queryRes = await queryAnswerEngine(engineId, prompt.prompt_text, {
          language: project.language,
          location: project.location,
          modelOverride: body.modelOverrides?.[engineId],
        });

        const evalRes = await evaluateAnswer({
          promptText: prompt.prompt_text,
          rawAnswer: queryRes.rawAnswer,
          citations: queryRes.citations,
          brandName: project.brand_name,
          brandDomain: project.brand_domain,
          brandAliases: project.brand_aliases || [],
          competitors: project.competitors || [],
        });

        const itemCost = (queryRes.costUsd || 0) + (evalRes.evalCostUsd || 0);
        totalCostUsd += itemCost;

        const row = {
          run_id: runId,
          project_id: projectId,
          prompt_id: prompt.id,
          prompt_text: prompt.prompt_text,
          engine_id: engineId,
          model_slug: queryRes.modelSlug,
          raw_answer: queryRes.rawAnswer,
          citations: queryRes.citations,
          brand_mentioned: evalRes.brand_mentioned,
          brand_cited: evalRes.brand_cited,
          brand_rank: evalRes.brand_rank,
          brand_sentiment: evalRes.brand_sentiment,
          brand_sentiment_label: evalRes.brand_sentiment_label,
          brand_context: evalRes.brand_context,
          competitor_mentions: evalRes.competitor_mentions,
          other_brands: evalRes.other_brands,
          cost_usd: itemCost,
          latency_ms: queryRes.latencyMs,
          error: null,
        };

        const { data: inserted } = await supabase
          .from('aeo_results')
          .insert(row)
          .select()
          .single();

        completedChecks++;
        return (inserted || row) as AeoResult;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unknown error';
        const row = {
          run_id: runId,
          project_id: projectId,
          prompt_id: prompt.id,
          prompt_text: prompt.prompt_text,
          engine_id: engineId,
          model_slug: AEO_ENGINES[engineId].modelSlug,
          raw_answer: '',
          citations: [],
          brand_mentioned: false,
          brand_cited: false,
          brand_rank: null,
          brand_sentiment: 0,
          brand_sentiment_label: 'absent' as const,
          brand_context: '',
          competitor_mentions: [],
          other_brands: [],
          cost_usd: 0,
          latency_ms: 0,
          error: errMsg,
        };

        const { data: inserted } = await supabase
          .from('aeo_results')
          .insert(row)
          .select()
          .single();

        completedChecks++;
        return (inserted || row) as AeoResult;
      }
    }),
    3
  );

  // 5. Compute summary metrics & finalize run
  const summaryMetrics = computeAeoMetrics(project, savedResults, prompts);
  const allFailed = savedResults.every((r) => Boolean(r.error));

  const { data: finalRun } = await supabase
    .from('aeo_runs')
    .update({
      status: allFailed ? 'failed' : 'completed',
      completed_checks: completedChecks,
      summary_metrics: summaryMetrics,
      total_cost_usd: Number(totalCostUsd.toFixed(6)),
      completed_at: new Date().toISOString(),
    })
    .eq('id', runId)
    .select()
    .single();

  return NextResponse.json({
    run: finalRun || runData,
    results: savedResults,
    metrics: summaryMetrics,
  });
}
