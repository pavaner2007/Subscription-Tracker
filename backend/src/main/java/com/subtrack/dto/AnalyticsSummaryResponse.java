package com.subtrack.dto;

import java.math.BigDecimal;
import java.util.List;

public record AnalyticsSummaryResponse(
        String currency,
        BigDecimal monthlyRecurringSpend,
        BigDecimal annualProjectedSpend,
        BigDecimal upcoming7DaysOutflow,
        BigDecimal upcoming30DaysOutflow,
        int activeCount,
        int trialCount,
        int pausedCount,
        List<CategorySpendDto> categoryBreakdown,
        List<MonthlyTrendDto> monthlyCashFlowTrend
) {
}
