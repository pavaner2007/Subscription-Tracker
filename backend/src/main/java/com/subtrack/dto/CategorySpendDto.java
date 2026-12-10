package com.subtrack.dto;

import java.math.BigDecimal;

public record CategorySpendDto(
        String category,
        BigDecimal monthlyAmount,
        BigDecimal percentageOfTotal,
        int subscriptionCount
) {
}
