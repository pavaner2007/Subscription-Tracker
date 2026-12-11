from typing import Literal
from pydantic import BaseModel, Field


BillingCycle = Literal["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"]
ImpactLevel = Literal["HIGH", "MEDIUM", "LOW"]


class ParseReceiptRequest(BaseModel):
    rawText: str = Field(..., min_length=3, max_length=10000)


class ParseReceiptResponse(BaseModel):
    name: str
    category: str
    amount: float
    currency: str
    billingCycle: BillingCycle
    nextBillingDate: str | None = None
    confidence: float = Field(..., ge=0.0, le=1.0)
    reasoning: str


class SubscriptionSnapshot(BaseModel):
    id: int | None = None
    name: str
    category: str
    amount: float
    currency: str
    billingCycle: str
    monthlyEquivalent: float | None = None
    nextBillingDate: str | None = None
    status: str = "ACTIVE"
    autoRenew: bool = True
    hasRecentPriceHike: bool = False


class BudgetSnapshot(BaseModel):
    category: str
    monthlyLimit: float
    currency: str
    currentMonthlySpend: float | None = None
    utilizationPercentage: float | None = None
    alertLevel: str | None = None


class OptimizeRequest(BaseModel):
    defaultCurrency: str = "INR"
    subscriptions: list[SubscriptionSnapshot] = Field(default_factory=list)
    budgets: list[BudgetSnapshot] = Field(default_factory=list)


class OptimizationRecommendation(BaseModel):
    title: str
    category: str
    estimatedMonthlySavings: float
    impactLevel: ImpactLevel
    actionSuggestion: str


class OptimizeResponse(BaseModel):
    totalPotentialMonthlySavings: float
    recommendations: list[OptimizationRecommendation]


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    defaultCurrency: str = "INR"
    subscriptions: list[SubscriptionSnapshot] = Field(default_factory=list)
    budgets: list[BudgetSnapshot] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    referencedSubscriptions: list[str]
