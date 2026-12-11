import { AlertCircle, Calculator, ChevronDown, ChevronUp, FileText, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, parseApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  BillingCycle,
  ParsedReceipt,
  Subscription,
  SubscriptionPayload,
  SubscriptionStatus,
} from '../types/api';
import { formatCurrency } from '../utils/formatters';
import {
  calculateMonthlyEquivalent,
  SERVICE_PRESETS,
  SUBSCRIPTION_CATEGORIES,
  SUPPORTED_CURRENCIES,
  toIsoDateString,
  type ServicePreset,
} from '../utils/subscriptionHelpers';

interface SubscriptionFormDrawerProps {
  isOpen: boolean;
  subscription: Subscription | null;
  onClose: () => void;
  onSaved: (saved: Subscription, isEdit: boolean) => void;
}

const BILLING_CYCLES: Array<{ value: BillingCycle; label: string }> = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'CUSTOM', label: 'Custom Days' },
];

const STATUS_OPTIONS: Array<{ value: SubscriptionStatus; label: string }> = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'TRIAL', label: 'Trial' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function SubscriptionFormDrawer({ isOpen, subscription, onClose, onSaved }: SubscriptionFormDrawerProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(subscription);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(SUBSCRIPTION_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [customCycleDays, setCustomCycleDays] = useState('');
  const [startDate, setStartDate] = useState(() => toIsoDateString(new Date()));
  const [nextBillingDate, setNextBillingDate] = useState('');
  const [status, setStatus] = useState<SubscriptionStatus>('ACTIVE');
  const [autoRenew, setAutoRenew] = useState(true);
  const [notes, setNotes] = useState('');
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Magic AI receipt parser state
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptText, setReceiptText] = useState('');
  const [parsingReceipt, setParsingReceipt] = useState(false);
  const [aiParseNote, setAiParseNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setFieldErrors({});
    setActivePreset(null);
    setReceiptOpen(false);
    setReceiptText('');
    setAiParseNote(null);

    if (subscription) {
      setName(subscription.name);
      setCategory(subscription.category);
      setAmount(String(subscription.amount));
      setCurrency(subscription.currency);
      setBillingCycle(subscription.billingCycle);
      setCustomCycleDays(subscription.customCycleDays ? String(subscription.customCycleDays) : '');
      setStartDate(subscription.startDate);
      setNextBillingDate(subscription.nextBillingDate || '');
      setStatus(subscription.status);
      setAutoRenew(subscription.autoRenew);
      setNotes(subscription.notes ?? '');
    } else {
      setName('');
      setCategory(SUBSCRIPTION_CATEGORIES[0]);
      setAmount('');
      setCurrency(user?.defaultCurrency || 'INR');
      setBillingCycle('MONTHLY');
      setCustomCycleDays('');
      setStartDate(toIsoDateString(new Date()));
      setNextBillingDate('');
      setStatus('ACTIVE');
      setAutoRenew(true);
      setNotes('');
    }
  }, [isOpen, subscription, user?.defaultCurrency]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const categoryOptions = useMemo(() => {
    const base = [...SUBSCRIPTION_CATEGORIES] as string[];
    if (category && !base.includes(category)) {
      base.push(category);
    }
    return base;
  }, [category]);

  const numericAmount = Number.parseFloat(amount);
  const numericCustomDays = Number.parseInt(customCycleDays, 10);
  const previewMonthlyCost = calculateMonthlyEquivalent(
    numericAmount,
    billingCycle,
    Number.isNaN(numericCustomDays) ? null : numericCustomDays
  );
  const previewAnnualCost = Math.round(previewMonthlyCost * 12 * 100) / 100;

  const applyPreset = (preset: ServicePreset) => {
    setActivePreset(preset.label);
    setName(preset.name);
    setCategory(preset.category);
    setAmount(String(preset.amount));
    setCurrency(preset.currency);
    setBillingCycle(preset.billingCycle);
    setCustomCycleDays('');
    setFieldErrors({});
    setErrorMessage(null);
  };

  const handleParseReceipt = async () => {
    if (!receiptText.trim()) {
      showToast('Paste an email receipt or invoice snippet first.', 'error');
      return;
    }
    setParsingReceipt(true);
    setAiParseNote(null);
    try {
      const response = await apiClient.post<ParsedReceipt>('/ai/parse-receipt', {
        rawText: receiptText.trim(),
      });
      const parsed = response.data;
      setName(parsed.name);
      setCategory(parsed.category);
      setAmount(String(parsed.amount));
      setCurrency(parsed.currency);
      setBillingCycle(parsed.billingCycle);
      if (parsed.nextBillingDate) {
        setNextBillingDate(parsed.nextBillingDate);
      }
      setActivePreset(null);
      setFieldErrors({});
      setAiParseNote(
        `AI (${Math.round(parsed.confidence * 100)}% confidence): ${parsed.reasoning}`
      );
      showToast(`Auto-filled "${parsed.name}" from receipt!`, 'success');
    } catch (err) {
      showToast(parseApiError(err, 'Unable to parse receipt with AI.').message, 'error');
    } finally {
      setParsingReceipt(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (!name.trim()) localErrors.name = 'Subscription name is required';
    if (!category.trim()) localErrors.category = 'Category is required';
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      localErrors.amount = 'Amount must be greater than 0';
    }
    if (billingCycle === 'CUSTOM' && (!Number.isInteger(numericCustomDays) || numericCustomDays <= 0)) {
      localErrors.customCycleDays = 'Enter positive custom cycle days';
    }
    if (!startDate) localErrors.startDate = 'Start date is required';

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    const payload: SubscriptionPayload = {
      name: name.trim(),
      category: category.trim(),
      amount: Math.round(numericAmount * 100) / 100,
      currency,
      billingCycle,
      customCycleDays: billingCycle === 'CUSTOM' ? numericCustomDays : null,
      startDate,
      nextBillingDate: nextBillingDate.trim() ? nextBillingDate.trim() : null,
      status,
      autoRenew,
      notes: notes.trim() ? notes.trim() : null,
    };

    setSubmitting(true);
    try {
      const response = isEdit && subscription
        ? await apiClient.put<Subscription>(`/subscriptions/${subscription.id}`, payload)
        : await apiClient.post<Subscription>('/subscriptions', payload);

      const saved = response.data;
      if (isEdit && subscription && saved.amount > subscription.amount) {
        showToast(`Updated "${saved.name}" and logged a price hike in billing history.`, 'info');
      } else {
        showToast(
          isEdit ? `Updated "${saved.name}".` : `Added "${saved.name}" to your subscriptions.`,
          'success'
        );
      }
      onSaved(saved, isEdit);
      onClose();
    } catch (err) {
      const parsed = parseApiError(err, 'Unable to save subscription.');
      setErrorMessage(parsed.message);
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? 'Edit Subscription' : 'Add Subscription'}
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {isEdit ? `Edit ${subscription?.name}` : 'Add Subscription'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isEdit
                ? 'Increasing the amount automatically logs a price-hike entry.'
                : 'Use a 1-click preset or enter custom subscription details.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form id="subscription-form" onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5" noValidate>
          {/* Magic Receipt Paste (Add Mode) */}
          {!isEdit && (
            <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5">
              <button
                type="button"
                onClick={() => setReceiptOpen((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-indigo-600 dark:text-indigo-300"
              >
                <span className="inline-flex items-center gap-2">
                  <Wand2 className="h-3.5 w-3.5" />
                  Paste Email Receipt to Auto-Fill
                </span>
                {receiptOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {receiptOpen && (
                <div className="space-y-2.5 border-t border-indigo-500/20 px-4 py-3">
                  <textarea
                    rows={3}
                    value={receiptText}
                    onChange={(e) => setReceiptText(e.target.value)}
                    placeholder="e.g. Thank you for subscribing to ChatGPT Plus. Charged $20.00 monthly. Next billing date: 2027-01-15."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setReceiptText(
                          'Receipt from ChatGPT Plus (OpenAI): Charged $20.00 USD monthly on 2026-12-11. Next billing date: 2027-01-11.'
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-indigo-500 dark:text-slate-400"
                    >
                      <FileText className="h-3 w-3" />
                      Try Sample Receipt
                    </button>
                    <button
                      type="button"
                      disabled={parsingReceipt}
                      onClick={() => void handleParseReceipt()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      {parsingReceipt ? 'Parsing...' : 'Auto-Fill with AI'}
                    </button>
                  </div>
                  {aiParseNote && (
                    <p className="rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                      {aiParseNote}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 1-Click Service Presets (Add Mode) */}
          {!isEdit && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                1-Click Presets
              </div>
              <div className="flex flex-wrap gap-2">
                {SERVICE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      activePreset === preset.label
                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-400/60 hover:bg-indigo-500/10 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Cost Preview Banner */}
          <div className="rounded-2xl border border-indigo-500/25 bg-gradient-to-r from-indigo-500/10 via-indigo-500/5 to-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
              <Calculator className="h-3.5 w-3.5" />
              Live Cost Preview
            </div>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Normalized Monthly</div>
                <div className="tabular-nums text-lg font-bold text-slate-900 dark:text-white">
                  {formatCurrency(previewMonthlyCost, currency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Annualized Cost</div>
                <div className="tabular-nums text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(previewAnnualCost, currency)}
                </div>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="sub-name" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Service Name
              </label>
              <input
                id="sub-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Netflix, ChatGPT Plus"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
              {fieldErrors.name && <p className="mt-1 text-xs text-rose-500">{fieldErrors.name}</p>}
            </div>

            <div>
              <label htmlFor="sub-category" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Category
              </label>
              <select
                id="sub-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              >
                {categoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {fieldErrors.category && <p className="mt-1 text-xs text-rose-500">{fieldErrors.category}</p>}
            </div>

            <div>
              <label htmlFor="sub-status" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Status
              </label>
              <select
                id="sub-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as SubscriptionStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              >
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sub-amount" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Amount
              </label>
              <input
                id="sub-amount"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="649.00"
                className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
              {fieldErrors.amount && <p className="mt-1 text-xs text-rose-500">{fieldErrors.amount}</p>}
            </div>

            <div>
              <label htmlFor="sub-currency" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Currency
              </label>
              <select
                id="sub-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sub-cycle" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Billing Cycle
              </label>
              <select
                id="sub-cycle"
                value={billingCycle}
                onChange={(e) => setBillingCycle(e.target.value as BillingCycle)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              >
                {BILLING_CYCLES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            {billingCycle === 'CUSTOM' && (
              <div>
                <label htmlFor="sub-custom-days" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                  Custom Cycle (Days)
                </label>
                <input
                  id="sub-custom-days"
                  type="number"
                  min="1"
                  step="1"
                  value={customCycleDays}
                  onChange={(e) => setCustomCycleDays(e.target.value)}
                  placeholder="e.g. 45"
                  className="tabular-nums w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
                />
                {fieldErrors.customCycleDays && <p className="mt-1 text-xs text-rose-500">{fieldErrors.customCycleDays}</p>}
              </div>
            )}

            <div>
              <label htmlFor="sub-start-date" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Start Date
              </label>
              <input
                id="sub-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
              {fieldErrors.startDate && <p className="mt-1 text-xs text-rose-500">{fieldErrors.startDate}</p>}
            </div>

            <div>
              <label htmlFor="sub-next-date" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Next Billing Date (Optional)
              </label>
              <input
                id="sub-next-date"
                type="date"
                value={nextBillingDate}
                onChange={(e) => setNextBillingDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Leave blank to auto-calculate from start date.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 sm:col-span-2 dark:border-slate-800">
              <div>
                <div className="text-sm font-semibold">Auto-Renew Enabled</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Automatically roll over billing cycles instead of pausing when due.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoRenew}
                onClick={() => setAutoRenew((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  autoRenew ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                    autoRenew ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="sub-notes" className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                Notes (Optional)
              </label>
              <textarea
                id="sub-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Plan tier, shared members, or cancellation reminders..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950/70"
              />
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="subscription-form"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Subscription'}
          </button>
        </div>
      </div>
    </div>
  );
}
