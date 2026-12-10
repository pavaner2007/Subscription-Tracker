package com.subtrack.util;

import com.subtrack.entity.BillingCycle;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

@Component
public class BillingDateCalculator {

    private static final BigDecimal WEEKS_PER_YEAR = BigDecimal.valueOf(52);
    private static final BigDecimal MONTHS_PER_YEAR = BigDecimal.valueOf(12);
    private static final BigDecimal MONTHS_PER_QUARTER = BigDecimal.valueOf(3);
    private static final BigDecimal AVG_DAYS_PER_MONTH = new BigDecimal("30.4375");

    public LocalDate calculateNextBillingDate(LocalDate baseDate, BillingCycle cycle, Integer customCycleDays) {
        if (baseDate == null) {
            throw new IllegalArgumentException("Base date must not be null");
        }
        validateCycle(cycle, customCycleDays);

        return switch (cycle) {
            case WEEKLY -> baseDate.plusWeeks(1);
            case MONTHLY -> baseDate.plusMonths(1);
            case QUARTERLY -> baseDate.plusMonths(3);
            case YEARLY -> baseDate.plusYears(1);
            case CUSTOM -> baseDate.plusDays(customCycleDays);
        };
    }

    public LocalDate calculateInitialNextBillingDate(LocalDate startDate, BillingCycle cycle, Integer customCycleDays) {
        return calculateNextBillingDateOnOrAfter(startDate, cycle, customCycleDays, LocalDate.now());
    }

    public LocalDate calculateNextBillingDateOnOrAfter(
            LocalDate startDate,
            BillingCycle cycle,
            Integer customCycleDays,
            LocalDate referenceDate
    ) {
        if (startDate == null || referenceDate == null) {
            throw new IllegalArgumentException("Start date and reference date must not be null");
        }
        validateCycle(cycle, customCycleDays);

        if (startDate.isAfter(referenceDate)) {
            return startDate;
        }

        long step = 1;
        LocalDate candidate = advanceBySteps(startDate, cycle, customCycleDays, step);
        while (candidate.isBefore(referenceDate)) {
            step++;
            candidate = advanceBySteps(startDate, cycle, customCycleDays, step);
        }
        return candidate;
    }

    public LocalDate advanceBySteps(LocalDate baseDate, BillingCycle cycle, Integer customCycleDays, long steps) {
        if (baseDate == null) {
            throw new IllegalArgumentException("Base date must not be null");
        }
        validateCycle(cycle, customCycleDays);
        if (steps == 0) {
            return baseDate;
        }
        return switch (cycle) {
            case WEEKLY -> baseDate.plusWeeks(steps);
            case MONTHLY -> baseDate.plusMonths(steps);
            case QUARTERLY -> baseDate.plusMonths(steps * 3L);
            case YEARLY -> baseDate.plusYears(steps);
            case CUSTOM -> baseDate.plusDays(steps * customCycleDays.longValue());
        };
    }

    public BigDecimal calculateMonthlyEquivalent(BigDecimal amount, BillingCycle cycle, Integer customCycleDays) {
        if (amount == null) {
            throw new IllegalArgumentException("Amount must not be null");
        }
        validateCycle(cycle, customCycleDays);

        return switch (cycle) {
            case WEEKLY -> amount.multiply(WEEKS_PER_YEAR)
                    .divide(MONTHS_PER_YEAR, 2, RoundingMode.HALF_UP);
            case MONTHLY -> amount.setScale(2, RoundingMode.HALF_UP);
            case QUARTERLY -> amount.divide(MONTHS_PER_QUARTER, 2, RoundingMode.HALF_UP);
            case YEARLY -> amount.divide(MONTHS_PER_YEAR, 2, RoundingMode.HALF_UP);
            case CUSTOM -> amount.multiply(AVG_DAYS_PER_MONTH)
                    .divide(BigDecimal.valueOf(customCycleDays), 2, RoundingMode.HALF_UP);
        };
    }

    private void validateCycle(BillingCycle cycle, Integer customCycleDays) {
        if (cycle == null) {
            throw new IllegalArgumentException("Billing cycle must not be null");
        }
        if (cycle == BillingCycle.CUSTOM && (customCycleDays == null || customCycleDays <= 0)) {
            throw new IllegalArgumentException("customCycleDays must be greater than 0 when billingCycle is CUSTOM");
        }
    }
}
