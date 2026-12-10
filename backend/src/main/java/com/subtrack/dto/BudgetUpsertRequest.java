package com.subtrack.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public record BudgetUpsertRequest(
        @NotNull(message = "Monthly limit is required")
        @Positive(message = "Monthly limit must be greater than zero")
        @Digits(integer = 10, fraction = 2, message = "Monthly limit must have at most 10 integer digits and 2 decimal places")
        BigDecimal monthlyLimit,

        @Pattern(regexp = "^(\\s*|[A-Za-z]{3})$", message = "Currency must be a 3-letter ISO code")
        String currency
) {
}
