package com.subtrack.scheduler;

import com.subtrack.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class SubscriptionScheduler {

    private final NotificationService notificationService;

    @Scheduled(cron = "0 5 0 * * *")
    public void runDailyAutoRollover() {
        NotificationService.RolloverResult result = notificationService.runAutoRollover();
        log.info("Daily auto-rollover completed: rolledOver={}, billingEntries={}, paused={}",
                result.rolledOverSubscriptions(), result.billingEntriesCreated(), result.pausedSubscriptions());
    }

    @Scheduled(cron = "0 0 8 * * *")
    public void runDailyRenewalAndTrialReminders() {
        NotificationService.ReminderResult result = notificationService.runRenewalAndTrialReminders();
        log.info("Daily renewal reminder job completed: dispatched={}, skippedDuplicates={}",
                result.alertsDispatched(), result.alertsSkippedAsDuplicate());
    }
}
