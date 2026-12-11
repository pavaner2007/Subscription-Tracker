package com.subtrack.dto;

import com.subtrack.entity.BillingCycle;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ParsedReceiptResponse(
        String name,
        String category,
        BigDecimal amount,
        String currency,
        BillingCycle billingCycle,
        LocalDate nextBillingDate,
        double confidence,
        String reasoning
) {
}
