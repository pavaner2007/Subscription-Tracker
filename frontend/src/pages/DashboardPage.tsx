import {
  AlertTriangle,
  CalendarClock,
  Check,
  CreditCard,
  Pause,
  PlusCircle,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient, parseApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AnalyticsSummary, CategorySpend, MonthlyTrend, PageResponse, Subscription } from '../types/api';
import { formatCompactCurrency, formatCountdown, formatCurrency, formatShortDate } from '../utils/formatters';

const CATEGORY_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#f97316', '#14b8a6'];

const AVATAR_STYLES = [
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-sky-500 to-blue-600',
];

function getAvatarGradient(name: string): string {
  const code = name ? name.charCodeAt(0) : 0;
  return AVATAR_STYLES[code % AVATAR_STYLES.length];
}

interface CategoryTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: CategorySpend }>;
  currency: string;
}

function CategoryTooltip({ active, payload, currency }: CategoryTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
      <div className="font-semibold text-slate-900 dark:text-white">{item.category}</div>
      <div className="mt-1 tabular-nums text-slate-600 dark:text-slate-300">
        {formatCurrency(item.monthlyAmount, currency)} / mo ({item.percentageOfTotal.toFixed(1)}%)
      </div>
      <div className="mt-0.5 text-slate-500 dark:text-slate-400">
        {item.subscriptionCount} {item.subscriptionCount === 1 ? 'subscription' : 'subscriptions'}
      </div>
    </div>
  );
}

interface CashFlowTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyTrend }>;
  currency: string;
}

