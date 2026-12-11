import { History, TrendingUp, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiClient, parseApiError } from '../api/client';
import type { BillingHistoryEntry, Subscription } from '../types/api';
import { formatCurrency, formatShortDate } from '../utils/formatters';

interface BillingHistoryModalProps {
  subscription: Subscription | null;
  onClose: () => void;
}

export function BillingHistoryModal({ subscription, onClose }: BillingHistoryModalProps) {
  const [entries, setEntries] = useState<BillingHistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subscription) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    apiClient
      .get<BillingHistoryEntry[]>(`/subscriptions/${subscription.id}/history`)
      .then((res) => {
        if (!cancelled) {
          setEntries(res.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(parseApiError(err, 'Failed to load billing history.').message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [subscription]);

  useEffect(() => {
    if (!subscription) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [subscription, onClose]);

  if (!subscription) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Billing and Price History"
        className="relative z-10 flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
              <History className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold">{subscription.name} — Price History</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Current rate: {formatCurrency(subscription.amount, subscription.currency)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close history modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div key={idx} className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-600 dark:text-rose-300">
              {error}
            </div>
          ) : entries.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No billing history entries recorded yet.
            </div>
          ) : (
            <div className="relative space-y-4 pl-6 before:absolute before:top-2 before:bottom-2 before:left-2.5 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
              {entries.map((entry, idx) => (
                <div key={entry.id} className="relative">
                  <span
                    className={`absolute top-3.5 -left-6 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      entry.priceChanged
                        ? 'border-rose-500 bg-rose-500/20 text-rose-500'
                        : idx === 0
                          ? 'border-indigo-500 bg-indigo-500/20'
                          : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
                    }`}
                  >
                    {entry.priceChanged && <TrendingUp className="h-3 w-3" />}
                  </span>

                  <div
                    className={`rounded-xl border p-3.5 ${
                      entry.priceChanged
                        ? 'border-rose-500/30 bg-rose-500/5'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                          {formatCurrency(entry.amountPaid, entry.currency)}
                        </span>
                        {entry.priceChanged && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                            <TrendingUp className="h-3 w-3" />
                            Price Hike
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {formatShortDate(entry.billedDate)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      Logged on {formatShortDate(entry.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-slate-200 px-6 py-3.5 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
