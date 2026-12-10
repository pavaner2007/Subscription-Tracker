package com.subtrack.dto;

public record NotificationRunSummaryResponse(
        int rolledOverSubscriptions,
        int rolloverBillingEntriesCreated,
        int pausedSubscriptions,
        int alertsDispatched,
        int alertsSkippedAsDuplicate
) {
}
