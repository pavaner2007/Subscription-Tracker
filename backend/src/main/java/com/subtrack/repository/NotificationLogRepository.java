package com.subtrack.repository;

import com.subtrack.entity.NotificationLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;

public interface NotificationLogRepository extends JpaRepository<NotificationLog, Long> {

    boolean existsBySubscriptionIdAndAlertTypeAndBillingDateTarget(
            Long subscriptionId,
            String alertType,
            LocalDate billingDateTarget
    );
}
