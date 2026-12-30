-- ==============================================================================
-- СХЕМА БАЗЫ ДАННЫХ ДЛЯ AEO / AI VISIBILITY TRACKER (OPENROUTER)
-- Выполните этот скрипт в Supabase SQL Editor: Dashboard -> SQL Editor -> New Query
-- ==============================================================================

-- 1. Проекты (отслеживаемые бренды и их конкуренты)
CREATE TABLE IF NOT EXISTS public.aeo_projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    brand_domain TEXT DEFAULT '',
    brand_aliases JSONB DEFAULT '[]'::jsonb,
    competitors JSONB DEFAULT '[]'::jsonb,     -- [{ "name": "...", "domain": "...", "aliases": [] }]
    industry TEXT DEFAULT '',
    language TEXT DEFAULT 'en',
    location TEXT DEFAULT 'US',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Промпты (целевые запросы пользователей к нейронкам)
CREATE TABLE IF NOT EXISTS public.aeo_prompts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    prompt_text TEXT NOT NULL,
    topic TEXT DEFAULT 'General',
    intent TEXT DEFAULT 'commercial',          -- informational | commercial | transactional | navigational
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aeo_prompts_project_id ON public.aeo_prompts(project_id);

-- 3. Прогоны проверок (история запусков)
CREATE TABLE IF NOT EXISTS public.aeo_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    engines JSONB DEFAULT '[]'::jsonb,         -- ["chatgpt", "perplexity", "gemini", "claude"]
    status TEXT DEFAULT 'running',             -- running | completed | failed
    total_checks INTEGER DEFAULT 0,
    completed_checks INTEGER DEFAULT 0,
    summary_metrics JSONB DEFAULT '{}'::jsonb,
    total_cost_usd NUMERIC(10, 6) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_aeo_runs_project_created ON public.aeo_runs(project_id, created_at DESC);

-- 4. Результаты по каждому (промпт x движок)
CREATE TABLE IF NOT EXISTS public.aeo_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES public.aeo_runs(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES public.aeo_projects(id) ON DELETE CASCADE,
    prompt_id UUID REFERENCES public.aeo_prompts(id) ON DELETE SET NULL,
    prompt_text TEXT NOT NULL,
    engine_id TEXT NOT NULL,                   -- chatgpt | perplexity | gemini | claude
    model_slug TEXT NOT NULL,
    raw_answer TEXT DEFAULT '',
    citations JSONB DEFAULT '[]'::jsonb,       -- [{ "url": "...", "domain": "...", "title": "...", "snippet": "..." }]
    brand_mentioned BOOLEAN DEFAULT FALSE,
    brand_cited BOOLEAN DEFAULT FALSE,
    brand_rank INTEGER,                        -- 1-based позиция в рекомендациях (NULL если не в списке)
    brand_sentiment INTEGER DEFAULT 0,         -- от -100 до +100
    brand_sentiment_label TEXT DEFAULT 'absent', -- positive | neutral | negative | absent
    brand_context TEXT DEFAULT '',
    competitor_mentions JSONB DEFAULT '[]'::jsonb, -- [{ "name": "...", "mentioned": true, "cited": false, "rank": 1, "sentiment": 60 }]
    other_brands JSONB DEFAULT '[]'::jsonb,    -- другие бренды, найденные в ответе
    cost_usd NUMERIC(10, 6) DEFAULT 0,
    latency_ms INTEGER DEFAULT 0,
    error TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aeo_results_run_id ON public.aeo_results(run_id);
CREATE INDEX IF NOT EXISTS idx_aeo_results_project_id ON public.aeo_results(project_id);

-- Включаем RLS и открываем доступ (как в остальных таблицах проекта)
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
CREATE POLICY "Allow all access to aeo_results" ON public.aeo_results FOR ALL USING (true) WITH CHECK (true);
