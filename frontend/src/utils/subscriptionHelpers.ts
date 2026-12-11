import type { BillingCycle, Subscription, SubscriptionStatus } from '../types/api';

export const SUBSCRIPTION_CATEGORIES = [
  'Entertainment',
  'Cloud & DevTools',
  'AI & Productivity',
  'Fitness & Health',
  'Utilities',
  'Education',
  'Other',
] as const;

export const SUPPORTED_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY'] as const;

export interface ServicePreset {
  label: string;
  name: string;
  category: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
}

export const SERVICE_PRESETS: ServicePreset[] = [
  {
    label: 'Netflix ₹649/mo',
    name: 'Netflix',
    category: 'Entertainment',
    amount: 649,
    currency: 'INR',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'Spotify ₹119/mo',
    name: 'Spotify',
    category: 'Entertainment',
    amount: 119,
    currency: 'INR',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'ChatGPT Plus $20/mo',
    name: 'ChatGPT Plus',
    category: 'AI & Productivity',
    amount: 20,
    currency: 'USD',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'AWS Cloud $15/mo',
    name: 'AWS Cloud',
    category: 'Cloud & DevTools',
    amount: 15,
    currency: 'USD',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'GitHub Copilot $10/mo',
    name: 'GitHub Copilot',
    category: 'Cloud & DevTools',
    amount: 10,
    currency: 'USD',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'YouTube Premium ₹149/mo',
    name: 'YouTube Premium',
    category: 'Entertainment',
    amount: 149,
    currency: 'INR',
    billingCycle: 'MONTHLY',
  },
  {
    label: 'Cult.fit ₹1,250/mo',
    name: 'Cult.fit',
    category: 'Fitness & Health',
    amount: 1250,
    currency: 'INR',
    billingCycle: 'MONTHLY',
  },
];

export function calculateMonthlyEquivalent(
  amount: number,
  cycle: BillingCycle,
  customCycleDays?: number | null
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  let monthly = 0;
  switch (cycle) {
    case 'WEEKLY':
      monthly = (amount * 52) / 12;
      break;
    case 'MONTHLY':
      monthly = amount;
      break;
    case 'QUARTERLY':
      monthly = amount / 3;
      break;
    case 'YEARLY':
      monthly = amount / 12;
      break;
    case 'CUSTOM':
      if (!customCycleDays || customCycleDays <= 0) return 0;
      monthly = (amount * 30.4375) / customCycleDays;
      break;
  }
  return Math.round(monthly * 100) / 100;
}

export function formatCycleShort(cycle: BillingCycle, customCycleDays?: number | null): string {
  switch (cycle) {
    case 'WEEKLY':
      return '/ wk';
    case 'MONTHLY':
      return '/ mo';
    case 'QUARTERLY':
      return '/ qtr';
    case 'YEARLY':
      return '/ yr';
    case 'CUSTOM':
      return customCycleDays ? `/ ${customCycleDays}d` : '/ custom';
  }
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-sky-500 to-blue-600',
  'from-fuchsia-500 to-purple-600',
];

export function getBrandAvatarGradient(name: string): string {
  if (!name) return AVATAR_GRADIENTS[0];
  let sum = 0;
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i);
  }
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length];
}

export function getStatusBadgeStyle(status: SubscriptionStatus): string {
  switch (status) {
    case 'ACTIVE':
      return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
    case 'TRIAL':
      return 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-300';
    case 'PAUSED':
      return 'border-slate-400/30 bg-slate-500/15 text-slate-600 dark:text-slate-300';
    case 'CANCELLED':
      return 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-300';
  }
}

export function getCategoryPillColor(category: string): string {
  const key = category.toLowerCase();
  if (key.includes('entertainment')) return 'bg-violet-500/15 text-violet-700 border-violet-500/30 dark:text-violet-300';
  if (key.includes('cloud') || key.includes('dev')) return 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:text-sky-300';
  if (key.includes('ai') || key.includes('productivity')) return 'bg-indigo-500/15 text-indigo-700 border-indigo-500/30 dark:text-indigo-300';
  if (key.includes('fitness') || key.includes('health')) return 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300';
  if (key.includes('utilit')) return 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300';
  if (key.includes('education')) return 'bg-pink-500/15 text-pink-700 border-pink-500/30 dark:text-pink-300';
  return 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300';
}

export function toIsoDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addMonthsClamped(base: Date, monthsToAdd: number): Date {
  const targetMonthIndex = base.getMonth() + monthsToAdd;
  const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(base.getDate(), lastDayOfTargetMonth);
  return new Date(targetYear, normalizedMonth, clampedDay);
}

function advanceDateByCycles(
  base: Date,
  cycle: BillingCycle,
  customCycleDays: number | null,
  steps: number
): Date {
  switch (cycle) {
    case 'WEEKLY':
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() + steps * 7);
    case 'MONTHLY':
      return addMonthsClamped(base, steps);
    case 'QUARTERLY':
      return addMonthsClamped(base, steps * 3);
    case 'YEARLY':
      return addMonthsClamped(base, steps * 12);
    case 'CUSTOM': {
      const days = customCycleDays && customCycleDays > 0 ? customCycleDays : 30;
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() + steps * days);
    }
  }
}

export function projectSubscriptionsForMonth(
  subscriptions: Subscription[],
  year: number,
  monthIndex: number
): Map<string, Subscription[]> {
  const monthStart = new Date(year, monthIndex, 1);
  const monthEnd = new Date(year, monthIndex + 1, 0);
  const byDate = new Map<string, Subscription[]>();

  for (const sub of subscriptions) {
    if (sub.status !== 'ACTIVE' && sub.status !== 'TRIAL') {
      continue;
    }

    const baseDate = parseIsoDate(sub.nextBillingDate);
    if (Number.isNaN(baseDate.getTime())) continue;

    if (!sub.autoRenew) {
      if (baseDate >= monthStart && baseDate <= monthEnd) {
        const key = toIsoDateString(baseDate);
        const list = byDate.get(key) ?? [];
        list.push(sub);
        byDate.set(key, list);
      }
      continue;
    }

    let step = 0;
    let candidate = baseDate;
    const maxSteps = 500;

    while (candidate <= monthEnd && step < maxSteps) {
      if (candidate >= monthStart) {
        const key = toIsoDateString(candidate);
        const list = byDate.get(key) ?? [];
        list.push(sub);
        byDate.set(key, list);
      }
      step++;
      candidate = advanceDateByCycles(baseDate, sub.billingCycle, sub.customCycleDays, step);
    }
  }

  return byDate;
}

export function convertAmountUsingRates(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  ratesFromBase: Record<string, number> | null
): number {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to || !ratesFromBase) return amount;

  // ratesFromBase maps target -> rate when base is `toCurrency` (e.g. base=INR, rates.USD = 0.011834)
  const fromRatePerBase = ratesFromBase[from];
  if (!fromRatePerBase || fromRatePerBase <= 0) return amount;
  return amount / fromRatePerBase;
}
