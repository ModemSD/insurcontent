import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { computeAeoMetrics } from '@/lib/aeo/metrics';
import { AeoProject, AeoPrompt, AeoResult, AeoRun } from '@/lib/aeo/types';

export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get('projectId');
  const requestedRunId = req.nextUrl.searchParams.get('runId');

  if (!projectId) {
    return NextResponse.json({ error: 'projectId is required' }, { status: 400 });
  }

  const [projectRes, promptsRes, runsRes] = await Promise.all([
    supabase.from('aeo_projects').select('*').eq('id', projectId).single(),
    supabase
      .from('aeo_prompts')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false }),
    supabase
      .from('aeo_runs')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  if (projectRes.error || !projectRes.data) {
    return NextResponse.json(
      { error: projectRes.error?.message || 'Проект не найден' },
      { status: 404 }
    );
  }

  const project = projectRes.data as AeoProject;
  const prompts = (promptsRes.data || []) as AeoPrompt[];
  const runs = (runsRes.data || []) as AeoRun[];

  const activeRun =
    (requestedRunId ? runs.find((r) => r.id === requestedRunId) : runs[0]) || null;

  let results: AeoResult[] = [];
  if (activeRun) {
    const { data: resData } = await supabase
      .from('aeo_results')
      .select('*')
      .eq('run_id', activeRun.id)
      .order('created_at', { ascending: true });
    results = (resData || []) as AeoResult[];
  }

  const metrics = activeRun ? computeAeoMetrics(project, results, prompts) : null;
  if (metrics && activeRun?.summary_metrics?.aiRecommendations) {
    metrics.aiRecommendations = activeRun.summary_metrics.aiRecommendations;
  }

  return NextResponse.json({
    project,
    prompts,
    runs,
    activeRun,
    results,
    metrics,
  });
}
