import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { AeoCompetitor } from '@/lib/aeo/types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
  if (typeof body.brand_name === 'string' && body.brand_name.trim()) {
    updates.brand_name = body.brand_name.trim();
  }
  if (typeof body.brand_domain === 'string') updates.brand_domain = body.brand_domain.trim();
  if (Array.isArray(body.brand_aliases)) {
    updates.brand_aliases = body.brand_aliases.map((a) => a.trim()).filter(Boolean);
  }
  if (Array.isArray(body.competitors)) {
    updates.competitors = body.competitors
      .filter((c) => c && typeof c.name === 'string' && c.name.trim())
      .map((c) => ({
        name: c.name.trim(),
        domain: (c.domain || '').trim(),
        aliases: Array.isArray(c.aliases)
          ? c.aliases.map((a) => a.trim()).filter(Boolean)
          : [],
      }));
  }
  if (typeof body.industry === 'string') updates.industry = body.industry.trim();
  if (typeof body.language === 'string') updates.language = body.language;
  if (typeof body.location === 'string') updates.location = body.location;

  const { data, error } = await supabase
    .from('aeo_projects')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ project: data });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { error } = await supabase.from('aeo_projects').delete().eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
