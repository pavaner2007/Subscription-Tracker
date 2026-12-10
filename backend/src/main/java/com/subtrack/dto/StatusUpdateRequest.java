package com.subtrack.dto;

import com.subtrack.entity.SubscriptionStatus;
import jakarta.validation.constraints.NotNull;

public record StatusUpdateRequest(
        @NotNull(message = "Status is required")
        SubscriptionStatus status
) {
}
