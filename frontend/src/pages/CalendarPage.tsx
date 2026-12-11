import { CalendarDays, Check, ChevronLeft, ChevronRight, Edit3, Wallet, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { SubscriptionFormDrawer } from '../components/SubscriptionFormDrawer';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { CurrencyRatesResponse, PageResponse, Subscription } from '../types/api';
import { formatCompactCurrency, formatCurrency, formatShortDate } from '../utils/formatters';
import {
  convertAmountUsingRates,
  getBrandAvatarGradient,
  getCategoryPillColor,
  projectSubscriptionsForMonth,
  toIsoDateString,
} from '../utils/subscriptionHelpers';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

interface CalendarCell {
  date: Date;
  iso: string;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  // Convert JS getDay() (0=Sun..6=Sat) to Mon-first index (0=Mon..6=Sun)
  const leadingDays = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dayOffset = i - leadingDays + 1;
    const cellDate = new Date(year, monthIndex, dayOffset);
    cells.push({
      date: cellDate,
      iso: toIsoDateString(cellDate),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function CalendarPage() {
  const { displayCurrency } = useAuth();
  const { showToast } = useToast();

  const [today] = useState(() => new Date());
  const todayIso = toIsoDateString(today);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedIso, setSelectedIso] = useState<string | null>(todayIso);

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);

  const fetchSubscriptions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<PageResponse<Subscription>>('/subscriptions', {
        params: { page: 0, size: 500, sort: 'nextBillingDate,asc' },
      });
      setSubscriptions(res.data.content);
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load calendar subscriptions.').message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const fetchRates = useCallback(async () => {
    try {
      const res = await apiClient.get<CurrencyRatesResponse>('/currencies/rates', {
        params: { base: displayCurrency },
      });
      setRates(res.data.rates);
    } catch {
      setRates(null);
    }
  }, [displayCurrency]);

  useEffect(() => {
    void fetchSubscriptions();
  }, [fetchSubscriptions]);

  useEffect(() => {
    void fetchRates();
  }, [fetchRates]);

  const monthCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const renewalsByDate = useMemo(
    () => projectSubscriptionsForMonth(subscriptions, viewYear, viewMonth),
    [subscriptions, viewYear, viewMonth]
  );

  const monthlyOutflowTotal = useMemo(() => {
    let total = 0;
    for (const daySubs of renewalsByDate.values()) {
      for (const sub of daySubs) {
        total += convertAmountUsingRates(sub.amount, sub.currency, displayCurrency, rates);
      }
    }
    return Math.round(total * 100) / 100;
  }, [renewalsByDate, displayCurrency, rates]);

  const selectedDayRenewals = useMemo(
    () => (selectedIso ? renewalsByDate.get(selectedIso) ?? [] : []),
    [renewalsByDate, selectedIso]
  );

  const selectedDayTotal = useMemo(() => {
    let total = 0;
    for (const sub of selectedDayRenewals) {
      total += convertAmountUsingRates(sub.amount, sub.currency, displayCurrency, rates);
    }
    return Math.round(total * 100) / 100;
  }, [selectedDayRenewals, displayCurrency, rates]);

  const monthHeading = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handlePreviousMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedIso(toIsoDateString(now));
  };

  const handleMarkPaid = async (sub: Subscription) => {
    setBusyId(sub.id);
    try {
      await apiClient.post(`/subscriptions/${sub.id}/renew`);
      showToast(`Marked "${sub.name}" as paid and advanced next billing date.`, 'success');
      await fetchSubscriptions();
    } catch (err) {
      showToast(parseApiError(err, `Failed to mark "${sub.name}" as paid.`).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-xs backdrop-blur-md sm:flex-row sm:items-center sm:p-5 dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950/70">
            <button
              type="button"
              onClick={handlePreviousMonth}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleToday}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white hover:text-indigo-600 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <h2 className="text-xl font-bold tracking-tight">{monthHeading}</h2>
        </div>

        {/* Monthly Cash Outflow Summary Pill */}
        <div className="inline-flex items-center gap-2.5 self-start rounded-full border border-indigo-500/30 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-700 sm:self-auto dark:text-indigo-200">
          <Wallet className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />
          <span>Month Outflow:</span>
          <span className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
            {formatCurrency(monthlyOutflowTotal, displayCurrency)}
          </span>
        </div>
      </section>

      {/* Main Calendar + Day Detail Side Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 7-Column Mon-Sun Grid */}
        <section
          className={`rounded-2xl border border-slate-200 bg-white/85 p-3 shadow-xs backdrop-blur-md sm:p-4 dark:border-slate-800/80 dark:bg-slate-900/70 ${
            selectedIso ? 'xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          {/* Weekday Header */}
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }).map((_, idx) => (
                <div key={idx} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell) => {
                const daySubs = cell.inCurrentMonth ? renewalsByDate.get(cell.iso) ?? [] : [];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedIso;
                const visibleSubs = daySubs.slice(0, 2);
                const overflowCount = daySubs.length - visibleSubs.length;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={!cell.inCurrentMonth}
                    onClick={() => cell.inCurrentMonth && setSelectedIso(cell.iso)}
                    className={`flex min-h-24 flex-col rounded-xl border p-1.5 text-left transition sm:min-h-28 sm:p-2 ${
                      !cell.inCurrentMonth
                        ? 'cursor-default border-transparent bg-slate-50/40 opacity-35 dark:bg-slate-950/30'
                        : isSelected
                          ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/25'
                          : isToday
                            ? 'border-emerald-500/50 bg-emerald-500/5 hover:border-indigo-400/60'
                            : 'border-slate-200/80 bg-white/70 hover:border-indigo-400/50 dark:border-slate-800/80 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          isToday
                            ? 'bg-emerald-500 text-white'
                            : isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell.date.getDate()}
                      </span>

                      {daySubs.length > 0 && (
                        <span className="hidden text-[10px] font-semibold text-slate-400 sm:inline">
                          {daySubs.length}
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex w-full flex-col gap-1">
                      {visibleSubs.map((sub, idx) => (
                        <div
                          key={`${sub.id}-${idx}`}
                          className={`flex items-center justify-between gap-1 truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${getCategoryPillColor(
                            sub.category
                          )}`}
                        >
                          <span className="truncate">{sub.name}</span>
                          <span className="tabular-nums hidden shrink-0 font-semibold sm:inline">
                            {formatCompactCurrency(sub.amount, sub.currency)}
                          </span>
                        </div>
                      ))}

                      {overflowCount > 0 && (
                        <span className="px-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                          +{overflowCount} more
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Day Detail Side Panel */}
        {selectedIso && (
          <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white/85 shadow-xs backdrop-blur-md xl:col-span-4 dark:border-slate-800/80 dark:bg-slate-900/70">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
                  <CalendarDays className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">{formatShortDate(selectedIso)}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedDayRenewals.length} {selectedDayRenewals.length === 1 ? 'renewal' : 'renewals'} due
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedIso(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                aria-label="Close day detail"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Daily Total Banner */}
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-slate-800/80 dark:bg-slate-950/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500 dark:text-slate-400">Total Daily Outflow</span>
                <span className="tabular-nums text-base font-bold text-slate-900 dark:text-white">
                  {formatCurrency(selectedDayTotal, displayCurrency)}
                </span>
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
              {selectedDayRenewals.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No subscriptions scheduled for this date.
                </div>
              ) : (
                selectedDayRenewals.map((sub, idx) => (
                  <div key={`${sub.id}-${idx}`} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-bold text-white ${getBrandAvatarGradient(
                            sub.name
                          )}`}
                        >
                          {sub.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                            {sub.name}
                          </div>
                          <span
                            className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getCategoryPillColor(
                              sub.category
                            )}`}
                          >
                            {sub.category}
                          </span>
                        </div>
                      </div>

                      <div className="tabular-nums text-right text-sm font-bold text-slate-900 dark:text-white">
                        {formatCurrency(sub.amount, sub.currency)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === sub.id}
                        onClick={() => void handleMarkPaid(sub)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-300"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark Paid
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingSub(sub)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-400/60 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:text-indigo-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Edit Drawer directly from Calendar */}
      <SubscriptionFormDrawer
        isOpen={Boolean(editingSub)}
        subscription={editingSub}
        onClose={() => setEditingSub(null)}
        onSaved={() => {
          void fetchSubscriptions();
        }}
      />
    </div>
  );
}
