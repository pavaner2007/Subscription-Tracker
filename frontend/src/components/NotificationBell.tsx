import { Bell, CheckCircle2, Play, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { useToast } from '../context/ToastContext';
import type { NotificationRunSummary, UpcomingAlert } from '../types/api';
import { formatCountdown, formatCurrency, formatShortDate } from '../utils/formatters';

interface NotificationBellProps {
  onAlertsRun?: () => void;
}

export function NotificationBell({ onAlertsRun }: NotificationBellProps) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<UpcomingAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const fetchUpcoming = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<UpcomingAlert[]>('/notifications/upcoming');
      setAlerts(response.data);
    } catch {
      // Silent fail on badge polling; user sees toast on explicit run-check
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchUpcoming();
  }, [fetchUpcoming]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void fetchUpcoming();
    }
  };

  const handleRunReminderCheck = async () => {
    setRunningCheck(true);
    try {
      const response = await apiClient.post<NotificationRunSummary>('/notifications/run-check');
      const { alertsDispatched, alertsSkippedAsDuplicate } = response.data;
      if (alertsDispatched > 0) {
        showToast(`Dispatched ${alertsDispatched} reminder alert${alertsDispatched === 1 ? '' : 's'}.`, 'success');
      } else if (alertsSkippedAsDuplicate > 0) {
        showToast(`All ${alertsSkippedAsDuplicate} due alert(s) were already sent today.`, 'info');
      } else {
        showToast('No upcoming renewals or expiring trials require alerts today.', 'info');
      }
      await fetchUpcoming();
      window.dispatchEvent(new Event('subtrack:dashboard-refresh'));
      onAlertsRun?.();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to run reminder check.').message, 'error');
    } finally {
      setRunningCheck(false);
    }
  };

  const unnotifiedCount = alerts.filter((a) => !a.alreadyNotified).length;
  const badgeCount = unnotifiedCount > 0 ? unnotifiedCount : alerts.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-600 transition hover:border-indigo-500/40 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-white"
        aria-label="Upcoming notifications"
      >
        <Bell className="h-4 w-4" />
        {badgeCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${
              unnotifiedCount > 0 ? 'bg-amber-500' : 'bg-indigo-600'
            }`}
          >
            {badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Upcoming Alerts</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Renewals & 48h trial guard</p>
            </div>
            <button
              type="button"
              onClick={() => void fetchUpcoming()}
              disabled={loading}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Refresh alerts"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
            {loading && alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">Checking upcoming alerts...</div>
            ) : alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No renewals or trials due within your alert window.
              </div>
            ) : (
              alerts.map((alert) => (
                <div key={`${alert.subscriptionId}-${alert.alertType}`} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {alert.subscriptionName}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          alert.alertType === 'TRIAL_EXPIRING'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {alert.alertType === 'TRIAL_EXPIRING' ? 'Trial Guard' : 'Renewal'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatShortDate(alert.nextBillingDate)} • {formatCountdown(alert.daysUntilBilling)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums text-sm font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(alert.amount, alert.currency)}
                    </div>
                    {alert.alreadyNotified && (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        Notified
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={handleRunReminderCheck}
              disabled={runningCheck}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {runningCheck ? 'Running Reminder Check...' : 'Run Reminder Check'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
