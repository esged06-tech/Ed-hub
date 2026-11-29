import { useEffect, useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp, TrendingUp } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { buildCandidateAnalytics } from '../lib/analytics';
import type { TimeGranularity } from '../lib/analytics';
import { BRAND_OPTIONS } from '../shared/types';
import type { Brand, LeadRecord } from '../shared/types';

interface CandidateAnalyticsPanelProps {
  leads: LeadRecord[];
  loading: boolean;
  workspaceBrand: Brand | '';
  onResetFilters: () => void;
}

type ChartMode = 'bar' | 'line';

interface TooltipEntry {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string | number;
  payload?: ReadonlyArray<TooltipEntry>;
}

function CustomAnalyticsTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const enrolledEntry = payload.find((p) => p.dataKey === 'enrolled');
  const candidateEntries = payload
    .filter((p) => p.dataKey !== 'enrolled' && Number(p.value ?? 0) > 0)
    .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0));

  const bucketTotal = candidateEntries.reduce((sum, item) => sum + Number(item.value ?? 0), 0);

  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-md px-3.5 py-2.5 text-xs min-w-[200px]">
      <div className="font-semibold text-slate-900 pb-1.5 border-b border-slate-100 flex items-center justify-between gap-4">
        <span>{String(label ?? '')}</span>
        <span className="font-mono tabular-nums text-slate-700">{bucketTotal} leads</span>
      </div>

      <div className="mt-1.5 space-y-1">
        {candidateEntries.map((entry) => (
          <div
            key={String(entry.dataKey)}
            className="flex items-center justify-between gap-4 text-slate-700"
          >
            <span className="inline-flex items-center gap-1.5 truncate max-w-[140px]">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#B48A3E' }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {entry.value}
            </span>
          </div>
        ))}
      </div>

      {enrolledEntry && (
        <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-4 text-emerald-700 font-semibold">
          <span>Enrolled</span>
          <span className="font-mono tabular-nums">{enrolledEntry.value ?? 0}</span>
        </div>
      )}
    </div>
  );
}

