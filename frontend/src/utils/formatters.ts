export function formatCurrency(amount: number | undefined | null, currency = 'INR'): string {
  const numeric = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
  const code = (currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(2)}`;
  }
}

export function formatCompactCurrency(amount: number | undefined | null, currency = 'INR'): string {
  const numeric = typeof amount === 'number' && !Number.isNaN(amount) ? amount : 0;
  const code = (currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(0)}`;
  }
}

export function formatShortDate(dateString: string): string {
  if (!dateString) return '—';
  const parsed = new Date(dateString + (dateString.length === 10 ? 'T00:00:00' : ''));
  if (Number.isNaN(parsed.getTime())) return dateString;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCountdown(daysUntil: number): string {
  if (daysUntil < 0) {
    const overdue = Math.abs(daysUntil);
    return overdue === 1 ? '1 day overdue' : `${overdue} days overdue`;
  }
  if (daysUntil === 0) return 'Due Today';
  if (daysUntil === 1) return 'In 1 day';
  return `In ${daysUntil} days`;
}
