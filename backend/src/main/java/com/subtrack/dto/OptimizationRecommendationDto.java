package com.subtrack.dto;

import java.math.BigDecimal;

public record OptimizationRecommendationDto(
        String title,
        String category,
        BigDecimal estimatedMonthlySavings,
        String impactLevel,
        String actionSuggestion
) {
}