export default function CandidateAnalyticsPanel({
  leads,
  loading,
  workspaceBrand,
  onResetFilters,
}: CandidateAnalyticsPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [granularity, setGranularity] = useState<TimeGranularity>('day');
  const [chartMode, setChartMode] = useState<ChartMode>('bar');
  const [chartBrand, setChartBrand] = useState<Brand | ''>(workspaceBrand);
  const [showEnrolledOverlay, setShowEnrolledOverlay] = useState(true);
  const [highlightedLoginId, setHighlightedLoginId] = useState<string | null>(null);

  // Sync chart brand selector when user clicks sidebar vertical shortcuts
  useEffect(() => {
    setChartBrand(workspaceBrand);
  }, [workspaceBrand]);

  const analytics = useMemo(
    () => buildCandidateAnalytics(leads, chartBrand, granularity),
    [leads, chartBrand, granularity]
  );

  // Clear highlight if candidate no longer exists in the filtered result
  useEffect(() => {
    if (
      highlightedLoginId &&
      !analytics.leaderboard.some((row) => row.loginId === highlightedLoginId)
    ) {
      setHighlightedLoginId(null);
    }
  }, [analytics.leaderboard, highlightedLoginId]);

  const highlightedSeriesKey = highlightedLoginId ? `cand_${highlightedLoginId}` : null;

  return (
    <section
      aria-label="Candidate lead velocity summary"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Inline Overview Strip Header */}
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#9A7428] shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 whitespace-nowrap">
              Candidate Lead Velocity
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums">
            <span>
              <strong className="font-mono text-slate-900">{analytics.totalLeads}</strong> plotted
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>
              <strong className="font-mono text-slate-900">{analytics.activeCandidates}</strong>{' '}
              {analytics.activeCandidates === 1 ? 'candidate' : 'candidates'}
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>
              <strong className="font-mono text-emerald-700">{analytics.totalEnrolled}</strong>{' '}
              enrolled
            </span>
            {analytics.topContributor && (
              <>
                <span aria-hidden="true">&middot;</span>
                <span>
                  Top:{' '}
                  <strong className="font-mono text-slate-900">
                    {analytics.topContributor.loginId}
                  </strong>{' '}
                  ({analytics.topContributor.total})
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {expanded && (
            <div
              className="hidden sm:flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Time grouping"
            >
              {(['day', 'week', 'month'] as TimeGranularity[]).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setGranularity(unit)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    granularity === unit
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {unit === 'day' ? 'Daily' : unit === 'week' ? 'Weekly' : 'Monthly'}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Collapse Chart</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Expand Chart</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Expandable Dashboard Body */}
      {expanded && (
        <div className="p-5 space-y-5">
          {/* Analytics Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* Chart Brand Filter */}
              <div
                className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
                role="group"
                aria-label="Chart brand filter"
              >
                <button
                  type="button"
                  onClick={() => setChartBrand('')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartBrand === ''
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Brands
                </button>
                {BRAND_OPTIONS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setChartBrand(b)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      chartBrand === b
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>

              {/* Mobile Granularity Switcher */}
              <div
                className="flex sm:hidden items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
                role="group"
                aria-label="Mobile time grouping"
              >
                {(['day', 'week', 'month'] as TimeGranularity[]).map((unit) => (
                  <button
                    key={unit}
                    type="button"
                    onClick={() => setGranularity(unit)}
                    className={`px-2 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      granularity === unit
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {unit === 'day' ? 'Day' : unit === 'week' ? 'Wk' : 'Mo'}
                  </button>
                ))}
              </div>

              {/* Chart Mode Switcher */}
              <div
                className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg"
                role="group"
                aria-label="Chart visualization mode"
              >
                <button
                  type="button"
                  onClick={() => setChartMode('bar')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartMode === 'bar'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Stacked Bar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('line')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    chartMode === 'line'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Line Trend</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {highlightedLoginId && (
                <button
                  type="button"
                  onClick={() => setHighlightedLoginId(null)}
                  className="px-2.5 py-1 text-xs font-medium text-[#8A6720] bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100/80 cursor-pointer whitespace-nowrap"
                >
                  Showing {highlightedLoginId} &times;
                </button>
              )}

              <button
                type="button"
                aria-pressed={showEnrolledOverlay}
                onClick={() => setShowEnrolledOverlay((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  showEnrolledOverlay
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-white border-slate-300 text-slate-600 hover:text-slate-900'
                }`}
              >
                <span
                  className={`w-2.5 h-0.5 rounded-xs ${
                    showEnrolledOverlay ? 'bg-emerald-600' : 'bg-slate-400'
                  }`}
                />
                <span>Enrolled Overlay</span>
              </button>
            </div>
          </div>

          {/* 12-Column Split: 8 Col Chart + 4 Col Leaderboard */}
          {loading && leads.length === 0 ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 h-[310px] bg-slate-100 rounded-lg animate-pulse" />
              <div className="lg:col-span-4 h-[310px] bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : analytics.chartData.length === 0 ? (
            <div className="py-12 px-6 border border-dashed border-slate-200 rounded-lg text-center">
              <p className="text-sm font-semibold text-slate-900">
                No lead activity matches the current filters
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Adjust the brand toggle above or reset your active workspace filters to plot
                candidate trends.
              </p>
              <button
                type="button"
                onClick={() => {
                  setChartBrand('');
                  onResetFilters();
                }}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-[#8A6720] bg-amber-50 border border-amber-200/70 hover:bg-amber-100/80 rounded-lg cursor-pointer"
              >
                Reset Chart &amp; Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 8 Columns: Recharts Canvas */}
              <div className="lg:col-span-8 min-w-0">
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={analytics.chartData}
                      margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'JetBrains Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<CustomAnalyticsTooltip />} />

                      {analytics.seriesKeys.map((series) => {
                        const isDimmed =
                          highlightedSeriesKey !== null && highlightedSeriesKey !== series.key;
                        if (chartMode === 'bar') {
                          return (
                            <Bar
                              key={series.key}
                              dataKey={series.key}
                              name={`${series.loginId} (${series.name})`}
                              stackId="candidates"
                              fill={series.color}
                              fillOpacity={isDimmed ? 0.2 : 0.92}
                              maxBarSize={44}
                              radius={[2, 2, 0, 0]}
                            />
                          );
                        }
                        return (
                          <Line
                            key={series.key}
                            type="monotone"
                            dataKey={series.key}
                            name={`${series.loginId} (${series.name})`}
                            stroke={series.color}
                            strokeWidth={isDimmed ? 1.25 : 2.25}
                            strokeOpacity={isDimmed ? 0.2 : 1}
                            dot={{ r: 3, strokeWidth: 1.5 }}
                            activeDot={{ r: 5 }}
                          />
                        );
                      })}

                      {showEnrolledOverlay && (
                        <Line
                          type="monotone"
                          dataKey="enrolled"
                          name="Enrolled Conversions"
                          stroke="#16A34A"
                          strokeWidth={2.5}
                          strokeDasharray="4 3"
                          dot={{ r: 3.5, fill: '#16A34A', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 5.5, fill: '#16A34A' }}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact Series Legend */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                  {analytics.seriesKeys.map((series) => {
                    const isSelected = highlightedLoginId === series.loginId;
                    const canToggle = series.loginId !== 'OTHER';
                    return (
                      <button
                        key={series.key}
                        type="button"
                        disabled={!canToggle}
                        onClick={() =>
                          canToggle &&
                          setHighlightedLoginId((prev) =>
                            prev === series.loginId ? null : series.loginId
                          )
                        }
                        className={`inline-flex items-center gap-1.5 transition-opacity cursor-pointer disabled:cursor-default ${
                          highlightedLoginId && !isSelected ? 'opacity-45' : 'opacity-100'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: series.color }}
                        />
                        <span className="font-mono text-slate-800">{series.loginId}</span>
                        <span className="text-slate-400 font-mono tabular-nums">
                          ({series.total})
                        </span>
                      </button>
                    );
                  })}

                  {showEnrolledOverlay && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                      <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                      <span>Enrolled Overlay</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Right 4 Columns: Top Candidate Leaderboard */}
              <div className="lg:col-span-4 border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-700">
                    Candidate Leaderboard
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    Click row to highlight
                  </span>
                </div>

                <div className="max-h-[296px] overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-white border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <tr>
                        <th className="py-2 pl-3 pr-1.5 w-7">#</th>
                        <th className="py-2 px-1.5">Candidate</th>
                        <th className="py-2 px-1.5 text-right">Leads</th>
                        <th className="py-2 px-1.5 text-right">ESG / Ed</th>
                        <th className="py-2 pl-1.5 pr-3 text-right">Enr.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {analytics.leaderboard.map((row, idx) => {
                        const isHighlighted = highlightedLoginId === row.loginId;
                        return (
                          <tr
                            key={row.loginId}
                            onClick={() => {
                              setHighlightedLoginId((prev) =>
                                prev === row.loginId ? null : row.loginId
                              );
                            }}
                            className={`transition-colors cursor-pointer ${
                              isHighlighted ? 'bg-amber-50/75' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-2 pl-3 pr-1.5 font-mono tabular-nums text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-1.5 min-w-0">
                              <div className="flex items-center gap-1.5">
                                {row.color && (
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: row.color }}
                                  />
                                )}
                                <span className="font-mono font-semibold text-slate-900 truncate">
                                  {row.loginId}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-[125px]">
                                {row.name}
                              </div>
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {row.total}
                            </td>
                            <td className="py-2 px-1.5 text-right font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                              {row.edusetgo}/{row.esgEdtech}
                            </td>
                            <td className="py-2 pl-1.5 pr-3 text-right font-mono tabular-nums font-medium text-emerald-700">
                              {row.enrolled}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
