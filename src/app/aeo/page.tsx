'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Radar,
  Plus,
  Play,
  Loader2,
  Sparkles,
  Trash2,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Link2,
  AlertCircle,
  Target,
  BarChart3,
  Globe,
  Settings,
  MessageSquare,
  TrendingUp,
  Save,
  RefreshCw,
  Cpu,
  Lightbulb,
} from 'lucide-react';
import {
  AEO_ENGINE_LIST,
  AEO_ENGINES,
  AEO_LOCATIONS,
  AeoCompetitor,
  AeoEngineId,
  AeoModelOption,
  AeoModelOverrides,
  AeoProject,
  AeoPrompt,
  AeoRecommendationItem,
  AeoRecommendationPlan,
  AeoResult,
  AeoRun,
  AeoSummaryMetrics,
} from '@/lib/aeo/types';
import AeoProjectModal from '@/components/aeo/AeoProjectModal';
import AeoResultModal from '@/components/aeo/AeoResultModal';
import AeoSetupBanner from '@/components/aeo/AeoSetupBanner';
import AeoTrendChart from '@/components/aeo/AeoTrendChart';

type TabId = 'overview' | 'prompts' | 'gaps' | 'citations' | 'recommendations' | 'settings';

export default function AeoPage() {
  const [setupRequired, setSetupRequired] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [projects, setProjects] = useState<AeoProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);

  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [project, setProject] = useState<AeoProject | null>(null);
  const [prompts, setPrompts] = useState<AeoPrompt[]>([]);
  const [runs, setRuns] = useState<AeoRun[]>([]);
  const [activeRun, setActiveRun] = useState<AeoRun | null>(null);
  const [results, setResults] = useState<AeoResult[]>([]);
  const [metrics, setMetrics] = useState<AeoSummaryMetrics | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [selectedEngines, setSelectedEngines] = useState<AeoEngineId[]>([
    'chatgpt',
    'perplexity',
    'gemini',
  ]);
  const [runningCheck, setRunningCheck] = useState(false);
  const [runMode, setRunMode] = useState<'full' | 'retry' | null>(null);
  const [runProgress, setRunProgress] = useState<{
    done: number;
    total: number;
    errors?: number;
  } | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Prompts state
  const [newPromptText, setNewPromptText] = useState('');
  const [newPromptTopic, setNewPromptTopic] = useState('General');
  const [addingPrompt, setAddingPrompt] = useState(false);
  const [generatingPrompts, setGeneratingPrompts] = useState(false);
  const [generatingRecs, setGeneratingRecs] = useState(false);

  // Result modal
  const [inspectedResult, setInspectedResult] = useState<AeoResult | null>(null);

  // Settings form state
  const [editBrandName, setEditBrandName] = useState('');
  const [editBrandDomain, setEditBrandDomain] = useState('');
  const [editAliases, setEditAliases] = useState('');
  const [editIndustry, setEditIndustry] = useState('');
  const [editLanguage, setEditLanguage] = useState('en');
  const [editLocation, setEditLocation] = useState('US');
  const [editCompetitors, setEditCompetitors] = useState<AeoCompetitor[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // Live OpenRouter models selector
  const [modelsByEngine, setModelsByEngine] = useState<
    Record<AeoEngineId, AeoModelOption[]>
  >({
    chatgpt: [],
    perplexity: [],
    gemini: [],
    claude: [],
  });
  const [loadingModels, setLoadingModels] = useState(false);
  const [engineModels, setEngineModels] = useState<AeoModelOverrides>({
    chatgpt: AEO_ENGINES.chatgpt.modelSlug,
    perplexity: AEO_ENGINES.perplexity.modelSlug,
    gemini: AEO_ENGINES.gemini.modelSlug,
    claude: AEO_ENGINES.claude.modelSlug,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    setError(null);
    try {
      const res = await fetch('/api/aeo/projects');
      const data = await res.json();
      if (data.setupRequired) {
        setSetupRequired(true);
        setProjects([]);
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки проектов');
      setSetupRequired(false);
      const list = (data.projects || []) as AeoProject[];
      setProjects(list);
      if (list.length > 0 && !activeProjectId) {
        setActiveProjectId(list[0].id);
      } else if (list.length === 0) {
        setActiveProjectId('');
        setProject(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки');
    } finally {
      setLoadingProjects(false);
    }
  }, [activeProjectId]);

  const loadDashboard = useCallback(async (projId: string, runId?: string) => {
    if (!projId) return;
    setLoadingDashboard(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ projectId: projId });
      if (runId) qs.set('runId', runId);
      const res = await fetch(`/api/aeo/dashboard?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка загрузки данных AEO');

      setProject(data.project);
      setPrompts(data.prompts || []);
      setRuns(data.runs || []);
      setActiveRun(data.activeRun || null);
      setResults(data.results || []);
      setMetrics(data.metrics || null);

      if (data.project) {
        const p = data.project as AeoProject;
        setEditBrandName(p.brand_name || '');
        setEditBrandDomain(p.brand_domain || '');
        setEditAliases((p.brand_aliases || []).join(', '));
        setEditIndustry(p.industry || '');
        setEditLanguage(p.language || 'en');
        setEditLocation(p.location || 'US');
        setEditCompetitors(
          Array.isArray(p.competitors) && p.competitors.length > 0
            ? p.competitors
            : [{ name: '', domain: '' }]
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки дашборда');
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  const loadModelsCatalog = useCallback(async () => {
    setLoadingModels(true);
    try {
      const res = await fetch('/api/aeo/models');
      const data = await res.json();
      if (res.ok && data.modelsByEngine) {
        setModelsByEngine(data.modelsByEngine);
      }
    } catch {
      // ignore
    } finally {
      setLoadingModels(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
    loadModelsCatalog();
    try {
      const saved = localStorage.getItem('aeo_engine_models_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as AeoModelOverrides;
        setEngineModels((prev) => ({ ...prev, ...parsed }));
      }
    } catch {
      // ignore
    }
  }, [loadProjects, loadModelsCatalog]);

  const updateEngineModel = (engineId: AeoEngineId, modelId: string) => {
    setEngineModels((prev) => {
      const next = { ...prev, [engineId]: modelId };
      try {
        localStorage.setItem('aeo_engine_models_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const applyModelPreset = (preset: 'fast' | 'flagship') => {
    const next: AeoModelOverrides =
      preset === 'fast'
        ? {
            chatgpt: 'openai/gpt-6-luna-pro',
            perplexity: 'perplexity/sonar',
            gemini: 'google/gemini-helium',
            claude: 'anthropic/claude-haiku-5.5',
          }
        : {
            chatgpt: 'openai/gpt-6.3-astra',
            perplexity: 'perplexity/sonar-pro-search',
            gemini: 'google/gemini-4-neon',
            claude: 'anthropic/claude-sonnet-5.6',
          };
    setEngineModels(next);
    try {
      localStorage.setItem('aeo_engine_models_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(
      preset === 'fast'
        ? 'Применён пресет: Быстрые / Эконом'
        : 'Применён пресет: Флагманы (топ-модели)'
    );
  };

  useEffect(() => {
    if (activeProjectId) {
      loadDashboard(activeProjectId);
    }
  }, [activeProjectId, loadDashboard]);

  useEffect(() => {
    if (!runningCheck) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [runningCheck]);

  const toggleEngine = (id: AeoEngineId) => {
    setSelectedEngines((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((e) => e !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleRunCheck = async () => {
    if (!project || prompts.length === 0) return;
    setRunningCheck(true);
    setRunMode('full');
    setRunProgress(null);
    setError(null);
    try {
      // 1. Create run & get full jobs list
      const startRes = await fetch('/api/aeo/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'start',
          projectId: project.id,
          engines: selectedEngines,
        }),
      });
      const startData = await startRes.json();
      if (!startRes.ok) {
        throw new Error(startData.error || 'Ошибка старта проверки');
      }

      const runId = startData.run.id as string;
      const jobs = (startData.jobs || []) as {
        promptId: string;
        promptText: string;
        engineId: AeoEngineId;
      }[];

      setRunProgress({ done: 0, total: jobs.length });

      // 2. Execute in batches of 4 (1 prompt across engines -> stays under 20 RPM new-account limit & updates progress every ~10s)
      const BATCH_SIZE = 4;
      let done = 0;
      for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
        const chunk = jobs.slice(i, i + BATCH_SIZE);
        const batchRes = await fetch('/api/aeo/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'batch',
            projectId: project.id,
            runId,
            jobs: chunk,
            modelOverrides: engineModels,
          }),
        });
        const batchData = await batchRes.json();
        if (!batchRes.ok) {
          throw new Error(batchData.error || 'Ошибка выполнения батча');
        }
        done += batchData.completedInBatch || chunk.length;
        setRunProgress({ done: Math.min(done, jobs.length), total: jobs.length });
      }

      // 3. Finalize run & compute summary metrics
      const finRes = await fetch('/api/aeo/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'finalize',
          projectId: project.id,
          runId,
        }),
      });
      const finData = await finRes.json();
      if (!finRes.ok) {
        throw new Error(finData.error || 'Ошибка финализации прогона');
      }

      await loadDashboard(project.id, runId);
      showToast(`Проверка завершена: ${jobs.length} ответов проанализировано`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка запуска проверки');
    } finally {
      setRunningCheck(false);
      setRunMode(null);
      setRunProgress(null);
    }
  };

  const parsedPromptLines = useMemo(
    () =>
      newPromptText
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
        .filter((line) => line.length > 0),
    [newPromptText]
  );

  const handleRetryFailed = async () => {
    if (!project || !activeRun) return;
    const failedResults = results.filter((r) => Boolean(r.error));
    if (failedResults.length === 0) return;

    setRunningCheck(true);
    setRunMode('retry');
    setRunProgress({ done: 0, total: failedResults.length, errors: 0 });
    setError(null);

    try {
      const jobs = failedResults.map((r) => ({
        promptId: r.prompt_id,
        promptText: r.prompt_text,
        engineId: r.engine_id,
        existingResultId: r.id,
      }));

      // Batch of 2 + pacing so new-account 20 RPM limit is respected without re-triggering 429
      const BATCH_SIZE = 2;
      let done = 0;
      let batchErrorsTotal = 0;
      for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
        const chunk = jobs.slice(i, i + BATCH_SIZE);
        const batchRes = await fetch('/api/aeo/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'batch',
            projectId: project.id,
            runId: activeRun.id,
            jobs: chunk,
            modelOverrides: engineModels,
          }),
        });
        const batchData = await batchRes.json();
        if (!batchRes.ok) {
          throw new Error(batchData.error || 'Ошибка повтора батча');
        }
        done += batchData.completedInBatch || chunk.length;
        batchErrorsTotal += batchData.errorsInBatch || 0;
        setRunProgress({
          done: Math.min(done, jobs.length),
          total: jobs.length,
          errors: batchErrorsTotal,
        });

        if (i + BATCH_SIZE < jobs.length) {
          const waitMs = (batchData.errorsInBatch || 0) > 0 ? 6000 : 2500;
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }

      const finRes = await fetch('/api/aeo/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'finalize',
          projectId: project.id,
          runId: activeRun.id,
        }),
      });
      if (!finRes.ok) {
        const finData = await finRes.json().catch(() => ({}));
        throw new Error(finData.error || 'Ошибка финализации');
      }

      await loadDashboard(project.id, activeRun.id);
      showToast(
        `Повтор завершён: успешно ${jobs.length - batchErrorsTotal} из ${jobs.length}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка повтора');
    } finally {
      setRunningCheck(false);
      setRunMode(null);
      setRunProgress(null);
    }
  };

  const handleAddPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || parsedPromptLines.length === 0) return;
    setAddingPrompt(true);
    setError(null);
    try {
      const topic = newPromptTopic.trim() || 'General';
      const isBulk = parsedPromptLines.length > 1;
      const res = await fetch('/api/aeo/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isBulk
            ? {
                projectId: project.id,
                action: 'bulk',
                prompts: parsedPromptLines.map((prompt_text) => ({
                  prompt_text,
                  topic,
                })),
              }
            : {
                projectId: project.id,
                prompt_text: parsedPromptLines[0],
                topic,
              }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось добавить промпт');
      const created: AeoPrompt[] = isBulk
        ? data.prompts || []
        : data.prompt
        ? [data.prompt]
        : [];
      setPrompts((prev) => [...created, ...prev]);
      setNewPromptText('');
      if (created.length > 1) {
        showToast(`Добавлено ${created.length} промптов`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка добавления промпта');
    } finally {
      setAddingPrompt(false);
    }
  };

  const handleGeneratePrompts = async () => {
    if (!project) return;
    setGeneratingPrompts(true);
    setError(null);
    try {
      const res = await fetch('/api/aeo/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          action: 'generate',
          count: 8,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка генерации промптов');
      const created = (data.prompts || []) as AeoPrompt[];
      setPrompts((prev) => [...created, ...prev]);
      showToast(`Сгенерировано ${created.length} целевых промптов`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации промптов');
    } finally {
      setGeneratingPrompts(false);
    }
  };

  const handleGenerateRecommendations = async () => {
    if (!project || !activeRun) return;
    setGeneratingRecs(true);
    setError(null);
    try {
      const res = await fetch('/api/aeo/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId: project.id,
          runId: activeRun.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка генерации советов');
      const plan = data.recommendations as AeoRecommendationPlan;
      setMetrics((prev) => (prev ? { ...prev, aiRecommendations: plan } : prev));
      setRuns((prev) =>
        prev.map((r) =>
          r.id === activeRun.id
            ? {
                ...r,
                summary_metrics: {
                  ...(r.summary_metrics || {}),
                  aiRecommendations: plan,
                },
              }
            : r
        )
      );
      showToast('AI-план по улучшению AEO сгенерирован и сохранён');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка генерации советов');
    } finally {
      setGeneratingRecs(false);
    }
  };

  const handleDeletePrompt = async (promptId: string) => {
    try {
      const res = await fetch(`/api/aeo/prompts/${promptId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Не удалось удалить промпт');
      setPrompts((prev) => prev.filter((p) => p.id !== promptId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  const handleQuickAddCompetitor = async (compName: string) => {
    if (!project) return;
    const exists = (project.competitors || []).some(
      (c) => c.name.toLowerCase() === compName.toLowerCase()
    );
    if (exists) {
      showToast(`${compName} уже есть в списке конкурентов`);
      return;
    }

    const updatedCompetitors = [
      ...(project.competitors || []),
      { name: compName, domain: '', aliases: [] },
    ];

    try {
      const res = await fetch(`/api/aeo/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ competitors: updatedCompetitors }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка обновления конкурентов');
      setProject(data.project);
      setEditCompetitors(updatedCompetitors);
      showToast(`${compName} добавлен в конкуренты (учтётся со следующего прогона)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка обновления');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSavingSettings(true);
    setError(null);
    try {
      const cleanAliases = editAliases
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanCompetitors = editCompetitors
        .map((c) => ({
          name: c.name.trim(),
          domain: (c.domain || '').trim(),
          aliases: c.aliases || [],
        }))
        .filter((c) => c.name.length > 0);

      const res = await fetch(`/api/aeo/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editBrandName.trim(),
          brand_name: editBrandName.trim(),
          brand_domain: editBrandDomain.trim(),
          brand_aliases: cleanAliases,
          industry: editIndustry.trim(),
          language: editLanguage,
          location: editLocation,
          competitors: cleanCompetitors,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Ошибка сохранения');
      setProject(data.project);
      setProjects((prev) =>
        prev.map((p) => (p.id === data.project.id ? data.project : p))
      );
      showToast('Настройки проекта сохранены');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    if (!confirm(`Удалить проект "${project.brand_name}" и всю историю проверок?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/aeo/projects/${project.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Не удалось удалить проект');
      const remaining = projects.filter((p) => p.id !== project.id);
      setProjects(remaining);
      setActiveProjectId(remaining[0]?.id || '');
      if (remaining.length === 0) {
        setProject(null);
        setPrompts([]);
        setRuns([]);
        setResults([]);
        setMetrics(null);
      }
      showToast('Проект удалён');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка удаления');
    }
  };

  // Matrix lookup: promptId -> engineId -> AeoResult
  const resultMatrix = useMemo(() => {
    const map = new Map<string, Map<AeoEngineId, AeoResult>>();
    for (const r of results) {
      const key = r.prompt_id || r.prompt_text;
      if (!map.has(key)) map.set(key, new Map());
      map.get(key)!.set(r.engine_id, r);
    }
    return map;
  }, [results]);

  const activeEnginesInRun: AeoEngineId[] = useMemo(() => {
    if (activeRun && Array.isArray(activeRun.engines) && activeRun.engines.length > 0) {
      return activeRun.engines;
    }
    return selectedEngines;
  }, [activeRun, selectedEngines]);

  return (
    <div className="min-h-screen bg-[#f8fafc] px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Top Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-500/20">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black tracking-tight text-zinc-950">
                  AEO Visibility Tracker
                </h1>
                <span className="rounded-md bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                  OpenRouter Multi-LLM
                </span>
              </div>
              <p className="text-xs text-zinc-500">
                Мониторинг упоминаний бренда, конкурентов и цитирований в ChatGPT, Perplexity, Gemini и Claude
              </p>
            </div>
          </div>

          {!setupRequired && (
            <div className="flex flex-wrap items-center gap-2">
              {projects.length > 0 && (
                <select
                  value={activeProjectId}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-bold text-zinc-800 shadow-xs focus:border-indigo-500 focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.brand_name} {p.brand_domain ? `(${p.brand_domain})` : ''}
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() => setShowNewProjectModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-bold text-zinc-700 hover:bg-zinc-50 shadow-xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Новый проект
              </button>
            </div>
          )}
        </div>

        {/* Active background run banner (e.g. after page reload) */}
        {!runningCheck && activeRun?.status === 'running' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-amber-600 flex-shrink-0" />
              <span>
                Прогон выполняется в фоне: сохранено {results.length} из{' '}
                {activeRun.total_checks} ответов. Можно обновить данные, чтобы увидеть новые.
              </span>
            </div>
            <button
              type="button"
              onClick={() => project && loadDashboard(project.id, activeRun.id)}
              className="rounded-lg bg-amber-200/70 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-300 cursor-pointer"
            >
              Обновить прогресс
            </button>
          </div>
        )}

        {/* Toast / Error */}
        {toast && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
            <button
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Loading / Setup / Empty Project */}
        {loadingProjects ? (
          <div className="flex items-center justify-center py-20 text-zinc-400 gap-2 text-sm">
            <Loader2 className="h-5 w-5 animate-spin" />
            Загрузка AEO-проектов...
          </div>
        ) : setupRequired ? (
          <AeoSetupBanner onRetry={loadProjects} />
        ) : !project ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <Radar className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900">
                Создай первый AEO-проект
              </h2>
              <p className="mt-1 text-xs text-zinc-500 max-w-md mx-auto">
                Укажи название бренда, домен и конкурентов — потом добавь или сгенерируй промпты и запусти проверку по нейронкам.
              </p>
            </div>
            <button
              onClick={() => setShowNewProjectModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Создать проект
            </button>
          </div>
        ) : (
          <>
            {/* Run Control Bar */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                  Движки:
                </span>
                {AEO_ENGINE_LIST.map((eng) => {
                  const active = selectedEngines.includes(eng.id);
                  const currentSlug = engineModels[eng.id] || eng.modelSlug;
                  return (
                    <button
                      key={eng.id}
                      onClick={() => toggleEngine(eng.id)}
                      title={`Модель: ${currentSlug}`}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? eng.accentClass
                          : 'border-zinc-200 bg-zinc-50 text-zinc-400 hover:text-zinc-600'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          active ? 'bg-current' : 'bg-zinc-300'
                        }`}
                      />
                      <span>{eng.label}</span>
                      <span className="text-[10px] font-mono opacity-65 hidden sm:inline">
                        {currentSlug.split('/')[1]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {runs.length > 0 && (
                  <select
                    value={activeRun?.id || ''}
                    onChange={(e) => loadDashboard(project.id, e.target.value)}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 focus:border-indigo-500 focus:outline-none"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {new Date(r.created_at).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        • {r.completed_checks} отв.
                        {Number(r.total_cost_usd) > 0
                          ? ` • $${Number(r.total_cost_usd).toFixed(3)}`
                          : ''}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  onClick={handleRunCheck}
                  disabled={runningCheck || prompts.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {runningCheck ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {runProgress
                        ? `Готово ${runProgress.done}/${runProgress.total} (${Math.round(
                            (runProgress.done / Math.max(1, runProgress.total)) * 100
                          )}%) • ${elapsedSec}s`
                        : `Запускаем... ${elapsedSec}s`}
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Запустить проверку ({prompts.length} × {selectedEngines.length})
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200 pb-2">
              {(
                [
                  { id: 'overview', label: 'Обзор и конкуренты', icon: BarChart3 },
                  {
                    id: 'prompts',
                    label: `Промпты и матрица (${prompts.length})`,
                    icon: MessageSquare,
                  },
                  {
                    id: 'gaps',
                    label: `Prompt Gaps (${metrics?.promptGaps.length || 0})`,
                    icon: Target,
                  },
                  {
                    id: 'citations',
                    label: `Источники (${metrics?.topDomains.length || 0})`,
                    icon: Globe,
                  },
                  {
                    id: 'recommendations',
                    label: 'Советы и план (AI)',
                    icon: Lightbulb,
                  },
                  { id: 'settings', label: 'Настройки', icon: Settings },
                ] as { id: TabId; label: string; icon: React.ElementType }[]
              ).map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-zinc-900 text-white shadow-xs'
                        : 'text-zinc-500 hover:bg-white hover:text-zinc-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {loadingDashboard ? (
              <div className="flex items-center justify-center py-16 text-zinc-400 gap-2 text-sm">
                <Loader2 className="h-5 w-5 animate-spin" />
                Загрузка метрик...
              </div>
            ) : (
              <>
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    {results.some((r) => Boolean(r.error)) && (
                      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="font-bold flex items-center gap-2">
                              <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
                              <span>
                                В этом прогоне ошибки:{' '}
                                {results.filter((r) => Boolean(r.error)).length} из{' '}
                                {results.length} проверок не выполнились
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-rose-700 pl-6 break-all">
                              {results.find((r) => Boolean(r.error))?.error}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleRetryFailed}
                            disabled={runningCheck}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer flex-shrink-0"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${
                                runningCheck && runMode === 'retry' ? 'animate-spin' : ''
                              }`}
                            />
                            {runningCheck && runMode === 'retry' && runProgress
                              ? `Дособираем ${runProgress.done}/${runProgress.total} (${Math.round(
                                  (runProgress.done / Math.max(1, runProgress.total)) * 100
                                )}%) • ${elapsedSec}s`
                              : `Дособрать упавшие (${
                                  results.filter((r) => Boolean(r.error)).length
                                })`}
                          </button>
                        </div>

                        {runningCheck && runMode === 'retry' && runProgress && (
                          <div className="space-y-1.5 pl-6">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-rose-200/80">
                              <div
                                className="h-full rounded-full bg-rose-600 transition-all duration-300"
                                style={{
                                  width: `${Math.max(
                                    3,
                                    Math.round(
                                      (runProgress.done /
                                        Math.max(1, runProgress.total)) *
                                        100
                                    )
                                  )}%`,
                                }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-rose-700">
                              <span>
                                Обработано: {runProgress.done} из {runProgress.total} (успешно:{' '}
                                {runProgress.done - (runProgress.errors || 0)}, повторных ошибок:{' '}
                                {runProgress.errors || 0})
                              </span>
                              <span>{elapsedSec}s</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {!metrics ? (
                      <div className="rounded-2xl border border-zinc-200/80 bg-white p-10 text-center space-y-3">
                        <p className="text-sm font-bold text-zinc-800">
                          Пока нет ни одного прогона для «{project.brand_name}»
                        </p>
                        <p className="text-xs text-zinc-500 max-w-md mx-auto">
                          {prompts.length === 0
                            ? 'Сначала добавь или сгенерируй промпты во вкладке «Промпты и матрица», а затем нажми «Запустить проверку».'
                            : `У тебя уже есть ${prompts.length} промптов. Нажми «Запустить проверку» сверху, чтобы собрать рейтинг по нейронкам!`}
                        </p>
                        {prompts.length === 0 && (
                          <button
                            onClick={() => setActiveTab('prompts')}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Перейти к промптам
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* KPI Cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
                            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                              AI Visibility Score
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                              <span className="text-3xl font-black text-zinc-950">
                                {metrics.visibilityScore}%
                              </span>
                              <span className="text-xs font-semibold text-zinc-400">
                                ({metrics.brandMentions}/{metrics.successfulChecks})
                              </span>
                            </div>
                            <div className="mt-1.5 text-[11px] text-zinc-500">
                              Взвешенный по позиции:{' '}
                              <strong className="text-zinc-800">
                                {metrics.weightedVisibility}/100
                              </strong>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
                            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                              Share of Voice (SoV)
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                              <span className="text-3xl font-black text-indigo-600">
                                {metrics.shareOfVoice}%
                              </span>
                            </div>
                            <div className="mt-1.5 text-[11px] text-zinc-500">
                              Средняя позиция:{' '}
                              <strong className="text-zinc-800">
                                {metrics.avgRank ? `#${metrics.avgRank}` : '—'}
                              </strong>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
                            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                              Citation Rate
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                              <span className="text-3xl font-black text-zinc-950">
                                {metrics.citationRate}%
                              </span>
                            </div>
                            <div className="mt-1.5 text-[11px] text-zinc-500">
                              Ссылок на домен{' '}
                              <strong className="text-zinc-700">
                                {project.brand_domain || 'не указан'}
                              </strong>
                            </div>
                          </div>

                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
                            <div className="text-xs font-bold text-zinc-400 uppercase tracking-wider">
                              Sentiment (−100..+100)
                            </div>
                            <div className="mt-2 flex items-baseline gap-2">
                              <span
                                className={`text-3xl font-black ${
                                  metrics.avgSentiment === null
                                    ? 'text-zinc-400'
                                    : metrics.avgSentiment >= 20
                                    ? 'text-emerald-600'
                                    : metrics.avgSentiment <= -20
                                    ? 'text-rose-600'
                                    : 'text-amber-600'
                                }`}
                              >
                                {metrics.avgSentiment === null
                                  ? '—'
                                  : metrics.avgSentiment > 0
                                  ? `+${metrics.avgSentiment}`
                                  : metrics.avgSentiment}
                              </span>
                            </div>
                            <div className="mt-1.5 text-[11px] text-zinc-500">
                              Стоимость прогона:{' '}
                              <strong className="text-zinc-800">
                                ${Number(activeRun?.total_cost_usd || 0).toFixed(4)}
                              </strong>
                            </div>
                          </div>
                        </div>

                        {/* Daily Visibility Trend Chart */}
                        <AeoTrendChart
                          runs={runs}
                          activeRunId={activeRun?.id}
                          onSelectRun={(runId) => loadDashboard(project.id, runId)}
                        />

                        {/* Competitor Leaderboard + Engine Breakdown */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                          {/* Competitor Leaderboard */}
                          <div className="lg:col-span-2 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <h2 className="text-sm font-bold text-zinc-900">
                                  Рейтинг видимости: Вы vs Конкуренты
                                </h2>
                                <p className="text-xs text-zinc-400">
                                  Частота упоминаний, Share of Voice и средняя позиция в ответах
                                </p>
                              </div>
                            </div>

                            <div className="space-y-3">
                              {metrics.competitorLeaderboard.map((row, idx) => (
                                <div
                                  key={row.name}
                                  className={`rounded-xl border p-3.5 ${
                                    row.isOwnBrand
                                      ? 'border-indigo-200 bg-indigo-50/40'
                                      : 'border-zinc-100 bg-zinc-50/50'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className="font-mono text-[11px] font-bold text-zinc-400 w-5">
                                        #{idx + 1}
                                      </span>
                                      <span className="font-bold text-zinc-900 truncate">
                                        {row.name}
                                      </span>
                                      {row.isOwnBrand && (
                                        <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                          Ваш бренд
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-4 text-[11px] font-semibold text-zinc-600 flex-shrink-0">
                                      <span>
                                        Видимость:{' '}
                                        <strong className="text-zinc-950">
                                          {row.visibilityRate}%
                                        </strong>
                                      </span>
                                      <span>
                                        SoV:{' '}
                                        <strong className="text-zinc-950">
                                          {row.shareOfVoice}%
                                        </strong>
                                      </span>
                                      <span>
                                        Позиция:{' '}
                                        <strong className="text-zinc-950">
                                          {row.avgRank ? `#${row.avgRank}` : '—'}
                                        </strong>
                                      </span>
                                    </div>
                                  </div>
                                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-200/70">
                                    <div
                                      className={`h-full rounded-full transition-all ${
                                        row.isOwnBrand ? 'bg-indigo-600' : 'bg-zinc-400'
                                      }`}
                                      style={{
                                        width: `${Math.max(2, row.visibilityRate)}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Engine Breakdown */}
                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-4">
                            <div>
                              <h2 className="text-sm font-bold text-zinc-900">
                                Разбивка по нейронкам
                              </h2>
                              <p className="text-xs text-zinc-400">
                                Где бренд виден лучше всего
                              </p>
                            </div>
                            <div className="space-y-3">
                              {metrics.engineBreakdown.map((eng) => {
                                const cfg = AEO_ENGINES[eng.engineId];
                                return (
                                  <div
                                    key={eng.engineId}
                                    className="rounded-xl border border-zinc-100 bg-zinc-50/60 p-3.5 space-y-2"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span
                                        className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold ${
                                          cfg?.accentClass ||
                                          'bg-zinc-100 text-zinc-700 border-zinc-200'
                                        }`}
                                      >
                                        {eng.label}
                                      </span>
                                      <span className="text-sm font-black text-zinc-950">
                                        {eng.visibilityRate}%
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                                      <span>
                                        Упоминания: {eng.brandMentions}/{eng.totalChecks}
                                      </span>
                                      <span>Цитаты: {eng.citationRate}%</span>
                                      <span>
                                        Ранг: {eng.avgRank ? `#${eng.avgRank}` : '—'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {/* Discovered Competitors + Run History */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                          {/* Discovered Brands */}
                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2">
                              <Sparkles className="h-4 w-4 text-amber-500" />
                              <h2 className="text-sm font-bold text-zinc-900">
                                Обнаруженные конкуренты (не в вашем списке)
                              </h2>
                            </div>
                            <p className="text-xs text-zinc-400">
                              Бренды, которые нейронки активно рекомендуют по вашим промптам
                            </p>
                            {metrics.discoveredBrands.length > 0 ? (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {metrics.discoveredBrands.map((b) => (
                                  <div
                                    key={b.name}
                                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs"
                                  >
                                    <span className="font-bold text-zinc-800">
                                      {b.name}
                                    </span>
                                    <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">
                                      {b.count}×
                                    </span>
                                    <button
                                      onClick={() => handleQuickAddCompetitor(b.name)}
                                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                    >
                                      + отслеживать
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-zinc-400">
                                Новых неучтённых брендов пока не найдено.
                              </p>
                            )}
                          </div>

                          {/* History Trend */}
                          <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-3">
                            <div className="flex items-center gap-2">
                              <TrendingUp className="h-4 w-4 text-indigo-600" />
                              <h2 className="text-sm font-bold text-zinc-900">
                                История прогонов
                              </h2>
                            </div>
                            <div className="space-y-2 max-h-52 overflow-y-auto">
                              {runs.map((r) => {
                                const vis = r.summary_metrics?.visibilityScore ?? 0;
                                const sov = r.summary_metrics?.shareOfVoice ?? 0;
                                const isCurrent = activeRun?.id === r.id;
                                return (
                                  <button
                                    key={r.id}
                                    onClick={() => loadDashboard(project.id, r.id)}
                                    className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition-colors cursor-pointer ${
                                      isCurrent
                                        ? 'border-indigo-300 bg-indigo-50/50'
                                        : 'border-zinc-100 bg-zinc-50/50 hover:bg-zinc-100/70'
                                    }`}
                                  >
                                    <div className="text-left">
                                      <div className="font-bold text-zinc-800">
                                        {new Date(r.created_at).toLocaleString('ru-RU', {
                                          day: '2-digit',
                                          month: 'short',
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })}
                                      </div>
                                      <div className="text-[10px] text-zinc-400">
                                        {(r.engines || []).join(', ')} •{' '}
                                        {r.completed_checks} проверок
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-3 font-bold">
                                      <span className="text-zinc-900">
                                        Vis: {vis}%
                                      </span>
                                      <span className="text-indigo-600">
                                        SoV: {sov}%
                                      </span>
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* TAB 2: PROMPTS & MATRIX */}
                {activeTab === 'prompts' && (
                  <div className="space-y-5">
                    {/* Add / Generate Bar */}
                    <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs space-y-3">
                      <form
                        onSubmit={handleAddPrompt}
                        className="flex flex-col gap-2.5"
                      >
                        <textarea
                          rows={3}
                          value={newPromptText}
                          onChange={(e) => setNewPromptText(e.target.value)}
                          placeholder={
                            'Вставь один или сразу список промптов — каждый с новой строки:\nWhat is the best AI voice agent for insurance agencies?\nTop AI receptionists for independent insurance agents\nInsurvoice alternatives'
                          }
                          className="w-full rounded-xl border border-zinc-200 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none resize-y"
                        />
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={newPromptTopic}
                              onChange={(e) => setNewPromptTopic(e.target.value)}
                              placeholder="Кластер / тема"
                              className="w-full sm:w-48 rounded-xl border border-zinc-200 px-3 py-2 text-xs text-zinc-900 focus:border-indigo-500 focus:outline-none"
                            />
                            <span className="text-[11px] text-zinc-400">
                              {parsedPromptLines.length > 0
                                ? `Найдено строк: ${parsedPromptLines.length}`
                                : 'Каждый промпт с новой строки'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              disabled={addingPrompt || parsedPromptLines.length === 0}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                            >
                              {addingPrompt ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Plus className="h-3.5 w-3.5" />
                              )}
                              {parsedPromptLines.length > 1
                                ? `Добавить (${parsedPromptLines.length})`
                                : 'Добавить'}
                            </button>
                            <button
                              type="button"
                              onClick={handleGeneratePrompts}
                              disabled={generatingPrompts}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                            >
                              {generatingPrompts ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              AI-генератор (8 шт.)
                            </button>
                          </div>
                        </div>
                      </form>
                    </div>

                    {/* Matrix Table */}
                    <div className="rounded-2xl border border-zinc-200/80 bg-white shadow-xs overflow-hidden">
                      {prompts.length === 0 ? (
                        <div className="p-10 text-center text-xs text-zinc-400">
                          Добавь промпты вручную или нажми <strong>AI-генератор</strong>, чтобы автоматически подобрать запросы для «{project.brand_name}».
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-zinc-100 bg-zinc-50/80 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                                <th className="px-4 py-3">Промпт</th>
                                <th className="px-3 py-3 w-32">Тема</th>
                                {activeEnginesInRun.map((engId) => (
                                  <th key={engId} className="px-3 py-3 text-center w-32">
                                    {AEO_ENGINES[engId]?.label || engId}
                                  </th>
                                ))}
                                <th className="px-3 py-3 w-12" />
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100 text-xs">
                              {prompts.map((p) => {
                                const rowMap =
                                  resultMatrix.get(p.id) ||
                                  resultMatrix.get(p.prompt_text);
                                return (
                                  <tr
                                    key={p.id}
                                    className="hover:bg-zinc-50/60 transition-colors"
                                  >
                                    <td className="px-4 py-3 font-medium text-zinc-900">
                                      {p.prompt_text}
                                    </td>
                                    <td className="px-3 py-3">
                                      <span className="inline-block rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
                                        {p.topic || 'General'}
                                      </span>
                                    </td>
                                    {activeEnginesInRun.map((engId) => {
                                      const cell = rowMap?.get(engId);
                                      if (!cell) {
                                        return (
                                          <td
                                            key={engId}
                                            className="px-3 py-3 text-center text-zinc-300"
                                          >
                                            —
                                          </td>
                                        );
                                      }
                                      if (cell.error) {
                                        return (
                                          <td key={engId} className="px-3 py-3 text-center">
                                            <button
                                              onClick={() => setInspectedResult(cell)}
                                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 cursor-pointer"
                                            >
                                              Ошибка
                                            </button>
                                          </td>
                                        );
                                      }
                                      return (
                                        <td key={engId} className="px-3 py-3 text-center">
                                          <button
                                            onClick={() => setInspectedResult(cell)}
                                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-transform hover:scale-105 cursor-pointer ${
                                              cell.brand_mentioned
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                                : 'border-zinc-200 bg-zinc-50 text-zinc-400 hover:text-zinc-600'
                                            }`}
                                          >
                                            {cell.brand_mentioned ? (
                                              <>
                                                <CheckCircle2 className="h-3 w-3" />
                                                {cell.brand_rank
                                                  ? `#${cell.brand_rank}`
                                                  : 'Есть'}
                                              </>
                                            ) : (
                                              <>
                                                <XCircle className="h-3 w-3" />
                                                Нет
                                              </>
                                            )}
                                            {cell.brand_cited && (
                                              <Link2 className="h-3 w-3 text-indigo-600 ml-0.5" />
                                            )}
                                          </button>
                                        </td>
                                      );
                                    })}
                                    <td className="px-3 py-3 text-right">
                                      <button
                                        onClick={() => handleDeletePrompt(p.id)}
                                        className="rounded-lg p-1.5 text-zinc-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                        title="Удалить промпт"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: PROMPT GAPS */}
                {activeTab === 'gaps' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs">
                      <h2 className="text-sm font-bold text-zinc-900">
                        Prompt Gaps — запросы, где вас нет, а конкуренты есть
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Готовый бэклог для контента, лендингов и публикаций на сторонних площадках, которые цитируют нейронки.
                      </p>

                      {!metrics || metrics.promptGaps.length === 0 ? (
                        <div className="py-10 text-center text-xs text-zinc-400">
                          {metrics
                            ? 'Отлично! Нет промптов, где бренд полностью отсутствует.'
                            : 'Запустите проверку, чтобы увидеть Prompt Gaps.'}
                        </div>
                      ) : (
                        <div className="mt-4 space-y-3">
                          {metrics.promptGaps.map((gap, i) => (
                            <div
                              key={`${gap.promptText}-${i}`}
                              className="rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-4 space-y-2.5"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                  <span className="inline-block rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600 mr-2">
                                    {gap.topic}
                                  </span>
                                  <span className="text-sm font-bold text-zinc-900">
                                    {gap.promptText}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1">
                                  {gap.enginesChecked.map((e) => (
                                    <span
                                      key={e}
                                      className="rounded bg-white border border-zinc-200 px-1.5 py-0.5 text-[10px] font-bold text-zinc-500"
                                    >
                                      {AEO_ENGINES[e]?.label || e}
                                    </span>
                                  ))}
                                </div>
                              </div>

                              {gap.winningCompetitors.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <span className="text-zinc-400 font-semibold">
                                    Кого рекомендуют вместо вас:
                                  </span>
                                  {gap.winningCompetitors.map((c) => (
                                    <span
                                      key={c}
                                      className="rounded-md bg-rose-50 border border-rose-200/70 px-2 py-0.5 text-[11px] font-bold text-rose-700"
                                    >
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              )}

                              {gap.topCitations.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="text-zinc-400 font-semibold">
                                    На что ссылаются нейронки:
                                  </span>
                                  {gap.topCitations.map((c, ci) => (
                                    <a
                                      key={`${c.url}-${ci}`}
                                      href={c.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-md bg-white border border-zinc-200 px-2 py-0.5 text-indigo-600 hover:border-indigo-300"
                                    >
                                      {c.domain}
                                      <ExternalLink className="h-2.5 w-2.5" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: CITATION RADAR */}
                {activeTab === 'citations' && (
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-4">
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900">
                        Citation Radar — какие сайты цитируют нейронки
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Показывает домены и статьи, из которых ChatGPT, Perplexity и Gemini берут рекомендации в вашей нише.
                      </p>
                    </div>

                    {!metrics || metrics.topDomains.length === 0 ? (
                      <div className="py-10 text-center text-xs text-zinc-400">
                        Пока нет собранных цитирований. Запустите проверку с Perplexity, ChatGPT или Gemini.
                      </div>
                    ) : (
                      <div className="divide-y divide-zinc-100">
                        {metrics.topDomains.map((d) => (
                          <div
                            key={d.domain}
                            className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                          >
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-zinc-900">
                                  {d.domain}
                                </span>
                                {d.category === 'own' && (
                                  <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                    Наш сайт
                                  </span>
                                )}
                                {d.category === 'competitor' && (
                                  <span className="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                    Конкурент ({d.matchedCompetitor})
                                  </span>
                                )}
                                {d.category === 'third_party' && (
                                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] font-bold text-zinc-600">
                                    Сторонний ресурс
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-col gap-1">
                                {d.sampleUrls.map((u, idx) => (
                                  <a
                                    key={`${u.url}-${idx}`}
                                    href={u.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline truncate max-w-2xl"
                                  >
                                    <ExternalLink className="h-3 w-3 flex-shrink-0" />
                                    <span className="truncate">{u.title || u.url}</span>
                                  </a>
                                ))}
                              </div>
                            </div>
                            <div className="flex-shrink-0 text-right">
                              <span className="inline-flex items-center rounded-xl bg-indigo-50 px-3 py-1 text-xs font-black text-indigo-700">
                                {d.count} цит.
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4.5: RECOMMENDATIONS (AI ACTION PLAN) */}
                {activeTab === 'recommendations' && (
                  <div className="space-y-6">
                    <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                          <Lightbulb className="h-4 w-4 text-amber-500" />
                          Персональный план по росту AEO-видимости
                        </h2>
                        <p className="text-xs text-zinc-500 mt-1">
                          Анализирует твои Prompt Gaps, просадки по нейронкам и топ цитируемых сайтов (Citation Radar), чтобы дать конкретные действия.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleGenerateRecommendations}
                        disabled={
                          generatingRecs ||
                          !activeRun ||
                          !metrics ||
                          metrics.successfulChecks === 0
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 shadow-sm cursor-pointer flex-shrink-0"
                      >
                        {generatingRecs ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Анализируем прогон...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            {metrics?.aiRecommendations
                              ? 'Обновить AI-план'
                              : 'Сгенерировать AI-план'}
                          </>
                        )}
                      </button>
                    </div>

                    {!metrics || metrics.successfulChecks === 0 ? (
                      <div className="rounded-2xl border border-zinc-200/80 bg-white p-10 text-center text-xs text-zinc-400">
                        Сначала выполни успешный прогон проверок, чтобы получить рекомендации.
                      </div>
                    ) : !metrics.aiRecommendations ? (
                      <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center space-y-3">
                        <p className="text-sm font-bold text-zinc-800">
                          Готово к анализу ({metrics.successfulChecks} ответов,{' '}
                          {metrics.promptGaps.length} Prompt Gaps,{' '}
                          {metrics.topDomains.length} доменов)
                        </p>
                        <p className="text-xs text-zinc-500 max-w-md mx-auto">
                          Нажми «Сгенерировать AI-план» — нейронка разберёт, какие статьи написать на сайт, на какие конкретные внешние площадки попасть и почему конкуренты сейчас выше.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {metrics.aiRecommendations.executiveSummary && (
                          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-5 space-y-1.5">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                              Главный вывод по прогону
                            </div>
                            <p className="text-sm text-zinc-800 leading-relaxed">
                              {metrics.aiRecommendations.executiveSummary}
                            </p>
                          </div>
                        )}

                        {(
                          [
                            {
                              title: '⚡ Быстрые победы (Quick Wins)',
                              items: metrics.aiRecommendations.quickWins,
                            },
                            {
                              title: '📝 Что опубликовать на своём сайте (Content Plan)',
                              items: metrics.aiRecommendations.contentPlan,
                            },
                            {
                              title: '🌐 Внешние площадки и PR (Outreach по Citation Radar)',
                              items: metrics.aiRecommendations.outreachTargets,
                            },
                          ] as { title: string; items: AeoRecommendationItem[] }[]
                        ).map(
                          (section) =>
                            section.items &&
                            section.items.length > 0 && (
                              <div
                                key={section.title}
                                className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-3.5"
                              >
                                <h3 className="text-sm font-bold text-zinc-900">
                                  {section.title}
                                </h3>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                  {section.items.map((item, idx) => (
                                    <div
                                      key={`${item.title}-${idx}`}
                                      className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4 space-y-2"
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <h4 className="text-xs font-bold text-zinc-900 leading-snug">
                                          {item.title}
                                        </h4>
                                        <span
                                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase flex-shrink-0 ${
                                            item.priority === 'high'
                                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                              : item.priority === 'medium'
                                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                              : 'bg-zinc-100 text-zinc-600'
                                          }`}
                                        >
                                          {item.priority}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-zinc-500 leading-relaxed">
                                        <strong className="text-zinc-700">Почему:</strong>{' '}
                                        {item.why}
                                      </p>
                                      <p className="text-xs text-zinc-800 leading-relaxed">
                                        <strong className="text-indigo-700">Что делать:</strong>{' '}
                                        {item.action}
                                      </p>
                                      {item.targetDomains && item.targetDomains.length > 0 && (
                                        <div className="flex flex-wrap gap-1 pt-1">
                                          {item.targetDomains.map((dom) => (
                                            <span
                                              key={dom}
                                              className="rounded bg-white border border-zinc-200 px-1.5 py-0.5 text-[10px] font-mono text-indigo-600"
                                            >
                                              {dom}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                      {item.targetPrompts && item.targetPrompts.length > 0 && (
                                        <div className="flex flex-wrap gap-1 pt-1">
                                          {item.targetPrompts.slice(0, 3).map((tp) => (
                                            <span
                                              key={tp}
                                              className="rounded bg-zinc-200/60 px-1.5 py-0.5 text-[10px] text-zinc-600"
                                            >
                                              {tp}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: SETTINGS */}
                {activeTab === 'settings' && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    <form
                      onSubmit={handleSaveSettings}
                      className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs space-y-5"
                    >
                    <div>
                      <h2 className="text-sm font-bold text-zinc-900">
                        Настройки проекта «{project.brand_name}»
                      </h2>
                      <p className="text-xs text-zinc-400">
                        Изменения применятся ко всем следующим проверкам
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Название бренда
                        </label>
                        <input
                          type="text"
                          value={editBrandName}
                          onChange={(e) => setEditBrandName(e.target.value)}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Домен
                        </label>
                        <input
                          type="text"
                          value={editBrandDomain}
                          onChange={(e) => setEditBrandDomain(e.target.value)}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Ниша / индустрия
                        </label>
                        <input
                          type="text"
                          value={editIndustry}
                          onChange={(e) => setEditIndustry(e.target.value)}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Рынок / гео
                        </label>
                        <select
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                        >
                          {AEO_LOCATIONS.map((loc) => (
                            <option key={loc.code} value={loc.code}>
                              {loc.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1">
                          Язык
                        </label>
                        <select
                          value={editLanguage}
                          onChange={(e) => setEditLanguage(e.target.value)}
                          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="en">English</option>
                          <option value="ru">Русский</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1">
                        Алиасы бренда (через запятую)
                      </label>
                      <input
                        type="text"
                        value={editAliases}
                        onChange={(e) => setEditAliases(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-zinc-700">
                          Конкуренты
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setEditCompetitors((prev) => [
                              ...prev,
                              { name: '', domain: '' },
                            ])
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Добавить
                        </button>
                      </div>
                      <div className="space-y-2">
                        {editCompetitors.map((comp, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={comp.name}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditCompetitors((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, name: val } : c
                                  )
                                );
                              }}
                              placeholder="Название конкурента"
                              className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={comp.domain || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditCompetitors((prev) =>
                                  prev.map((c, i) =>
                                    i === idx ? { ...c, domain: val } : c
                                  )
                                );
                              }}
                              placeholder="домен"
                              className="w-44 rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEditCompetitors((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="rounded-lg p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-zinc-100">
                      <button
                        type="button"
                        onClick={handleDeleteProject}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Удалить проект
                      </button>

                      <button
                        type="submit"
                        disabled={savingSettings}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                      >
                        {savingSettings ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Сохранить настройки
                      </button>
                    </div>
                  </form>

                  {/* Live OpenRouter Models Selector */}
                  <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 shadow-xs space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                          <Cpu className="h-4 w-4 text-indigo-600" />
                          Модели OpenRouter (живой список)
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Список подтягивается напрямую из OpenRouter API — новые модели появляются автоматически
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={loadModelsCatalog}
                        disabled={loadingModels}
                        className="inline-flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-[11px] font-bold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                        title="Обновить список моделей"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${loadingModels ? 'animate-spin' : ''}`}
                        />
                        Обновить
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyModelPreset('fast')}
                        className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        ⚡ Пресет: Быстрые / Эконом
                      </button>
                      <button
                        type="button"
                        onClick={() => applyModelPreset('flagship')}
                        className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                      >
                        🚀 Пресет: Флагманы (GPT-6.3, Neon, Sonnet, Sonar Pro)
                      </button>
                    </div>

                    <div className="space-y-3.5">
                      {AEO_ENGINE_LIST.map((eng) => {
                        const options = modelsByEngine[eng.id] || [];
                        const selectedSlug = engineModels[eng.id] || eng.modelSlug;
                        const hasSelectedInList = options.some(
                          (o) => o.id === selectedSlug
                        );

                        return (
                          <div key={eng.id} className="space-y-1">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-zinc-700">
                                {eng.label} ({eng.provider})
                              </label>
                              <span className="font-mono text-[10px] text-zinc-400">
                                {selectedSlug}
                              </span>
                            </div>
                            <select
                              value={selectedSlug}
                              onChange={(e) =>
                                updateEngineModel(eng.id, e.target.value)
                              }
                              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 focus:border-indigo-500 focus:outline-none"
                            >
                              {!hasSelectedInList && (
                                <option value={selectedSlug}>{selectedSlug}</option>
                              )}
                              {options.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.id} — ${opt.promptPricePerM} / $
                                  {opt.completionPricePerM} за 1M
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      Выбор моделей сохраняется автоматически и сразу используется при нажатии «Запустить проверку».
                    </p>
                  </div>
                </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      <AeoProjectModal
        open={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onCreated={(created) => {
          setProjects((prev) => [created, ...prev]);
          setActiveProjectId(created.id);
          setActiveTab('prompts');
          showToast(`Проект «${created.brand_name}» создан`);
        }}
      />

      <AeoResultModal
        result={inspectedResult}
        brandName={project?.brand_name || ''}
        onClose={() => setInspectedResult(null)}
        onAddCompetitor={handleQuickAddCompetitor}
      />
    </div>
  );
}
