package com.subtrack.dto;

import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

public record SubscriptionResponse(
        Long id,
        String name,
        String category,
        BigDecimal amount,
        String currency,
        BillingCycle billingCycle,
        Integer customCycleDays,
        LocalDate startDate,
        LocalDate nextBillingDate,
        SubscriptionStatus status,
        Boolean autoRenew,
        String notes,
        BigDecimal monthlyEquivalent,
        long daysUntilNextBilling,
        boolean hasRecentPriceHike,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
    public static SubscriptionResponse from(
            Subscription subscription,
            BigDecimal monthlyEquivalent,
            boolean hasRecentPriceHike
    ) {
        long daysUntil = ChronoUnit.DAYS.between(LocalDate.now(), subscription.getNextBillingDate());
        return new SubscriptionResponse(
                subscription.getId(),
                subscription.getName(),
                subscription.getCategory(),
                subscription.getAmount(),
                subscription.getCurrency(),
                subscription.getBillingCycle(),
                subscription.getCustomCycleDays(),
                subscription.getStartDate(),
                subscription.getNextBillingDate(),
                subscription.getStatus(),
                subscription.getAutoRenew(),
                subscription.getNotes(),
                monthlyEquivalent,
                daysUntil,
                hasRecentPriceHike,
                subscription.getCreatedAt(),
                subscription.getUpdatedAt()
        );
    }
}
