package com.subtrack.dto;

import java.math.BigDecimal;

public record MonthlyTrendDto(
        String yearMonth,
        String label,
        BigDecimal actualOrProjectedAmount,
        boolean isProjected
) {
}
