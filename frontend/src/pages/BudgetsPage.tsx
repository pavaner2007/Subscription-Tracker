import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  History,
  PauseCircle,
  PiggyBank,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { BillingHistoryModal } from '../components/BillingHistoryModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AnalyticsSummary,
  BudgetAlertLevel,
  BudgetStatus,
  OptimizationReport,
  PageResponse,
  Subscription,
} from '../types/api';
import { formatCountdown, formatCurrency } from '../utils/formatters';
import {
  getCategoryPillColor,
  SUBSCRIPTION_CATEGORIES,
  SUPPORTED_CURRENCIES,
} from '../utils/subscriptionHelpers';

function getAlertBadge(level: BudgetAlertLevel) {
  switch (level) {
    case 'EXCEEDED':
      return {
        label: 'EXCEEDED',
        pill: 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-300',
        bar: 'bg-rose-500',
        icon: ShieldAlert,
      };
    case 'WARNING':
      return {
        label: 'WARNING',
        pill: 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300',
        bar: 'bg-amber-500',
        icon: AlertTriangle,
      };
    case 'SAFE':
      return {
        label: 'SAFE',
        pill: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
        bar: 'bg-emerald-500',
        icon: CheckCircle2,
      };
  }
}

export function BudgetsPage() {
  const { user, displayCurrency } = useAuth();
  const { showToast } = useToast();

  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);

  // Inline edit state
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editLimit, setEditLimit] = useState('');
  const [editCurrency, setEditCurrency] = useState('INR');
  const [savingInline, setSavingInline] = useState(false);

  // Add budget modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [newLimit, setNewLimit] = useState('');
  const [newCurrency, setNewCurrency] = useState(() => user?.defaultCurrency || 'INR');
  const [savingModal, setSavingModal] = useState(false);

  const [historySub, setHistorySub] = useState<Subscription | null>(null);
  const [busySubId, setBusySubId] = useState<number | null>(null);

  // AI Savings Optimizer state
  const [aiReport, setAiReport] = useState<OptimizationReport | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [budgetsRes, summaryRes, subsRes] = await Promise.all([
        apiClient.get<BudgetStatus[]>('/budgets'),
        apiClient.get<AnalyticsSummary>('/analytics/summary', {
          params: { currency: displayCurrency },
        }),
        apiClient.get<PageResponse<Subscription>>('/subscriptions', {
          params: { page: 0, size: 500, sort: 'nextBillingDate,asc' },
        }),
      ]);
      setBudgets(budgetsRes.data);
      setSummary(summaryRes.data);
      setSubscriptions(subsRes.data.content);
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load budgets and insights.').message, 'error');
    } finally {
      setLoading(false);
    }
  }, [displayCurrency, showToast]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const unbudgetedCategories = useMemo(() => {
    const budgetedKeys = new Set(budgets.map((b) => b.category.trim().toLowerCase()));
    const candidates = new Set<string>(SUBSCRIPTION_CATEGORIES);
    for (const sub of subscriptions) {
      if (sub.category?.trim()) candidates.add(sub.category.trim());
    }
    return Array.from(candidates).filter((cat) => !budgetedKeys.has(cat.toLowerCase()));
  }, [budgets, subscriptions]);

  const priceHikeSubs = useMemo(
    () => subscriptions.filter((sub) => sub.hasRecentPriceHike),
    [subscriptions]
  );

  const trialSubs = useMemo(
    () => subscriptions.filter((sub) => sub.status === 'TRIAL'),
    [subscriptions]
  );

  const pausedSubs = useMemo(
    () => subscriptions.filter((sub) => sub.status === 'PAUSED'),
    [subscriptions]
  );

  const startInlineEdit = (budget: BudgetStatus) => {
    setEditingCategory(budget.category);
    setEditLimit(String(budget.monthlyLimit));
    setEditCurrency(budget.currency);
  };

  const handleSaveInlineEdit = async (category: string) => {
    const parsedLimit = Number.parseFloat(editLimit);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      showToast('Monthly limit must be greater than 0.', 'error');
      return;
    }

    setSavingInline(true);
    try {
      await apiClient.put(`/budgets/${encodeURIComponent(category)}`, {
        monthlyLimit: Math.round(parsedLimit * 100) / 100,
        currency: editCurrency,
      });
      showToast(`Updated monthly budget for ${category}.`, 'success');
      setEditingCategory(null);
      await fetchAll();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to update budget.').message, 'error');
    } finally {
      setSavingInline(false);
    }
  };

  const handleDeleteBudget = async (category: string) => {
    try {
      await apiClient.delete(`/budgets/${encodeURIComponent(category)}`);
      showToast(`Removed budget limit for ${category}.`, 'info');
      await fetchAll();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to delete budget.').message, 'error');
    }
  };

  const handleOpenAddModal = () => {
    setNewCategory(unbudgetedCategories[0] || 'Entertainment');
    setNewLimit('');
    setNewCurrency(user?.defaultCurrency || displayCurrency || 'INR');
    setAddModalOpen(true);
  };

  const handleCreateBudget = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedCategory = newCategory.trim();
    const parsedLimit = Number.parseFloat(newLimit);
    if (!trimmedCategory) {
      showToast('Please select or enter a category.', 'error');
      return;
    }
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      showToast('Monthly limit must be greater than 0.', 'error');
      return;
    }

    setSavingModal(true);
    try {
      await apiClient.put(`/budgets/${encodeURIComponent(trimmedCategory)}`, {
        monthlyLimit: Math.round(parsedLimit * 100) / 100,
        currency: newCurrency,
      });
      showToast(`Set monthly budget for ${trimmedCategory}.`, 'success');
      setAddModalOpen(false);
      await fetchAll();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to save category budget.').message, 'error');
    } finally {
      setSavingModal(false);
    }
  };

  const handleConvertTrial = async (sub: Subscription) => {
    setBusySubId(sub.id);
    try {
      await apiClient.post(`/subscriptions/${sub.id}/renew`);
      showToast(`Converted "${sub.name}" to ACTIVE.`, 'success');
      await fetchAll();
    } catch (err) {
      showToast(parseApiError(err, `Failed to convert "${sub.name}".`).message, 'error');
    } finally {
      setBusySubId(null);
    }
  };

  const handleStatusChange = async (sub: Subscription, status: 'ACTIVE' | 'CANCELLED') => {
    setBusySubId(sub.id);
    try {
      await apiClient.patch(`/subscriptions/${sub.id}/status`, { status });
      showToast(
        status === 'ACTIVE' ? `Resumed "${sub.name}".` : `Cancelled "${sub.name}".`,
        'info'
      );
      await fetchAll();
    } catch (err) {
      showToast(parseApiError(err, `Failed to update "${sub.name}".`).message, 'error');
    } finally {
      setBusySubId(null);
    }
  };

  const handleAnalyzeSavings = async () => {
    setAnalyzingAi(true);
    try {
      const response = await apiClient.get<OptimizationReport>('/ai/optimize');
      setAiReport(response.data);
      showToast('AI savings analysis complete.', 'success');
    } catch (err) {
      showToast(parseApiError(err, 'Unable to run AI savings analysis.').message, 'error');
    } finally {
      setAnalyzingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md sm:flex-row sm:items-center dark:border-slate-800/80 dark:bg-slate-900/70">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Category Budgets & Thresholds</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Total active monthly run rate:{' '}
            <strong className="tabular-nums text-slate-900 dark:text-white">
              {formatCurrency(summary?.monthlyRecurringSpend ?? 0, summary?.currency || displayCurrency)}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Set Category Budget
        </button>
      </section>

      {/* Category Budget Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
      ) : budgets.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white/75 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <PiggyBank className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold">No category budgets configured</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Set monthly limits per category to monitor spend utilization and catch overages before they accumulate.
          </p>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add First Budget
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {budgets.map((budget) => {
            const badge = getAlertBadge(budget.alertLevel);
            const BadgeIcon = badge.icon;
            const barWidth = Math.min(Math.max(budget.utilizationPercentage, 0), 100);
            const isEditing = editingCategory === budget.category;

            return (
              <article
                key={budget.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getCategoryPillColor(
                        budget.category
                      )}`}
                    >
                      {budget.category}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.pill}`}
                      >
                        <BadgeIcon className="h-3 w-3" />
                        {badge.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => startInlineEdit(budget)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
                        aria-label={`Edit ${budget.category} budget`}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBudget(budget.category)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-500"
                        aria-label={`Delete ${budget.category} budget`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Spend vs Limit */}
                  <div className="mt-4 flex items-baseline justify-between gap-2">
                    <div>
                      <div className="tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                        {formatCurrency(budget.currentMonthlySpend, budget.currency)}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        of {formatCurrency(budget.monthlyLimit, budget.currency)} limit
                      </div>
                    </div>
                    <div className="tabular-nums text-right text-sm font-bold text-slate-700 dark:text-slate-200">
                      {budget.utilizationPercentage.toFixed(1)}%
                    </div>
                  </div>

                  {/* Animated Progress Bar */}
                  <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${badge.bar}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                </div>

                {/* Footer or Inline Edit Controls */}
                {isEditing ? (
                  <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={editLimit}
                        onChange={(e) => setEditLimit(e.target.value)}
                        className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                        aria-label="New monthly limit"
                      />
                      <select
                        value={editCurrency}
                        onChange={(e) => setEditCurrency(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                        aria-label="Budget currency"
                      >
                        {SUPPORTED_CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingCategory(null)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingInline}
                        onClick={() => void handleSaveInlineEdit(budget.category)}
                        className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                      >
                        {savingInline ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800/80">
                    {budget.remainingAmount >= 0 ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        Remaining:{' '}
                        <strong className="tabular-nums text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(budget.remainingAmount, budget.currency)}
                        </strong>
                      </span>
                    ) : (
                      <span className="text-rose-600 dark:text-rose-400">
                        Over budget by{' '}
                        <strong className="tabular-nums">
                          {formatCurrency(Math.abs(budget.remainingAmount), budget.currency)}
                        </strong>
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* AI Savings Insights Card */}
      <section className="rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-500/10 via-white/80 to-emerald-500/10 p-5 shadow-xs backdrop-blur-md dark:from-indigo-950/50 dark:via-slate-900/80 dark:to-emerald-950/30">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-500/25">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">AI Savings Optimizer</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Detect overlapping plans, budget overages, and annual-billing discounts via SubTrack AI
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={analyzingAi}
            onClick={() => void handleAnalyzeSavings()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {analyzingAi ? 'Analyzing Spend...' : 'Analyze Savings with AI'}
          </button>
        </div>

        {analyzingAi && !aiReport && (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="h-24 animate-pulse rounded-xl bg-white/60 dark:bg-slate-900/60" />
            <div className="h-24 animate-pulse rounded-xl bg-white/60 dark:bg-slate-900/60" />
          </div>
        )}

        {aiReport && (
          <div className="mt-5 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              Estimated Potential Savings:{' '}
              <span className="tabular-nums text-sm font-bold">
                {formatCurrency(aiReport.totalPotentialMonthlySavings, user?.defaultCurrency || displayCurrency)} / mo
              </span>
            </div>

            {aiReport.recommendations.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Your subscription stack looks well optimized right now.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {aiReport.recommendations.map((rec, idx) => (
                  <div
                    key={`${rec.title}-${idx}`}
                    className="rounded-xl border border-slate-200/80 bg-white/90 p-4 dark:border-slate-800 dark:bg-slate-900/90"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{rec.title}</h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          rec.impactLevel === 'HIGH'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : rec.impactLevel === 'MEDIUM'
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        }`}
                      >
                        {rec.impactLevel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {rec.actionSuggestion}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-slate-500 dark:text-slate-400">{rec.category}</span>
                      <span className="tabular-nums text-emerald-600 dark:text-emerald-400">
                        Save ~{formatCurrency(rec.estimatedMonthlySavings, user?.defaultCurrency || displayCurrency)}/mo
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Price-Hike & Optimization Insights Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Price-Hike & Optimization Insights</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Actionable signals across price increases, expiring trials, and paused plans
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* 1. Price Hikes */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                <TrendingUp className="h-4 w-4" />
                Recent Price Hikes
              </span>
              <span className="tabular-nums rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                {priceHikeSubs.length}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {priceHikeSubs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No recent price hikes detected.</p>
              ) : (
                priceHikeSubs.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/20 bg-white px-3 py-2 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{sub.name}</div>
                      <div className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        Now {formatCurrency(sub.amount, sub.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHistorySub(sub)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                    >
                      <History className="h-3 w-3" />
                      History
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 2. Expiring Trials */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                Active Trials
              </span>
              <span className="tabular-nums rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                {trialSubs.length}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {trialSubs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No active trials right now.</p>
              ) : (
                trialSubs.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-white px-3 py-2 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{sub.name}</div>
                      <div className="text-[11px] text-amber-600 dark:text-amber-300">
                        {formatCountdown(sub.daysUntilNextBilling)} • {formatCurrency(sub.amount, sub.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busySubId === sub.id}
                      onClick={() => void handleConvertTrial(sub)}
                      className="shrink-0 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 hover:bg-emerald-500/25 disabled:opacity-50 dark:text-emerald-300"
                    >
                      Mark Paid
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* 3. Paused Subscriptions */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                <PauseCircle className="h-4 w-4" />
                Paused Subscriptions
              </span>
              <span className="tabular-nums rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {pausedSubs.length}
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {pausedSubs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No paused subscriptions.</p>
              ) : (
                pausedSubs.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold">{sub.name}</div>
                      <div className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                        Saving {formatCurrency(sub.monthlyEquivalent, sub.currency)}/mo
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busySubId === sub.id}
                        onClick={() => void handleStatusChange(sub, 'ACTIVE')}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2 py-1 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-500/25 disabled:opacity-50 dark:text-indigo-300"
                      >
                        <Play className="h-3 w-3" />
                        Resume
                      </button>
                      <button
                        type="button"
                        disabled={busySubId === sub.id}
                        onClick={() => void handleStatusChange(sub, 'CANCELLED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/20 disabled:opacity-50 dark:text-rose-300"
                      >
                        <XCircle className="h-3 w-3" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Add Category Budget Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setAddModalOpen(false)} />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Set Category Budget"
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Set Category Budget</h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateBudget} className="mt-4 space-y-4">
              <div>
                <label htmlFor="budget-category" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                  Category
                </label>
                {unbudgetedCategories.length > 0 ? (
                  <select
                    id="budget-category"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {unbudgetedCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="budget-category"
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="Category name"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label htmlFor="budget-limit" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                    Monthly Limit
                  </label>
                  <input
                    id="budget-limit"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={newLimit}
                    onChange={(e) => setNewLimit(e.target.value)}
                    placeholder="1500.00"
                    className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="budget-currency" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                    Currency
                  </label>
                  <select
                    id="budget-currency"
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  >
                    {SUPPORTED_CURRENCIES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModal}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
                >
                  {savingModal ? 'Saving...' : 'Save Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <BillingHistoryModal subscription={historySub} onClose={() => setHistorySub(null)} />
    </div>
  );
}
