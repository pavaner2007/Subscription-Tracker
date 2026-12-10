package com.subtrack.dto;

import com.subtrack.entity.NotificationLog;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record NotificationLogResponse(
        Long id,
        Long subscriptionId,
        String subscriptionName,
        String alertType,
        LocalDate billingDateTarget,
        LocalDateTime sentAt,
        String status
) {
    public static NotificationLogResponse from(NotificationLog log) {
        return new NotificationLogResponse(
                log.getId(),
                log.getSubscription().getId(),
                log.getSubscription().getName(),
                log.getAlertType(),
                log.getBillingDateTarget(),
                log.getSentAt(),
                log.getStatus()
        );
    }
}
