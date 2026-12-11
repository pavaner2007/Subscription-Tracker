package com.subtrack.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserPreferencesRequest(
        @Pattern(regexp = "^[A-Za-z]{3}$", message = "Default currency must be a 3-letter ISO code")
        String defaultCurrency,

        @Min(value = 0, message = "Alert lead days must be at least 0")
        @Max(value = 90, message = "Alert lead days must be at most 90")
        Integer alertLeadDays,

        @Size(min = 1, max = 100, message = "Full name must be between 1 and 100 characters")
        String fullName
) {
    public UpdateUserPreferencesRequest(String defaultCurrency, Integer alertLeadDays) {
        this(defaultCurrency, alertLeadDays, null);
    }
}