function CashFlowTooltip({ active, payload, currency }: CashFlowTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
      <div className="flex items-center gap-2">
        <span className="font-semibold text-slate-900 dark:text-white">{item.label}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            item.isProjected
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
              : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
          }`}
        >
          {item.isProjected ? 'Projected' : 'Actual / Run Rate'}
        </span>
      </div>
      <div className="mt-1 tabular-nums text-sm font-bold text-slate-900 dark:text-white">
        {formatCurrency(item.actualOrProjectedAmount, currency)}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { displayCurrency } = useAuth();
  const { showToast } = useToast();

  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [upcomingRenewals, setUpcomingRenewals] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [actioningId, setActioningId] = useState<number | null>(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryRes, subsRes] = await Promise.all([
        apiClient.get<AnalyticsSummary>('/analytics/summary', {
          params: { currency: displayCurrency },
        }),
        apiClient.get<PageResponse<Subscription>>('/subscriptions', {
          params: { size: 5, sort: 'nextBillingDate,asc' },
        }),
      ]);
      setSummary(summaryRes.data);
      setUpcomingRenewals(subsRes.data.content);
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load dashboard data.').message, 'error');
    } finally {
      setLoading(false);
    }
  }, [displayCurrency, showToast]);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  useEffect(() => {
    const handleRefresh = () => {
      void fetchDashboardData();
    };
    window.addEventListener('subtrack:dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('subtrack:dashboard-refresh', handleRefresh);
  }, [fetchDashboardData]);

  const handleMarkPaid = async (sub: Subscription) => {
    setActioningId(sub.id);
    try {
      await apiClient.post(`/subscriptions/${sub.id}/renew`);
      showToast(`Marked "${sub.name}" as paid and advanced next billing date.`, 'success');
      await fetchDashboardData();
    } catch (err) {
      showToast(parseApiError(err, `Failed to renew "${sub.name}".`).message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  const handlePause = async (sub: Subscription) => {
    setActioningId(sub.id);
    try {
      await apiClient.patch(`/subscriptions/${sub.id}/status`, { status: 'PAUSED' });
      showToast(`Paused "${sub.name}".`, 'info');
      await fetchDashboardData();
    } catch (err) {
      showToast(parseApiError(err, `Failed to pause "${sub.name}".`).message, 'error');
    } finally {
      setActioningId(null);
    }
  };

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-88 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60" />
          <div className="h-88 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60" />
        </div>
        <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60" />
      </div>
    );
  }

  const activeCurrency = summary?.currency || displayCurrency;
  const totalPlans = (summary?.activeCount ?? 0) + (summary?.trialCount ?? 0) + (summary?.pausedCount ?? 0);
  const isOnboardingEmpty = !loading && totalPlans === 0 && upcomingRenewals.length === 0;

  return (
    <div className="space-y-6">
      {/* Top 4 KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Monthly Spend (MRR) */}
        <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Monthly Spend (MRR)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
            {formatCurrency(summary?.monthlyRecurringSpend ?? 0, activeCurrency)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Normalized across all billing cycles
          </p>
        </div>

        {/* Annual Projection */}
        <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Annual Projection
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-300">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
            {formatCurrency(summary?.annualProjectedSpend ?? 0, activeCurrency)}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">12-month recurring run rate</p>
        </div>

        {/* Due in Next 7 Days */}
        <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Due in Next 7 Days
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500 dark:text-amber-300">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
            {formatCurrency(summary?.upcoming7DaysOutflow ?? 0, activeCurrency)}
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
              {summary?.activeCount ?? 0} active
            </span>
            <span className="tabular-nums">
              30d: {formatCompactCurrency(summary?.upcoming30DaysOutflow ?? 0, activeCurrency)}
            </span>
          </div>
        </div>

        {/* Active & Trial Plans */}
        <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              Active & Trial Plans
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500 dark:text-violet-300">
              <CreditCard className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="tabular-nums text-2xl font-bold tracking-tight sm:text-3xl">
              {summary?.activeCount ?? 0}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Active</span>
            {(summary?.trialCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" />
                {summary?.trialCount} TRIAL
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {summary?.pausedCount ?? 0} paused subscription{(summary?.pausedCount ?? 0) === 1 ? '' : 's'}
          </p>
        </div>
      </section>

      {isOnboardingEmpty ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white/75 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold">No subscriptions tracked yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Add your first recurring subscription via the API or the Subscriptions page to unlock category insights, cash-flow forecasts, and renewal reminders.
          </p>
          <Link
            to="/subscriptions"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <PlusCircle className="h-4 w-4" />
            Go to Subscriptions
          </Link>
        </section>
      ) : (
        <>
          {/* Middle Row: Recharts Analytics */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Spend by Category Donut Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold">Spend by Category</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Monthly equivalent share in {activeCurrency}</p>
                </div>
              </div>

              {(summary?.categoryBreakdown?.length ?? 0) === 0 ? (
                <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  No active category spend to visualize.
                </div>
              ) : (
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-5">
                  <div className="h-64 sm:col-span-3">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={summary?.categoryBreakdown}
                          dataKey="monthlyAmount"
                          nameKey="category"
                          cx="50%"
                          cy="50%"
                          innerRadius={58}
                          outerRadius={90}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {summary?.categoryBreakdown.map((entry, idx) => (
                            <Cell key={entry.category} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<CategoryTooltip currency={activeCurrency} />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2.5 sm:col-span-2">
                    {summary?.categoryBreakdown.map((item, idx) => (
                      <div key={item.category} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                          />
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">{item.category}</span>
                        </div>
                        <span className="tabular-nums shrink-0 font-semibold text-slate-900 dark:text-white">
                          {item.percentageOfTotal.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 6-Month Cash Flow Forecast Composed Chart */}
            <div className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">6-Month Cash Flow Forecast</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Past 3 months vs. next 3 projected months ({activeCurrency})
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-indigo-500" />
                    Past
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                    Projected
                  </span>
                </div>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={summary?.monthlyCashFlowTrend ?? []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <pattern id="projectedStripe" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                        <rect width="8" height="8" fill="#10b981" fillOpacity="0.28" />
                        <line x1="0" y1="0" x2="0" y2="8" stroke="#10b981" strokeWidth="3" />
                      </pattern>
                      <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" strokeOpacity={0.25} vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94a3b8' }}
                      axisLine={false}
                      tickLine={false}
                      width={64}
                      tickFormatter={(val: number) => formatCompactCurrency(val, activeCurrency)}
                    />
                    <Tooltip content={<CashFlowTooltip currency={activeCurrency} />} />
                    <Area
                      type="monotone"
                      dataKey="actualOrProjectedAmount"
                      stroke="#818cf8"
                      strokeWidth={2}
                      fill="url(#trendAreaFill)"
                    />
                    <Bar dataKey="actualOrProjectedAmount" radius={[8, 8, 0, 0]} maxBarSize={42}>
                      {summary?.monthlyCashFlowTrend.map((entry) => (
                        <Cell
                          key={entry.yearMonth}
                          fill={entry.isProjected ? 'url(#projectedStripe)' : '#6366f1'}
                          stroke={entry.isProjected ? '#10b981' : '#6366f1'}
                          strokeWidth={entry.isProjected ? 1.5 : 0}
                        />
                      ))}
                    </Bar>
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Bottom Row: Upcoming Renewals Timeline */}
          <section className="rounded-2xl border border-slate-200 bg-white/85 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800/80">
              <div>
                <h2 className="text-base font-semibold">Upcoming Renewals</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Next 5 subscriptions ordered by billing date</p>
              </div>
              <Link
                to="/subscriptions"
                className="text-xs font-semibold text-indigo-600 transition hover:text-indigo-500 dark:text-indigo-400"
              >
                View all →
              </Link>
            </div>

            {upcomingRenewals.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No upcoming subscriptions found.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {upcomingRenewals.map((sub) => {
                  const isUrgent = sub.daysUntilNextBilling <= 3;
                  const isBusy = actioningId === sub.id;

                  return (
                    <div
                      key={sub.id}
                      className="flex flex-col justify-between gap-4 px-5 py-4 transition hover:bg-slate-50/80 sm:flex-row sm:items-center dark:hover:bg-slate-800/30"
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-bold text-white shadow-sm ${getAvatarGradient(
                            sub.name
                          )}`}
                        >
                          {sub.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">{sub.name}</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {sub.category}
                            </span>
                            {sub.status === 'TRIAL' && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-300">
                                TRIAL
                              </span>
                            )}
                            {sub.hasRecentPriceHike && (
                              <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                                Price Hike
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>{formatShortDate(sub.nextBillingDate)}</span>
                            <span>•</span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                sub.daysUntilNextBilling <= 1
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : isUrgent
                                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                              }`}
                            >
                              {formatCountdown(sub.daysUntilNextBilling)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <div className="text-left sm:text-right">
                          <div className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                            {formatCurrency(sub.amount, sub.currency)}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sub.billingCycle.toLowerCase()}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkPaid(sub)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Mark Paid
                          </button>

                          {sub.status !== 'PAUSED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePause(sub)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-amber-500/40 hover:text-amber-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-amber-300"
                            >
                              <Pause className="h-3.5 w-3.5" />
                              Pause
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
