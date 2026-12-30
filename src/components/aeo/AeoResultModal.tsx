'use client';

import React from 'react';
import {
  X,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Link2,
  Clock,
  DollarSign,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { AEO_ENGINES, AeoResult } from '@/lib/aeo/types';

interface AeoResultModalProps {
  result: AeoResult | null;
  brandName: string;
  onClose: () => void;
  onAddCompetitor?: (name: string) => void;
}

export default function AeoResultModal({
  result,
  brandName,
  onClose,
  onAddCompetitor,
}: AeoResultModalProps) {
  if (!result) return null;

  const engine = AEO_ENGINES[result.engine_id];

  const sentimentBadge = () => {
    if (!result.brand_mentioned) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-500">
          Не упомянут
        </span>
      );
    }
    if (result.brand_sentiment >= 20) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
          Позитив (+{result.brand_sentiment})
        </span>
      );
    }
    if (result.brand_sentiment <= -20) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
          Негатив ({result.brand_sentiment})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 border border-amber-200">
        Нейтрально ({result.brand_sentiment})
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 px-6 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold ${
                  engine?.accentClass || 'bg-zinc-100 text-zinc-700 border-zinc-200'
                }`}
              >
                {engine?.label || result.engine_id}
              </span>
              <span className="font-mono text-[11px] text-zinc-400">
                {result.model_slug}
              </span>
              {result.latency_ms > 0 && (
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                  <Clock className="h-3 w-3" />
                  {(result.latency_ms / 1000).toFixed(1)}s
                </span>
              )}
              {result.cost_usd > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] text-zinc-400">
                  <DollarSign className="h-3 w-3" />
                  {Number(result.cost_usd).toFixed(4)}
                </span>
              )}
            </div>
            <h3 className="text-base font-bold text-zinc-900 leading-snug">
              {result.prompt_text}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {result.error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Ошибка запроса к движку</div>
                <div className="mt-1 font-mono text-xs break-all">{result.error}</div>
              </div>
            </div>
          ) : (
            <>
              {/* Brand Summary Strip */}
              <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.brand_mentioned ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-zinc-400" />
                    )}
                    <span className="text-sm font-bold text-zinc-900">
                      {brandName}:{' '}
                      {result.brand_mentioned
                        ? result.brand_rank
                          ? `Позиция #${result.brand_rank}`
                          : 'Упомянут в ответе'
                        : 'Отсутствует в ответе'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {result.brand_cited && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 border border-indigo-200">
                        <Link2 className="h-3 w-3" />
                        Домен процитирован
                      </span>
                    )}
                    {sentimentBadge()}
                  </div>
                </div>
                {result.brand_context && (
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {result.brand_context}
                  </p>
                )}
              </div>

              {/* Competitors in this answer */}
              {result.competitor_mentions && result.competitor_mentions.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                    Конкуренты в этом ответе
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {result.competitor_mentions.map((c) => (
                      <div
                        key={c.name}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                          c.mentioned
                            ? 'border-indigo-200 bg-indigo-50/70 text-indigo-800'
                            : 'border-zinc-200 bg-white text-zinc-400'
                        }`}
                      >
                        <span>{c.name}</span>
                        {c.mentioned && c.rank && (
                          <span className="rounded bg-indigo-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                            #{c.rank}
                          </span>
                        )}
                        {c.cited && <Link2 className="h-3 w-3 text-indigo-500" />}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Other discovered brands */}
              {result.other_brands && result.other_brands.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    Другие бренды, которые порекомендовала нейронка
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {result.other_brands.map((brand) => (
                      <span
                        key={brand}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2.5 py-1 text-xs font-medium text-amber-900"
                      >
                        {brand}
                        {onAddCompetitor && (
                          <button
                            onClick={() => onAddCompetitor(brand)}
                            className="ml-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-300 cursor-pointer"
                            title="Добавить в список конкурентов"
                          >
                            + в конкуренты
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Citations */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Источники и цитирования ({result.citations?.length || 0})
                </h4>
                {result.citations && result.citations.length > 0 ? (
                  <div className="space-y-1.5">
                    {result.citations.map((c, idx) => (
                      <a
                        key={`${c.url}-${idx}`}
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-3 py-2 text-xs hover:border-indigo-300 hover:bg-indigo-50/30 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-zinc-800 truncate">
                            {c.title || c.domain}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {c.url}
                          </div>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 text-zinc-400" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    Нейронка не вернула явных URL-ссылок в этом ответе.
                  </p>
                )}
              </div>

              {/* Raw Answer */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 mb-2">
                  Полный ответ нейронки
                </h4>
                <div className="rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 text-sm text-zinc-800 whitespace-pre-wrap leading-relaxed font-sans">
                  {result.raw_answer || 'Пустой ответ'}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
