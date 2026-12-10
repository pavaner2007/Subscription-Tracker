package com.subtrack.dto;

import com.subtrack.entity.BudgetAlertLevel;

import java.math.BigDecimal;

public record BudgetStatusResponse(
        Long id,
        String category,
        BigDecimal monthlyLimit,
        String currency,
        BigDecimal currentMonthlySpend,
        BigDecimal remainingAmount,
        BigDecimal utilizationPercentage,
        BudgetAlertLevel alertLevel
) {
}
