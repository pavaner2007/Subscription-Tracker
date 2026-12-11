import { BellRing, CheckCircle2, MailCheck, Play, RefreshCw, Save, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  NotificationLogEntry,
  NotificationRunSummary,
  PageResponse,
  UserProfile,
} from '../types/api';
import { formatShortDate } from '../utils/formatters';
import { SUPPORTED_CURRENCIES } from '../utils/subscriptionHelpers';

export function SettingsPage() {
  const { refreshProfile, setDisplayCurrency } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('INR');
  const [alertLeadDays, setAlertLeadDays] = useState(3);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);

  const [logs, setLogs] = useState<NotificationLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [runningCheck, setRunningCheck] = useState(false);

  const fetchProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const res = await apiClient.get<UserProfile>('/users/me');
      setFullName(res.data.fullName);
      setEmail(res.data.email);
      setDefaultCurrency(res.data.defaultCurrency);
      setAlertLeadDays(res.data.alertLeadDays);
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load profile settings.').message, 'error');
    } finally {
      setLoadingProfile(false);
    }
  }, [showToast]);

  const fetchLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await apiClient.get<PageResponse<NotificationLogEntry>>('/notifications/logs', {
        params: { page: 0, size: 20, sort: 'sentAt,desc' },
      });
      setLogs(res.data.content);
    } catch (err) {
      showToast(parseApiError(err, 'Failed to load notification logs.').message, 'error');
    } finally {
      setLoadingLogs(false);
    }
  }, [showToast]);

  useEffect(() => {
    void fetchProfile();
    void fetchLogs();
  }, [fetchProfile, fetchLogs]);

  const handleSavePreferences = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast('Full name must not be blank.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await apiClient.patch<UserProfile>('/users/me', {
        fullName: fullName.trim(),
        defaultCurrency,
        alertLeadDays,
      });
      await refreshProfile();
      setDisplayCurrency(res.data.defaultCurrency);
      showToast('Preferences saved successfully.', 'success');
    } catch (err) {
      showToast(parseApiError(err, 'Failed to update settings.').message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTriggerCheck = async () => {
    setRunningCheck(true);
    try {
      const res = await apiClient.post<NotificationRunSummary>(
        '/notifications/run-check',
        null,
        { params: { includeRollover: true } }
      );
      const { rolledOverSubscriptions, alertsDispatched, alertsSkippedAsDuplicate } = res.data;
      showToast(
        `Check complete: ${rolledOverSubscriptions} rolled over, ${alertsDispatched} alerts dispatched (${alertsSkippedAsDuplicate} duplicates skipped).`,
        'success'
      );
      await fetchLogs();
    } catch (err) {
      showToast(parseApiError(err, 'Failed to trigger reminder & rollover check.').message, 'error');
    } finally {
      setRunningCheck(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left: Profile & Alert Preferences */}
      <section className="rounded-2xl border border-slate-200 bg-white/85 p-6 shadow-xs backdrop-blur-md xl:col-span-5 dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 dark:text-indigo-300">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Profile & Alert Preferences</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Personalize your display currency and reminder lead window
            </p>
          </div>
        </div>

        {loadingProfile ? (
          <div className="space-y-4">
            <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            <div className="h-16 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : (
          <form onSubmit={handleSavePreferences} className="space-y-5">
            <div>
              <label htmlFor="settings-email" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                Email Address
              </label>
              <input
                id="settings-email"
                type="email"
                value={email}
                disabled
                className="w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="settings-name" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={100}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
            </div>

            <div>
              <label htmlFor="settings-currency" className="mb-1.5 block text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                Default Currency
              </label>
              <select
                id="settings-currency"
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="settings-lead-days" className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-300">
                  Alert Lead Days
                </label>
                <span className="tabular-nums rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-bold text-indigo-600 dark:text-indigo-300">
                  {alertLeadDays} {alertLeadDays === 1 ? 'day' : 'days'} before billing
                </span>
              </div>
              <input
                id="settings-lead-days"
                type="range"
                min={1}
                max={14}
                step={1}
                value={alertLeadDays}
                onChange={(e) => setAlertLeadDays(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-indigo-600"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>1 day</span>
                <span>7 days</span>
                <span>14 days</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving Preferences...' : 'Save Preferences'}
            </button>
          </form>
        )}
      </section>

      {/* Right: Notification & Reminder Controls + Delivery Logs */}
      <section className="flex flex-col rounded-2xl border border-slate-200 bg-white/85 shadow-xs backdrop-blur-md xl:col-span-7 dark:border-slate-800/80 dark:bg-slate-900/70">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center dark:border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 dark:text-emerald-300">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Notification & Reminder Controls</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspect idempotent alert logs or manually trigger a rollover & reminder scan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchLogs()}
              disabled={loadingLogs}
              className="rounded-xl border border-slate-300 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Refresh notification logs"
            >
              <RefreshCw className={`h-4 w-4 ${loadingLogs ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              disabled={runningCheck}
              onClick={() => void handleTriggerCheck()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-emerald-500/20 transition hover:bg-emerald-500 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {runningCheck ? 'Running Check...' : 'Trigger Test Reminder & Rollover Check'}
            </button>
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
          {loadingLogs ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              <MailCheck className="mx-auto mb-2 h-8 w-8 text-slate-400" />
              No notification logs yet. Click <strong>Trigger Test Reminder & Rollover Check</strong> to run a scan.
            </div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="flex flex-col justify-between gap-2 px-6 py-3.5 sm:flex-row sm:items-center">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {entry.subscriptionName}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        entry.alertType === 'TRIAL_EXPIRING'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {entry.alertType}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Target billing: {formatShortDate(entry.billingDateTarget)} • Sent {formatShortDate(entry.sentAt)}
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:self-auto ${
                    entry.status === 'FAILED'
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {entry.status}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
