'use client';

import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { AeoRun } from '@/lib/aeo/types';

interface AeoTrendChartProps {
  runs: AeoRun[];
  activeRunId?: string;
  onSelectRun?: (runId: string) => void;
}

interface ChartPoint {
  runId: string;
  label: string;
  fullDate: string;
  visibility: number;
  sov: number;
  citation: number;
}

export default function AeoTrendChart({
  runs,
  activeRunId,
  onSelectRun,
}: AeoTrendChartProps) {
  const [groupByDay, setGroupByDay] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const points: ChartPoint[] = useMemo(() => {
    const valid = runs
      .filter((r) => r.status === 'completed')
      .slice()
      .reverse(); // chronological: oldest -> newest

    if (!groupByDay) {
      return valid.map((r) => {
        const d = new Date(r.created_at);
        return {
          runId: r.id,
          label: d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }),
          fullDate: d.toLocaleString('ru-RU', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
          visibility: Number(r.summary_metrics?.visibilityScore ?? 0),
          sov: Number(r.summary_metrics?.shareOfVoice ?? 0),
          citation: Number(r.summary_metrics?.citationRate ?? 0),
        };
      });
    }

    // Group by YYYY-MM-DD, taking the latest completed run of each day
    const byDay = new Map<string, AeoRun>();
    for (const r of valid) {
      const dayKey = new Date(r.created_at).toISOString().slice(0, 10);
      byDay.set(dayKey, r);
    }

    return Array.from(byDay.values()).map((r) => {
      const d = new Date(r.created_at);
      return {
        runId: r.id,
        label: d.toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }),
        fullDate: d.toLocaleDateString('ru-RU', {
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }),
        visibility: Number(r.summary_metrics?.visibilityScore ?? 0),
        sov: Number(r.summary_metrics?.shareOfVoice ?? 0),
        citation: Number(r.summary_metrics?.citationRate ?? 0),
      };
    });
  }, [runs, groupByDay]);

  const width = 760;
  const height = 220;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number) => {
    if (points.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };
  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const buildPath = (key: 'visibility' | 'sov' | 'citation') => {
    if (points.length === 0) return '';
    return points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p[key]).toFixed(1)}`)
      .join(' ');
  };

  const deltaVis =
    points.length >= 2
      ? Math.round((points[points.length - 1].visibility - points[0].visibility) * 10) / 10
      : null;

  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-zinc-900">
              Динамика видимости по дням
            </h2>
            {deltaVis !== null && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                  deltaVis > 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : deltaVis < 0
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-zinc-100 text-zinc-500'
                }`}
              >
                {deltaVis > 0 ? `+${deltaVis}%` : `${deltaVis}%`} за период
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            AI Visibility, Share of Voice и Citation Rate — клик по точке открывает этот прогон
          </p>
        </div>

        <div className="flex items-center gap-4">
          {/* Legend */}
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-zinc-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Visibility
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              SoV
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Citations
            </span>
          </div>

          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setGroupByDay(true)}
              className={`rounded-md px-2 py-1 cursor-pointer ${
                groupByDay ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-400'
              }`}
            >
              По дням
            </button>
            <button
              type="button"
              onClick={() => setGroupByDay(false)}
              className={`rounded-md px-2 py-1 cursor-pointer ${
                !groupByDay ? 'bg-white text-zinc-900 shadow-2xs' : 'text-zinc-400'
              }`}
            >
              Все прогоны
            </button>
          </div>
        </div>
      </div>

      {points.length === 0 ? (
        <div className="py-10 text-center text-xs text-zinc-400">
          Нет завершённых прогонов для построения графика.
        </div>
      ) : (
        <div className="relative">
          {hovered && (
            <div className="mb-2 flex flex-wrap items-center gap-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-[11px]">
              <span className="font-bold text-zinc-700">{hovered.fullDate}</span>
              <span className="font-bold text-indigo-600">
                Visibility: {hovered.visibility}%
              </span>
              <span className="font-bold text-emerald-600">SoV: {hovered.sov}%</span>
              <span className="font-bold text-amber-600">
                Citations: {hovered.citation}%
              </span>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-52 overflow-visible select-none"
          >
            {/* Horizontal grid lines */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={width - padRight}
                    y2={y}
                    stroke="#e4e4e7"
                    strokeDasharray={tick === 0 ? undefined : '4 4'}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={10}
                    fill="#a1a1aa"
                  >
                    {tick}%
                  </text>
                </g>
              );
            })}

            {/* Lines */}
            {points.length > 1 && (
              <>
                <path
                  d={buildPath('citation')}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={buildPath('sov')}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d={buildPath('visibility')}
                  fill="none"
                  stroke="#4f46e5"
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Data points & X labels */}
            {points.map((p, idx) => {
              const x = getX(idx);
              const isSelected = activeRunId === p.runId;
              const isHovered = hoveredIdx === idx;
              return (
                <g
                  key={p.runId}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSelectRun?.(p.runId)}
                >
                  {(isHovered || isSelected) && (
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={padTop + plotH}
                      stroke="#c7d2fe"
                      strokeWidth={1.5}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={getY(p.citation)}
                    r={isHovered ? 5 : 3.5}
                    fill="#f59e0b"
                    stroke="#fff"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={x}
                    cy={getY(p.sov)}
                    r={isHovered ? 5 : 3.5}
                    fill="#10b981"
                    stroke="#fff"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={x}
                    cy={getY(p.visibility)}
                    r={isHovered || isSelected ? 6 : 4.5}
                    fill="#4f46e5"
                    stroke="#fff"
                    strokeWidth={2}
                  />
                  <text
                    x={x}
                    y={height - 8}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={isSelected ? 700 : 500}
                    fill={isSelected ? '#4f46e5' : '#71717a'}
                  >
                    {p.label}
                  </text>
                </g>
              );
            })}
          </svg>

          {points.length === 1 && (
            <p className="text-[11px] text-zinc-400 text-center">
              Сейчас 1 точка данных — запускай проверку регулярно (раз в пару дней или после публикаций), чтобы видеть рост кривой.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
