package com.subtrack.dto;

import java.math.BigDecimal;
import java.util.List;

public record OptimizationReportResponse(
        BigDecimal totalPotentialMonthlySavings,
        List<OptimizationRecommendationDto> recommendations
) {
}
