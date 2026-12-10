package com.subtrack.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record UpcomingAlertResponse(
        Long subscriptionId,
        String subscriptionName,
        String category,
        BigDecimal amount,
        String currency,
        LocalDate nextBillingDate,
        long daysUntilBilling,
        String alertType,
        boolean alreadyNotified
) {
}
