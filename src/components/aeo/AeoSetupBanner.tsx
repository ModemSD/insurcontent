'use client';

import React, { useState } from 'react';
import { Database, Copy, Check, RefreshCw } from 'lucide-react';

const SQL_SETUP_SCRIPT = `CREATE TABLE IF NOT EXISTS public.aeo_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    brand_domain TEXT DEFAULT '',
    brand_aliases JSONB DEFAULT '[]'::jsonb,
    competitors JSONB DEFAULT '[]'::jsonb,
    industry TEXT DEFAULT '',
    language TEXT DEFAULT 'en',
    location TEXT DEFAULT 'US',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.aeo_prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    prompt_text TEXT NOT NULL,
    topic TEXT DEFAULT 'General',
    intent TEXT DEFAULT 'commercial',
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_aeo_prompts_project_id ON public.aeo_prompts(project_id);

CREATE TABLE IF NOT EXISTS public.aeo_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    engines JSONB DEFAULT '[]'::jsonb,
    status TEXT DEFAULT 'running',
    total_checks INTEGER DEFAULT 0,
    completed_checks INTEGER DEFAULT 0,
    summary_metrics JSONB DEFAULT '{}'::jsonb,
    total_cost_usd NUMERIC(10, 6) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_aeo_runs_project_created ON public.aeo_runs(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.aeo_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES public.aeo_runs(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    prompt_id UUID REFERENCES public.aeo_prompts(id) ON DELETE SET NULL,
    prompt_text TEXT NOT NULL,
    engine_id TEXT NOT NULL,
    model_slug TEXT NOT NULL,
    raw_answer TEXT DEFAULT '',
    citations JSONB DEFAULT '[]'::jsonb,
    brand_mentioned BOOLEAN DEFAULT FALSE,
    brand_cited BOOLEAN DEFAULT FALSE,
    brand_rank INTEGER,
    brand_sentiment INTEGER DEFAULT 0,
    brand_sentiment_label TEXT DEFAULT 'absent',
    brand_context TEXT DEFAULT '',
    competitor_mentions JSONB DEFAULT '[]'::jsonb,
    other_brands JSONB DEFAULT '[]'::jsonb,
    cost_usd NUMERIC(10, 6) DEFAULT 0,
    latency_ms INTEGER DEFAULT 0,
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_aeo_results_run_id ON public.aeo_results(run_id);
CREATE INDEX IF NOT EXISTS idx_aeo_results_project_id ON public.aeo_results(project_id);

ALTER TABLE public.aeo_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aeo_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aeo_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aeo_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to aeo_projects" ON public.aeo_projects;
DROP POLICY IF EXISTS "Allow all access to aeo_prompts" ON public.aeo_prompts;
DROP POLICY IF EXISTS "Allow all access to aeo_runs" ON public.aeo_runs;
DROP POLICY IF EXISTS "Allow all access to aeo_results" ON public.aeo_results;

CREATE POLICY "Allow all access to aeo_projects" ON public.aeo_projects FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to aeo_prompts" ON public.aeo_prompts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to aeo_runs" ON public.aeo_runs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all access to aeo_results" ON public.aeo_results FOR ALL USING (true) WITH CHECK (true);`;

export default function AeoSetupBanner({ onRetry }: { onRetry: () => void }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(SQL_SETUP_SCRIPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 flex-shrink-0">
          <Database className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-zinc-900">
            Один шаг до запуска: создай таблицы AEO в Supabase
          </h2>
          <p className="mt-1 text-xs text-zinc-500 leading-relaxed">
            Открой <strong>Supabase Dashboard → SQL Editor → New Query</strong>, вставь SQL ниже (он также сохранён в файле <code className="rounded bg-zinc-100 px-1 py-0.5 font-mono text-[11px]">supabase_aeo_schema.sql</code>) и нажми <strong>Run</strong>.
          </p>
        </div>
      </div>

      <div className="relative">
        <pre className="max-h-64 overflow-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 text-[11px] text-zinc-200 font-mono leading-relaxed">
          {SQL_SETUP_SCRIPT}
        </pre>
        <button
          onClick={handleCopy}
          className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20 backdrop-blur-xs cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              Скопировано
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Копировать SQL
            </>
          )}
        </button>
      </div>

      <div className="flex justify-end">
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Я выполнил SQL — проверить снова
        </button>
      </div>
    </div>
  );
}
