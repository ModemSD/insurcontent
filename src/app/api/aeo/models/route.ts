import { NextResponse } from 'next/server';
import { AeoEngineId, AeoModelOption } from '@/lib/aeo/types';

interface OpenRouterRawModel {
  id?: string;
  name?: string;
  created?: number;
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

export async function GET() {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      next: { revalidate: 600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `OpenRouter models HTTP ${res.status}` },
        { status: 502 }
      );
    }

    const json = (await res.json()) as { data?: OpenRouterRawModel[] };
    const all = Array.isArray(json.data) ? json.data : [];

    const toOption = (m: OpenRouterRawModel): AeoModelOption => ({
      id: m.id || '',
      name: m.name || m.id || '',
      promptPricePerM:
        Math.round(Number(m.pricing?.prompt || 0) * 1_000_000 * 100) / 100,
      completionPricePerM:
        Math.round(Number(m.pricing?.completion || 0) * 1_000_000 * 100) / 100,
    });

    const filterGroup = (
      predicate: (id: string) => boolean,
      limit = 25
    ): AeoModelOption[] =>
      all
        .filter((m) => {
          const id = m.id || '';
          if (!id || id.includes(':batch') || id.includes(':free')) return false;
          if (/image|audio|embed|whisper|tts|lyria|sora|veo/i.test(id)) return false;
          return predicate(id);
        })
        .sort((a, b) => (b.created || 0) - (a.created || 0))
        .slice(0, limit)
        .map(toOption);

    const modelsByEngine: Record<AeoEngineId, AeoModelOption[]> = {
      chatgpt: filterGroup((id) => id.startsWith('openai/')),
      perplexity: filterGroup((id) => id.startsWith('perplexity/')),
      gemini: filterGroup((id) => id.startsWith('google/gemini')),
      claude: filterGroup((id) => id.startsWith('anthropic/claude')),
    };

    return NextResponse.json({ modelsByEngine });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Ошибка загрузки моделей OpenRouter' },
      { status: 500 }
    );
  }
}
