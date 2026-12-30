import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generatePromptsForBrand } from '@/lib/aeo/openrouter';
import { AeoProject } from '@/lib/aeo/types';

export async function GET(req: NextRequest) {
  const projectId = req.nextUrl.searchParams.get('projectId');
  if (!projectId) {
    return NextResponse.json({ error: 'projectId is required' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('aeo_prompts')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ prompts: data || [] });
}

export async function POST(req: NextRequest) {
  let body: {
    projectId?: string;
    action?: 'create' | 'bulk' | 'generate';
    prompt_text?: string;
    topic?: string;
    intent?: string;
    prompts?: { prompt_text: string; topic?: string; intent?: string }[];
    count?: number;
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

  // AI prompt generator
  if (body.action === 'generate') {
    const { data: project, error: projErr } = await supabase
      .from('aeo_projects')
      .select('*')
      .eq('id', projectId)
      .single();

    if (projErr || !project) {
      return NextResponse.json({ error: 'Проект не найден' }, { status: 404 });
    }

    const p = project as AeoProject;
    try {
      const generated = await generatePromptsForBrand({
        brandName: p.brand_name,
        brandDomain: p.brand_domain,
        industry: p.industry,
        competitors: p.competitors,
        language: p.language,
        location: p.location,
        count: body.count || 8,
      });

      if (generated.length === 0) {
        return NextResponse.json({ prompts: [] });
      }

      const rows = generated.map((g) => ({
        project_id: projectId,
        prompt_text: g.prompt_text,
        topic: g.topic,
        intent: g.intent,
        is_active: true,
      }));

      const { data: inserted, error: insErr } = await supabase
        .from('aeo_prompts')
        .insert(rows)
        .select();

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }

      return NextResponse.json({ prompts: inserted || [] }, { status: 201 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Ошибка генерации промптов' },
        { status: 500 }
      );
    }
  }

  // Bulk insert
  if (body.action === 'bulk' && Array.isArray(body.prompts)) {
    const rows = body.prompts
      .map((item) => ({
        project_id: projectId,
        prompt_text: String(item.prompt_text || '').trim(),
        topic: String(item.topic || 'General').trim() || 'General',
        intent: item.intent || 'commercial',
        is_active: true,
      }))
      .filter((r) => r.prompt_text.length > 0);

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Нет валидных промптов' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('aeo_prompts')
      .insert(rows)
      .select();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ prompts: data || [] }, { status: 201 });
  }

  // Single insert
  const prompt_text = (body.prompt_text || '').trim();
  if (!prompt_text) {
    return NextResponse.json({ error: 'Введите текст запроса' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('aeo_prompts')
    .insert({
      project_id: projectId,
      prompt_text,
      topic: (body.topic || 'General').trim() || 'General',
      intent: body.intent || 'commercial',
      is_active: true,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ prompt: data }, { status: 201 });
}
