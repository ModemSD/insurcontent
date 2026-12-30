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

interface BatchJobInput {
  promptId: string | null;
  promptText: string;
  engineId: AeoEngineId;
  existingResultId?: string;
}

async function runSingleCheck(params: {
  runId: string;
  project: AeoProject;
  promptId: string | null;
  promptText: string;
  engineId: AeoEngineId;
  existingResultId?: string;
  modelOverride?: string;
}): Promise<{ result: AeoResult; costUsd: number }> {
  const {
    runId,
    project,
    promptId,
    promptText,
    engineId,
    existingResultId,
    modelOverride,
  } = params;
  try {
    const queryRes = await queryAnswerEngine(engineId, promptText, {
      language: project.language,
      location: project.location,
      modelOverride,
    });

    const evalRes = await evaluateAnswer({
      promptText,
      rawAnswer: queryRes.rawAnswer,
      citations: queryRes.citations,
      brandName: project.brand_name,
      brandDomain: project.brand_domain,
      brandAliases: project.brand_aliases || [],
      competitors: project.competitors || [],
    });

    const itemCost = (queryRes.costUsd || 0) + (evalRes.evalCostUsd || 0);

    const row = {
      run_id: runId,
      project_id: project.id,
      prompt_id: promptId,
      prompt_text: promptText,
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

    const { data: saved } = existingResultId
      ? await supabase
          .from('aeo_results')
          .update(row)
          .eq('id', existingResultId)
          .select()
          .single()
      : await supabase.from('aeo_results').insert(row).select().single();

    return { result: (saved || row) as AeoResult, costUsd: itemCost };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    const row = {
      run_id: runId,
      project_id: project.id,
      prompt_id: promptId,
      prompt_text: promptText,
      engine_id: engineId,
      model_slug: modelOverride || AEO_ENGINES[engineId].modelSlug,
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

    const { data: saved } = existingResultId
      ? await supabase
          .from('aeo_results')
          .update(row)
          .eq('id', existingResultId)
          .select()
          .single()
      : await supabase.from('aeo_results').insert(row).select().single();

    return { result: (saved || row) as AeoResult, costUsd: 0 };
  }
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
    action?: 'start' | 'batch' | 'finalize';
    projectId?: string;
    runId?: string;
    engines?: AeoEngineId[];
    promptIds?: string[];
    jobs?: BatchJobInput[];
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

  // ACTION 1: START RUN
  if (body.action === 'start') {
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

    let promptsQuery = supabase
      .from('aeo_prompts')
      .select('id, prompt_text')
      .eq('project_id', projectId)
      .eq('is_active', true);

    if (Array.isArray(body.promptIds) && body.promptIds.length > 0) {
      promptsQuery = promptsQuery.in('id', body.promptIds);
    }

    const { data: promptsData, error: promptsErr } = await promptsQuery;
    if (promptsErr) {
      return NextResponse.json({ error: promptsErr.message }, { status: 500 });
    }

    const prompts = (promptsData || []) as { id: string; prompt_text: string }[];
    if (prompts.length === 0) {
      return NextResponse.json(
        { error: 'Добавьте хотя бы один промпт для проверки' },
        { status: 400 }
      );
    }

    const jobs: BatchJobInput[] = [];
    for (const p of prompts) {
      for (const engineId of requestedEngines) {
        jobs.push({ promptId: p.id, promptText: p.prompt_text, engineId });
      }
    }

    const { data: runData, error: runErr } = await supabase
      .from('aeo_runs')
      .insert({
        project_id: projectId,
        engines: requestedEngines,
        status: 'running',
        total_checks: jobs.length,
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

    return NextResponse.json({ run: runData, jobs });
  }

  // ACTION 2: EXECUTE A PARALLEL BATCH OF CHECKS
  if (body.action === 'batch') {
    const runId = body.runId;
    const jobs = Array.isArray(body.jobs) ? body.jobs : [];
    if (!runId || jobs.length === 0) {
      return NextResponse.json(
        { error: 'runId and jobs are required' },
        { status: 400 }
      );
    }

    const { data: projectData, error: projErr } = await supabase
      .from('aeo_projects')
      .select('*')
      .eq('id', projectId)
      .single();

    if (projErr || !projectData) {
      return NextResponse.json({ error: 'Проект не найден' }, { status: 404 });
    }
    const project = projectData as AeoProject;

    const outcomes = await Promise.all(
      jobs.map((job) =>
        runSingleCheck({
          runId,
          project,
          promptId: job.promptId,
          promptText: job.promptText,
          engineId: job.engineId,
          existingResultId: job.existingResultId,
          modelOverride: body.modelOverrides?.[job.engineId],
        })
      )
    );

    const batchCost = outcomes.reduce((acc, o) => acc + o.costUsd, 0);
    const batchErrors = outcomes.filter((o) => Boolean(o.result.error)).length;

    return NextResponse.json({
      completedInBatch: outcomes.length,
      errorsInBatch: batchErrors,
      batchCostUsd: Number(batchCost.toFixed(6)),
    });
  }

  // ACTION 3: FINALIZE RUN & COMPUTE SUMMARY METRICS
  if (body.action === 'finalize') {
    const runId = body.runId;
    if (!runId) {
      return NextResponse.json({ error: 'runId is required' }, { status: 400 });
    }

    const [projRes, promptsRes, resultsRes] = await Promise.all([
      supabase.from('aeo_projects').select('*').eq('id', projectId).single(),
      supabase.from('aeo_prompts').select('*').eq('project_id', projectId),
      supabase.from('aeo_results').select('*').eq('run_id', runId),
    ]);

    if (projRes.error || !projRes.data) {
      return NextResponse.json({ error: 'Проект не найден' }, { status: 404 });
    }

    const project = projRes.data as AeoProject;
    const prompts = (promptsRes.data || []) as AeoPrompt[];
    const savedResults = (resultsRes.data || []) as AeoResult[];

    const summaryMetrics = computeAeoMetrics(project, savedResults, prompts);
    const totalCostUsd = savedResults.reduce(
      (sum, r) => sum + Number(r.cost_usd || 0),
      0
    );
    const allFailed =
      savedResults.length > 0 && savedResults.every((r) => Boolean(r.error));

    const { data: finalRun } = await supabase
      .from('aeo_runs')
      .update({
        status: allFailed ? 'failed' : 'completed',
        completed_checks: savedResults.length,
        summary_metrics: summaryMetrics,
        total_cost_usd: Number(totalCostUsd.toFixed(6)),
        completed_at: new Date().toISOString(),
      })
      .eq('id', runId)
      .select()
      .single();

    return NextResponse.json({
      run: finalRun,
      metrics: summaryMetrics,
    });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
