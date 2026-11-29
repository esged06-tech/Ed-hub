import type { Brand, LeadRecord } from '../shared/types';

export type TimeGranularity = 'day' | 'week' | 'month';

export interface CandidateSeriesInfo {
  key: string;
  loginId: string;
  name: string;
  color: string;
  total: number;
}

export interface CandidateLeaderboardRow {
  loginId: string;
  name: string;
  total: number;
  edusetgo: number;
  esgEdtech: number;
  enrolled: number;
  conversionRate: number;
  color: string | null;
}

export interface TimeBucketDatum {
  bucketKey: string;
  label: string;
  total: number;
  enrolled: number;
  [candidateKey: string]: string | number;
}

export interface CandidateAnalyticsSummary {
  totalLeads: number;
  totalEnrolled: number;
  activeCandidates: number;
  topContributor: CandidateLeaderboardRow | null;
  seriesKeys: CandidateSeriesInfo[];
  chartData: TimeBucketDatum[];
  leaderboard: CandidateLeaderboardRow[];
}

const SERIES_PALETTE = [
  '#B48A3E', // Burnished Gold
  '#0F766E', // Deep Teal
  '#27272A', // Obsidian Charcoal
  '#B45309', // Warm Amber
  '#9F1239', // Deep Rose
  '#4D7C0F', // Olive Moss
  '#6D28D9', // Plum
  '#57534E', // Warm Stone
];

const OTHER_COLOR = '#94A3B8';

function getBucketInfo(
  isoString: string,
  granularity: TimeGranularity
): { bucketKey: string; label: string } {
  const datePart = isoString.slice(0, 10);
  const [yearStr, monthStr, dayStr] = datePart.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!year || !month || !day) {
    return { bucketKey: datePart, label: datePart };
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));

  if (granularity === 'month') {
    const bucketKey = `${yearStr}-${monthStr}`;
    const label = utcDate.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    return { bucketKey, label };
  }

  if (granularity === 'week') {
    // Anchor to Monday of the ISO week
    const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(utcDate.getTime());
    monday.setUTCDate(monday.getUTCDate() + diffToMonday);
    const bucketKey = monday.toISOString().slice(0, 10);
    const label = `Wk ${monday.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    })}`;
    return { bucketKey, label };
  }

  const label = utcDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return { bucketKey: datePart, label };
}

export function buildCandidateAnalytics(
  leads: LeadRecord[],
  chartBrand: Brand | '',
  granularity: TimeGranularity
): CandidateAnalyticsSummary {
  const scopedLeads = chartBrand ? leads.filter((l) => l.brand === chartBrand) : leads;

  // 1. Aggregate per-candidate leaderboard metrics
  const candMap = new Map<
    string,
    {
      loginId: string;
      name: string;
      total: number;
      edusetgo: number;
      esgEdtech: number;
      enrolled: number;
    }
  >();

  for (const lead of scopedLeads) {
    const loginId = lead.punchedByLoginId || 'UNKNOWN';
    const existing = candMap.get(loginId) || {
      loginId,
      name: lead.punchedByName || loginId,
      total: 0,
      edusetgo: 0,
      esgEdtech: 0,
      enrolled: 0,
    };
    existing.total += 1;
    if (lead.brand === 'EduSetGo') existing.edusetgo += 1;
    if (lead.brand === 'ESG EdTech') existing.esgEdtech += 1;
    if (lead.status === 'Enrolled') existing.enrolled += 1;
    candMap.set(loginId, existing);
  }

  const sortedCandidates = Array.from(candMap.values()).sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (b.enrolled !== a.enrolled) return b.enrolled - a.enrolled;
    return a.loginId.localeCompare(b.loginId);
  });

  // Top 8 plotted individually; remaining grouped into OTHER
  const MAX_INDIVIDUAL_SERIES = 8;
  const topCandidates = sortedCandidates.slice(0, MAX_INDIVIDUAL_SERIES);
  const hasOther = sortedCandidates.length > MAX_INDIVIDUAL_SERIES;

  const seriesColorByLoginId = new Map<string, string>();
  const seriesKeys: CandidateSeriesInfo[] = topCandidates.map((c, idx) => {
    const color = SERIES_PALETTE[idx % SERIES_PALETTE.length];
    seriesColorByLoginId.set(c.loginId, color);
    return {
      key: `cand_${c.loginId}`,
      loginId: c.loginId,
      name: c.name,
      color,
      total: c.total,
    };
  });

  if (hasOther) {
    const otherTotal = sortedCandidates
      .slice(MAX_INDIVIDUAL_SERIES)
      .reduce((acc, c) => acc + c.total, 0);
    seriesKeys.push({
      key: 'cand_OTHER',
      loginId: 'OTHER',
      name: 'Other Candidates',
      color: OTHER_COLOR,
      total: otherTotal,
    });
  }

  const topLoginSet = new Set(topCandidates.map((c) => c.loginId));

  // 2. Group into chronological time buckets
  const bucketMap = new Map<string, TimeBucketDatum>();

  for (const lead of scopedLeads) {
    const { bucketKey, label } = getBucketInfo(lead.createdAt, granularity);
    let entry = bucketMap.get(bucketKey);
    if (!entry) {
      entry = {
        bucketKey,
        label,
        total: 0,
        enrolled: 0,
      };
      for (const s of seriesKeys) {
        entry[s.key] = 0;
      }
      bucketMap.set(bucketKey, entry);
    }

    entry.total += 1;
    if (lead.status === 'Enrolled') {
      entry.enrolled += 1;
    }

    const loginId = lead.punchedByLoginId || 'UNKNOWN';
    const targetKey = topLoginSet.has(loginId) ? `cand_${loginId}` : 'cand_OTHER';
    if (typeof entry[targetKey] === 'number') {
      entry[targetKey] = (entry[targetKey] as number) + 1;
    }
  }

  const chartData = Array.from(bucketMap.values()).sort((a, b) =>
    a.bucketKey.localeCompare(b.bucketKey)
  );

  const leaderboard: CandidateLeaderboardRow[] = sortedCandidates.map((c) => ({
    loginId: c.loginId,
    name: c.name,
    total: c.total,
    edusetgo: c.edusetgo,
    esgEdtech: c.esgEdtech,
    enrolled: c.enrolled,
    conversionRate: c.total > 0 ? Math.round((c.enrolled / c.total) * 100) : 0,
    color: seriesColorByLoginId.get(c.loginId) ?? null,
  }));

  const totalEnrolled = scopedLeads.filter((l) => l.status === 'Enrolled').length;

  return {
    totalLeads: scopedLeads.length,
    totalEnrolled,
    activeCandidates: sortedCandidates.length,
    topContributor: leaderboard[0] ?? null,
    seriesKeys,
    chartData,
    leaderboard,
  };
}
