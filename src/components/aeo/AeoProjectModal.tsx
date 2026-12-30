'use client';

import React, { useState } from 'react';
import { X, Plus, Trash2, Loader2 } from 'lucide-react';
import { AEO_LOCATIONS, AeoCompetitor, AeoProject } from '@/lib/aeo/types';

interface AeoProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (project: AeoProject) => void;
}

export default function AeoProjectModal({
  open,
  onClose,
  onCreated,
}: AeoProjectModalProps) {
  const [brandName, setBrandName] = useState('');
  const [brandDomain, setBrandDomain] = useState('');
  const [aliasesText, setAliasesText] = useState('');
  const [industry, setIndustry] = useState('');
  const [language, setLanguage] = useState<'en' | 'ru'>('en');
  const [location, setLocation] = useState<string>('US');
  const [competitors, setCompetitors] = useState<AeoCompetitor[]>([
    { name: '', domain: '' },
    { name: '', domain: '' },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) {
      setError('Укажите название бренда');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const cleanAliases = aliasesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const cleanCompetitors = competitors
        .map((c) => ({
          name: c.name.trim(),
          domain: (c.domain || '').trim(),
          aliases: [],
        }))
        .filter((c) => c.name.length > 0);

      const res = await fetch('/api/aeo/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: brandName.trim(),
          brand_name: brandName.trim(),
          brand_domain: brandDomain.trim(),
          brand_aliases: cleanAliases,
          industry: industry.trim(),
          language,
          location,
          competitors: cleanCompetitors,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Не удалось создать проект');
      }

      onCreated(data.project);
      setBrandName('');
      setBrandDomain('');
      setAliasesText('');
      setIndustry('');
      setCompetitors([
        { name: '', domain: '' },
        { name: '', domain: '' },
      ]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка создания проекта');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-100 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-zinc-900">Новый AEO-проект</h3>
            <p className="text-xs text-zinc-500">
              Задайте ваш бренд и конкурентов для сравнения в выдаче нейронок
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">
                Название бренда *
              </label>
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Например: Insurvoice"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">
                Домен сайта
              </label>
              <input
                type="text"
                value={brandDomain}
                onChange={(e) => setBrandDomain(e.target.value)}
                placeholder="insurvoice.ai"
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
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="AI voice agents for insurance"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-700 mb-1">
                Рынок / гео
              </label>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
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
                Язык ответов
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'ru')}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="en">English</option>
                <option value="ru">Русский</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-700 mb-1">
              Синонимы / алиасы бренда (через запятую)
            </label>
            <input
              type="text"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="Insurvoice.ai, InsurVoice AI"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-zinc-700">
                Конкуренты для сравнения
              </label>
              <button
                type="button"
                onClick={() =>
                  setCompetitors((prev) => [...prev, { name: '', domain: '' }])
                }
                className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Добавить
              </button>
            </div>
            <div className="space-y-2">
              {competitors.map((comp, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={comp.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCompetitors((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, name: val } : c))
                      );
                    }}
                    placeholder={`Конкурент #${idx + 1} (напр. Bland AI)`}
                    className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={comp.domain || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCompetitors((prev) =>
                        prev.map((c, i) => (i === idx ? { ...c, domain: val } : c))
                      );
                    }}
                    placeholder="домен (опц.)"
                    className="w-40 rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-indigo-500 focus:outline-none"
                  />
                  {competitors.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCompetitors((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="rounded-lg p-2 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-bold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Создать проект
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
