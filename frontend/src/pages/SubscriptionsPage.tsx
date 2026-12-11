import {
  ArrowUpDown,
  CheckCircle2,
  Download,
  Edit3,
  History,
  LayoutGrid,
  List,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { BillingHistoryModal } from '../components/BillingHistoryModal';
import { DeleteConfirmModal } from '../components/DeleteConfirmModal';
import { SubscriptionFormDrawer } from '../components/SubscriptionFormDrawer';
import { useToast } from '../context/ToastContext';
import type { PageResponse, Subscription, SubscriptionStatus } from '../types/api';
import { formatCountdown, formatCurrency, formatShortDate } from '../utils/formatters';
import {
  formatCycleShort,
  getBrandAvatarGradient,
  getCategoryPillColor,
  getStatusBadgeStyle,
  SUBSCRIPTION_CATEGORIES,
} from '../utils/subscriptionHelpers';

type StatusFilter = 'ALL' | SubscriptionStatus;
type ViewMode = 'grid' | 'table';
type SortField = 'nextBillingDate' | 'name' | 'amount' | 'status';

interface StatusCounts {
  ALL: number;
  ACTIVE: number;
  TRIAL: number;
  PAUSED: number;
  CANCELLED: number;
}

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'TRIAL', label: 'Trials' },
  { key: 'PAUSED', label: 'Paused' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

export function SubscriptionsPage() {
  const { showToast } = useToast();

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [pageMeta, setPageMeta] = useState({ number: 0, totalPages: 0, totalElements: 0 });
  const [counts, setCounts] = useState<StatusCounts>({
    ALL: 0,
    ACTIVE: 0,
    TRIAL: 0,
    PAUSED: 0,
    CANCELLED: 0,
  });

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortField, setSortField] = useState<SortField>('nextBillingDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [openMenuId, setOpenMenuId] = useState<number | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [historySub, setHistorySub] = useState<Subscription | null>(null);
  const [deletingSub, setDeletingSub] = useState<Subscription | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const menuContainerRef = useRef<HTMLDivElement>(null);

  // Debounce search input by 300ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchStatusCounts = useCallback(async () => {
    try {
      const res = await apiClient.get<PageResponse<Subscription>>('/subscriptions', {
        params: { page: 0, size: 500 },
      });
      const nextCounts: StatusCounts = {
        ALL: res.data.totalElements,
        ACTIVE: 0,
        TRIAL: 0,
        PAUSED: 0,
        CANCELLED: 0,
      };
      for (const item of res.data.content) {
        nextCounts[item.status] += 1;
      }
      setCounts(nextCounts);
    } catch {
      // Counts fallback silently if primary list catches error
    }
  }, []);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = {
        page,
        size: 12,
        sort: `${sortField},${sortDir}`,
      };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (debouncedSearch) params.search = debouncedSearch;

      const res = await apiClient.get<PageResponse<Subscription>>('/subscriptions', { params });
      setSubscriptions(res.data.content);
      setPageMeta({
        number: res.data.number,
        totalPages: res.data.totalPages,
        totalElements: res.data.totalElements,
      });
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load subscriptions.').message, 'error');
    } finally {
      setLoading(false);
    }
  }, [page, sortField, sortDir, statusFilter, categoryFilter, debouncedSearch, showToast]);

  useEffect(() => {
    void fetchSubscriptions();
  }, [fetchSubscriptions]);

  useEffect(() => {
    void fetchStatusCounts();
  }, [fetchStatusCounts]);

  const refreshAll = async () => {
    await Promise.all([fetchSubscriptions(), fetchStatusCounts()]);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(0);
  };

  const handleOpenAdd = () => {
    setEditingSub(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (sub: Subscription) => {
    setOpenMenuId(null);
    setEditingSub(sub);
    setDrawerOpen(true);
  };

  const handleMarkPaid = async (sub: Subscription) => {
    setOpenMenuId(null);
    setBusyId(sub.id);
    try {
      await apiClient.post(`/subscriptions/${sub.id}/renew`);
      showToast(`Renewed "${sub.name}" and logged payment for today.`, 'success');
      await refreshAll();
    } catch (err) {
      showToast(parseApiError(err, `Failed to renew "${sub.name}".`).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePauseResume = async (sub: Subscription) => {
    setOpenMenuId(null);
    const nextStatus: SubscriptionStatus = sub.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    setBusyId(sub.id);
    try {
      await apiClient.patch(`/subscriptions/${sub.id}/status`, { status: nextStatus });
      showToast(
        nextStatus === 'ACTIVE' ? `Resumed "${sub.name}".` : `Paused "${sub.name}".`,
        'info'
      );
      await refreshAll();
    } catch (err) {
      showToast(parseApiError(err, `Failed to update "${sub.name}".`).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingSub) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(`/subscriptions/${deletingSub.id}`);
      showToast(`Deleted "${deletingSub.name}".`, 'info');
      setDeletingSub(null);
      await refreshAll();
    } catch (err) {
      showToast(parseApiError(err, `Failed to delete "${deletingSub.name}".`).message, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const response = await apiClient.get<Blob>('/subscriptions/export/csv', {
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'subscriptions_export.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showToast('Exported subscriptions_export.csv.', 'success');
    } catch (err) {
      showToast(parseApiError(err, 'Failed to export CSV.').message, 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const renderQuickActionMenu = (sub: Subscription) => {
    const isMenuOpen = openMenuId === sub.id;
    const isBusy = busyId === sub.id;

    return (
      <div className="relative" ref={isMenuOpen ? menuContainerRef : undefined}>
        <button
          type="button"
          disabled={isBusy}
          onClick={() => setOpenMenuId((prev) => (prev === sub.id ? null : sub.id))}
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-white"
          aria-label={`Actions for ${sub.name}`}
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {isMenuOpen && (
          <div className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => void handleMarkPaid(sub)}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-emerald-600 transition hover:bg-emerald-500/10 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Paid / Renew Now
            </button>

            {sub.status !== 'CANCELLED' && (
              <button
                type="button"
                onClick={() => void handleTogglePauseResume(sub)}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {sub.status === 'PAUSED' ? (
                  <>
                    <Play className="h-3.5 w-3.5 text-indigo-500" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3.5 w-3.5 text-amber-500" />
                    Pause
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                setHistorySub(sub);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <History className="h-3.5 w-3.5 text-indigo-500" />
              View Price History
            </button>

            <button
              type="button"
              onClick={() => handleOpenEdit(sub)}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>

            <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

            <button
              type="button"
              onClick={() => {
                setOpenMenuId(null);
                setDeletingSub(sub);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Control Toolbar */}
      <section className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-xs backdrop-blur-md sm:p-5 dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Search + Category + View Toggle */}
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-60 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search subscriptions..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3.5 pl-10 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by category"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
            >
              <option value="">All Categories</option>
              {SUBSCRIPTION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-950/70">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'grid'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
                aria-label="Card Grid View"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'table'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
                aria-label="Sortable Table View"
              >
                <List className="h-3.5 w-3.5" />
                Table
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-500/40 hover:text-indigo-600 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:text-white"
            >
              <Download className="h-4 w-4" />
              {exportingCsv ? 'Exporting...' : 'Export CSV'}
            </button>

            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              + Add Subscription
            </button>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3.5 dark:border-slate-800/80">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(0);
                }}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-400/50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.2 text-[10px] ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {counts[tab.key]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Subscriptions Content */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
      ) : subscriptions.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white/75 p-12 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold">
            {debouncedSearch || statusFilter !== 'ALL' || categoryFilter
              ? 'No matching subscriptions'
              : 'Add your first subscription'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            {debouncedSearch || statusFilter !== 'ALL' || categoryFilter
              ? 'Try clearing your search query or adjusting the status and category filters.'
              : 'Start with a 1-click preset like Netflix, Spotify, or ChatGPT Plus to track upcoming renewals and price hikes.'}
          </p>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add Subscription
          </button>
        </section>
      ) : viewMode === 'grid' ? (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {subscriptions.map((sub) => {
            const isUrgent = sub.daysUntilNextBilling <= 3 && (sub.status === 'ACTIVE' || sub.status === 'TRIAL');
            return (
              <article
                key={sub.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-xs backdrop-blur-md transition hover:border-indigo-500/40 dark:border-slate-800/80 dark:bg-slate-900/70"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-base font-bold text-white shadow-sm ${getBrandAvatarGradient(
                          sub.name
                        )}`}
                      >
                        {sub.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">{sub.name}</h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getCategoryPillColor(
                              sub.category
                            )}`}
                          >
                            {sub.category}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getStatusBadgeStyle(
                              sub.status
                            )}`}
                          >
                            {sub.status}
                          </span>
                        </div>
                      </div>
                    </div>

                    {renderQuickActionMenu(sub)}
                  </div>

                  {/* Amount & Normalized Monthly */}
                  <div className="mt-4 flex items-baseline justify-between rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-950/60">
                    <div>
                      <div className="tabular-nums text-xl font-bold text-slate-900 dark:text-white">
                        {formatCurrency(sub.amount, sub.currency)}{' '}
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {formatCycleShort(sub.billingCycle, sub.customCycleDays)}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        Monthly Eq.
                      </div>
                      <div className="tabular-nums text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                        {formatCurrency(sub.monthlyEquivalent, sub.currency)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer metadata */}
                <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Next: <strong className="text-slate-800 dark:text-slate-200">{formatShortDate(sub.nextBillingDate)}</strong>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isUrgent
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {formatCountdown(sub.daysUntilNextBilling)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      <RefreshCw className={`h-3 w-3 ${sub.autoRenew ? 'text-emerald-500' : 'text-slate-400'}`} />
                      {sub.autoRenew ? 'Auto-renew ON' : 'Manual renewal'}
                    </span>

                    {sub.hasRecentPriceHike && (
                      <button
                        type="button"
                        onClick={() => setHistorySub(sub)}
                        className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-500/25 dark:text-rose-300"
                      >
                        <TrendingUp className="h-3 w-3" />
                        Price Hike
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        /* Sortable Data Table View */
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white/85 shadow-xs backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/70">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <th className="px-5 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort('name')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
                    >
                      Service
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort('amount')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
                    >
                      Amount
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5">Monthly Eq.</th>
                  <th className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort('nextBillingDate')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
                    >
                      Next Billing
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3.5">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
                    >
                      Status
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {subscriptions.map((sub) => (
                  <tr key={sub.id} className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-bold text-white ${getBrandAvatarGradient(
                            sub.name
                          )}`}
                        >
                          {sub.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                            <span>{sub.name}</span>
                            {sub.hasRecentPriceHike && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-300">
                                <TrendingUp className="h-2.5 w-2.5" />
                                Price Hike
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sub.autoRenew ? 'Auto-renew ON' : 'Manual renewal'}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getCategoryPillColor(
                          sub.category
                        )}`}
                      >
                        {sub.category}
                      </span>
                    </td>

                    <td className="tabular-nums px-4 py-3.5 font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(sub.amount, sub.currency)}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        {formatCycleShort(sub.billingCycle, sub.customCycleDays)}
                      </span>
                    </td>

                    <td className="tabular-nums px-4 py-3.5 font-medium text-indigo-600 dark:text-indigo-300">
                      {formatCurrency(sub.monthlyEquivalent, sub.currency)}
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {formatShortDate(sub.nextBillingDate)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatCountdown(sub.daysUntilNextBilling)}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStatusBadgeStyle(
                          sub.status
                        )}`}
                      >
                        {sub.status}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right">{renderQuickActionMenu(sub)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Pagination */}
      {pageMeta.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-slate-500 dark:text-slate-400">
            Page {pageMeta.number + 1} of {pageMeta.totalPages} ({pageMeta.totalElements} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((prev) => Math.max(0, prev - 1))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= pageMeta.totalPages}
              onClick={() => setPage((prev) => prev + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold transition hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Slide-Over Add/Edit Drawer */}
      <SubscriptionFormDrawer
        isOpen={drawerOpen}
        subscription={editingSub}
        onClose={() => setDrawerOpen(false)}
        onSaved={() => {
          void refreshAll();
        }}
      />

      {/* Billing & Price History Modal */}
      <BillingHistoryModal subscription={historySub} onClose={() => setHistorySub(null)} />

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        subscription={deletingSub}
        deleting={isDeleting}
        onCancel={() => setDeletingSub(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
