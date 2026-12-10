package com.subtrack.dto;

import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.SubscriptionStatus;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SubscriptionRequest(
        @NotBlank(message = "Subscription name is required")
        @Size(max = 120, message = "Subscription name must not exceed 120 characters")
        String name,

        @NotBlank(message = "Category is required")
        @Size(max = 50, message = "Category must not exceed 50 characters")
        String category,

        @NotNull(message = "Amount is required")
        @Positive(message = "Amount must be greater than zero")
        @Digits(integer = 10, fraction = 2, message = "Amount must have at most 10 integer digits and 2 decimal places")
        BigDecimal amount,

        @Pattern(regexp = "^(\\s*|[A-Za-z]{3})$", message = "Currency must be a 3-letter ISO code")
        String currency,

        @NotNull(message = "Billing cycle is required")
        BillingCycle billingCycle,

        Integer customCycleDays,

        @NotNull(message = "Start date is required")
        LocalDate startDate,

        LocalDate nextBillingDate,

        SubscriptionStatus status,

        Boolean autoRenew,

        @Size(max = 5000, message = "Notes must not exceed 5000 characters")
        String notes
) {
    @AssertTrue(message = "customCycleDays must be positive when billingCycle is CUSTOM")
    public boolean isValidCustomCycleDays() {
        if (billingCycle != BillingCycle.CUSTOM) {
            return true;
        }
        return customCycleDays != null && customCycleDays > 0;
    }
}
