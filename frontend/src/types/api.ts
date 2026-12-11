export type BillingCycle = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'CUSTOM';
export type SubscriptionStatus = 'ACTIVE' | 'TRIAL' | 'PAUSED' | 'CANCELLED';
export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'SGD' | 'JPY';

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  defaultCurrency: string;
  alertLeadDays: number;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInMs: number;
  user: UserProfile;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string>;
  timestamp?: string;
}

export interface Subscription {
  id: number;
  name: string;
  category: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  customCycleDays: number | null;
  startDate: string;
  nextBillingDate: string;
  status: SubscriptionStatus;
  autoRenew: boolean;
  notes: string | null;
  monthlyEquivalent: number;
  daysUntilNextBilling: number;
  hasRecentPriceHike: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface CategorySpend {
  category: string;
  monthlyAmount: number;
  percentageOfTotal: number;
  subscriptionCount: number;
}

export interface MonthlyTrend {
  yearMonth: string;
  label: string;
  actualOrProjectedAmount: number;
  isProjected: boolean;
}

export interface AnalyticsSummary {
  currency: string;
  monthlyRecurringSpend: number;
  annualProjectedSpend: number;
  upcoming7DaysOutflow: number;
  upcoming30DaysOutflow: number;
  activeCount: number;
  trialCount: number;
  pausedCount: number;
  categoryBreakdown: CategorySpend[];
  monthlyCashFlowTrend: MonthlyTrend[];
}

export interface UpcomingAlert {
  subscriptionId: number;
  subscriptionName: string;
  category: string;
  amount: number;
  currency: string;
  nextBillingDate: string;
  daysUntilBilling: number;
  alertType: string;
  alreadyNotified: boolean;
}

export interface NotificationRunSummary {
  rolledOverSubscriptions: number;
  rolloverBillingEntriesCreated: number;
  pausedSubscriptions: number;
  alertsDispatched: number;
  alertsSkippedAsDuplicate: number;
}

export interface SubscriptionPayload {
  name: string;
  category: string;
  amount: number;
  currency?: string;
  billingCycle: BillingCycle;
  customCycleDays?: number | null;
  startDate: string;
  nextBillingDate?: string | null;
  status?: SubscriptionStatus;
  autoRenew?: boolean;
  notes?: string | null;
}

export interface BillingHistoryEntry {
  id: number;
  billedDate: string;
  amountPaid: number;
  currency: string;
  priceChanged: boolean;
  createdAt: string;
}

export interface CurrencyRatesResponse {
  base: string;
  rates: Record<string, number>;
  liveRates: boolean;
}

export type BudgetAlertLevel = 'SAFE' | 'WARNING' | 'EXCEEDED';

export interface BudgetStatus {
  id: number;
  category: string;
  monthlyLimit: number;
  currency: string;
  currentMonthlySpend: number;
  remainingAmount: number;
  utilizationPercentage: number;
  alertLevel: BudgetAlertLevel;
}

export interface BudgetUpsertPayload {
  monthlyLimit: number;
  currency?: string;
}

export interface NotificationLogEntry {
  id: number;
  subscriptionId: number;
  subscriptionName: string;
  alertType: string;
  billingDateTarget: string;
  sentAt: string;
  status: string;
}

export interface UserPreferencesPayload {
  fullName?: string;
  defaultCurrency?: string;
  alertLeadDays?: number;
}

export interface ParsedReceipt {
  name: string;
  category: string;
  amount: number;
  currency: string;
  billingCycle: BillingCycle;
  nextBillingDate: string | null;
  confidence: number;
  reasoning: string;
}

export interface OptimizationRecommendation {
  title: string;
  category: string;
  estimatedMonthlySavings: number;
  impactLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  actionSuggestion: string;
}

export interface OptimizationReport {
  totalPotentialMonthlySavings: number;
  recommendations: OptimizationRecommendation[];
}

export interface AiChatResponse {
  reply: string;
  referencedSubscriptions: string[];
}
