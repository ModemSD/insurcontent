import { normalizeDomain } from './openrouter';
import {
  AEO_ENGINES,
  AeoCitation,
  AeoCompetitorStat,
  AeoDomainCitationStat,
  AeoEngineId,
  AeoEngineStat,
  AeoProject,
  AeoPrompt,
  AeoPromptGap,
  AeoResult,
  AeoSummaryMetrics,
} from './types';

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function computeAeoMetrics(
  project: AeoProject,
  results: AeoResult[],
  prompts: AeoPrompt[] = []
): AeoSummaryMetrics {
  const successful = results.filter((r) => !r.error);
  const totalChecks = results.length;
  const successfulChecks = successful.length;

  const brandMentions = successful.filter((r) => r.brand_mentioned).length;
  const brandCitations = successful.filter((r) => r.brand_cited).length;

  const visibilityScore =
    successfulChecks > 0 ? round1((brandMentions / successfulChecks) * 100) : 0;
  const citationRate =
    successfulChecks > 0 ? round1((brandCitations / successfulChecks) * 100) : 0;

  // Rank-weighted visibility: #1 = 100, #2 = 85, #3 = 70, #4+ = 55, mentioned without rank = 60, absent = 0
  const weightedSum = successful.reduce((acc, r) => {
    if (!r.brand_mentioned) return acc;
    if (r.brand_rank === 1) return acc + 100;
    if (r.brand_rank === 2) return acc + 85;
    if (r.brand_rank === 3) return acc + 70;
    if (r.brand_rank && r.brand_rank > 3) return acc + 55;
    return acc + 60;
  }, 0);
  const weightedVisibility =
    successfulChecks > 0 ? round1(weightedSum / successfulChecks) : 0;

  const brandRanks = successful
    .map((r) => r.brand_rank)
    .filter((rk): rk is number => typeof rk === 'number' && rk > 0);
  const avgRank =
    brandRanks.length > 0
      ? round1(brandRanks.reduce((a, b) => a + b, 0) / brandRanks.length)
      : null;

  const brandSentiments = successful
    .filter((r) => r.brand_mentioned)
    .map((r) => r.brand_sentiment);
  const avgSentiment =
    brandSentiments.length > 0
      ? Math.round(
          brandSentiments.reduce((a, b) => a + b, 0) / brandSentiments.length
        )
      : null;

  // Competitor leaderboard (including our own brand)
  const competitors = Array.isArray(project.competitors) ? project.competitors : [];

  const compAgg = competitors.map((comp) => {
    let mentions = 0;
    let citations = 0;
    const ranks: number[] = [];
    const sentiments: number[] = [];

    for (const r of successful) {
      const list = Array.isArray(r.competitor_mentions) ? r.competitor_mentions : [];
      const found = list.find(
        (m) => m.name.toLowerCase() === comp.name.toLowerCase()
      );
      if (found?.mentioned) {
        mentions++;
        if (typeof found.rank === 'number' && found.rank > 0) ranks.push(found.rank);
        sentiments.push(found.sentiment || 0);
      }
      if (found?.cited) citations++;
    }

    return {
      name: comp.name,
      domain: comp.domain,
      isOwnBrand: false,
      mentions,
      citations,
      ranks,
      sentiments,
    };
  });

  const totalEntityMentions =
    brandMentions + compAgg.reduce((sum, c) => sum + c.mentions, 0);

  const shareOfVoice =
    totalEntityMentions > 0
      ? round1((brandMentions / totalEntityMentions) * 100)
      : 0;

  const ownRow: AeoCompetitorStat = {
    name: project.brand_name,
    domain: project.brand_domain,
    isOwnBrand: true,
    mentions: brandMentions,
    totalChecks: successfulChecks,
    visibilityRate: visibilityScore,
    shareOfVoice,
    citationRate,
    avgRank,
    avgSentiment,
  };

  const competitorLeaderboard: AeoCompetitorStat[] = [
    ownRow,
    ...compAgg.map((c) => ({
      name: c.name,
      domain: c.domain,
      isOwnBrand: false,
      mentions: c.mentions,
      totalChecks: successfulChecks,
      visibilityRate:
        successfulChecks > 0 ? round1((c.mentions / successfulChecks) * 100) : 0,
      shareOfVoice:
        totalEntityMentions > 0
          ? round1((c.mentions / totalEntityMentions) * 100)
          : 0,
      citationRate:
        successfulChecks > 0 ? round1((c.citations / successfulChecks) * 100) : 0,
      avgRank:
        c.ranks.length > 0
          ? round1(c.ranks.reduce((a, b) => a + b, 0) / c.ranks.length)
          : null,
      avgSentiment:
        c.sentiments.length > 0
          ? Math.round(
              c.sentiments.reduce((a, b) => a + b, 0) / c.sentiments.length
            )
          : null,
    })),
  ].sort((a, b) => b.visibilityRate - a.visibilityRate);

  // Engine breakdown
  const engineGroups = new Map<AeoEngineId, AeoResult[]>();
  for (const r of successful) {
    const arr = engineGroups.get(r.engine_id) || [];
    arr.push(r);
    engineGroups.set(r.engine_id, arr);
  }

  const engineBreakdown: AeoEngineStat[] = Array.from(engineGroups.entries()).map(
    ([engineId, list]) => {
      const mentions = list.filter((r) => r.brand_mentioned).length;
      const cited = list.filter((r) => r.brand_cited).length;
      const ranks = list
        .map((r) => r.brand_rank)
        .filter((rk): rk is number => typeof rk === 'number' && rk > 0);
      const sents = list
        .filter((r) => r.brand_mentioned)
        .map((r) => r.brand_sentiment);

      return {
        engineId,
        label: AEO_ENGINES[engineId]?.label || engineId,
        totalChecks: list.length,
        brandMentions: mentions,
        visibilityRate: list.length > 0 ? round1((mentions / list.length) * 100) : 0,
        citationRate: list.length > 0 ? round1((cited / list.length) * 100) : 0,
        avgRank:
          ranks.length > 0
            ? round1(ranks.reduce((a, b) => a + b, 0) / ranks.length)
            : null,
        avgSentiment:
          sents.length > 0
            ? Math.round(sents.reduce((a, b) => a + b, 0) / sents.length)
            : null,
      };
    }
  );

  // Citation Radar (Top Domains)
  const ownDomain = normalizeDomain(project.brand_domain || '');
  const compDomains = competitors
    .map((c) => ({ name: c.name, domain: normalizeDomain(c.domain || '') }))
    .filter((c) => c.domain);

  const domainMap = new Map<
    string,
    { count: number; urls: Map<string, string | undefined> }
  >();

  for (const r of successful) {
    const cits = Array.isArray(r.citations) ? r.citations : [];
    for (const c of cits) {
      const d = normalizeDomain(c.domain || c.url);
      if (!d) continue;
      const entry = domainMap.get(d) || { count: 0, urls: new Map() };
      entry.count++;
      if (!entry.urls.has(c.url)) {
        entry.urls.set(c.url, c.title);
      }
      domainMap.set(d, entry);
    }
  }

  const topDomains: AeoDomainCitationStat[] = Array.from(domainMap.entries())
    .map(([domain, info]) => {
      let category: 'own' | 'competitor' | 'third_party' = 'third_party';
      let matchedCompetitor: string | undefined;

      if (ownDomain && (domain === ownDomain || domain.endsWith(`.${ownDomain}`))) {
        category = 'own';
      } else {
        const compMatch = compDomains.find(
          (cd) => domain === cd.domain || domain.endsWith(`.${cd.domain}`)
        );
        if (compMatch) {
          category = 'competitor';
          matchedCompetitor = compMatch.name;
        }
      }

      return {
        domain,
        count: info.count,
        category,
        matchedCompetitor,
        sampleUrls: Array.from(info.urls.entries())
          .slice(0, 5)
          .map(([url, title]) => ({ url, title })),
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 25);

  // Prompt Gaps (competitors mentioned, own brand absent across all engines for that prompt)
  const promptTopicMap = new Map<string, string>();
  for (const p of prompts) {
    promptTopicMap.set(p.id, p.topic || 'General');
  }

  const byPrompt = new Map<string, AeoResult[]>();
  for (const r of successful) {
    const key = r.prompt_id || r.prompt_text;
    const arr = byPrompt.get(key) || [];
    arr.push(r);
    byPrompt.set(key, arr);
  }

  const promptGaps: AeoPromptGap[] = [];
  for (const [, list] of byPrompt.entries()) {
    const anyBrandMention = list.some((r) => r.brand_mentioned);
    if (anyBrandMention) continue;

    const winningSet = new Set<string>();
    const citList: AeoCitation[] = [];
    const seenUrls = new Set<string>();

    for (const r of list) {
      for (const cm of r.competitor_mentions || []) {
        if (cm.mentioned) winningSet.add(cm.name);
      }
      for (const ob of r.other_brands || []) {
        if (winningSet.size < 6) winningSet.add(ob);
      }
      for (const c of r.citations || []) {
        if (!seenUrls.has(c.url) && citList.length < 4) {
          seenUrls.add(c.url);
          citList.push(c);
        }
      }
    }

    promptGaps.push({
      promptId: list[0].prompt_id,
      promptText: list[0].prompt_text,
      topic:
        (list[0].prompt_id ? promptTopicMap.get(list[0].prompt_id) : undefined) ||
        'General',
      enginesChecked: Array.from(new Set(list.map((r) => r.engine_id))),
      winningCompetitors: Array.from(winningSet),
      topCitations: citList,
    });
  }

  // Discovered Brands (other_brands frequency)
  const discoveredMap = new Map<string, number>();
  for (const r of successful) {
    const others = Array.isArray(r.other_brands) ? r.other_brands : [];
    const seenInResult = new Set<string>();
    for (const b of others) {
      const clean = b.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenInResult.has(key)) continue;
      seenInResult.add(key);
      discoveredMap.set(clean, (discoveredMap.get(clean) || 0) + 1);
    }
  }

  const discoveredBrands = Array.from(discoveredMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    totalChecks,
    successfulChecks,
    brandMentions,
    visibilityScore,
    weightedVisibility,
    shareOfVoice,
    citationRate,
    avgRank,
    avgSentiment,
    competitorLeaderboard,
    engineBreakdown,
    topDomains,
    promptGaps,
    discoveredBrands,
  };
}
