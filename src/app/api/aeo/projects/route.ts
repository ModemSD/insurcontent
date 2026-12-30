import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { AeoCompetitor } from '@/lib/aeo/types';

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('aeo_projects'))
  );
}

export async function GET() {
  const { data: projects, error } = await supabase
    .from('aeo_projects')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json({ projects: [], setupRequired: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ projects: projects || [], setupRequired: false });
}

export async function POST(req: NextRequest) {
  let body: {
    name?: string;
    brand_name?: string;
    brand_domain?: string;
    brand_aliases?: string[];
    competitors?: AeoCompetitor[];
    industry?: string;
    language?: string;
    location?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const brand_name = (body.brand_name || body.name || '').trim();
  const name = (body.name || brand_name).trim();

  if (!brand_name) {
    return NextResponse.json(
      { error: 'Укажите название бренда' },
      { status: 400 }
    );
  }

  const competitors = Array.isArray(body.competitors)
    ? body.competitors
        .filter((c) => c && typeof c.name === 'string' && c.name.trim())
        .map((c) => ({
          name: c.name.trim(),
          domain: (c.domain || '').trim(),
          aliases: Array.isArray(c.aliases)
            ? c.aliases.map((a) => a.trim()).filter(Boolean)
            : [],
        }))
    : [];

  const brand_aliases = Array.isArray(body.brand_aliases)
    ? body.brand_aliases.map((a) => a.trim()).filter(Boolean)
    : [];

  const { data, error } = await supabase
    .from('aeo_projects')
    .insert({
      name,
      brand_name,
      brand_domain: (body.brand_domain || '').trim(),
      brand_aliases,
      competitors,
      industry: (body.industry || '').trim(),
      language: body.language || 'en',
      location: body.location || 'US',
    })
    .select()
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return NextResponse.json(
        {
          error: 'Таблицы AEO ещё не созданы в Supabase. Выполните supabase_aeo_schema.sql.',
          setupRequired: true,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ project: data }, { status: 201 });
}
