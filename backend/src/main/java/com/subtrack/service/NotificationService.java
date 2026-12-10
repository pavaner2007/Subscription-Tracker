package com.subtrack.service;

import com.subtrack.dto.NotificationLogResponse;
import com.subtrack.dto.NotificationRunSummaryResponse;
import com.subtrack.dto.UpcomingAlertResponse;
import com.subtrack.entity.BillingHistory;
import com.subtrack.entity.NotificationLog;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.NotificationLogRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.security.CurrentUserProvider;
import com.subtrack.service.EmailNotificationService.NotificationEmailRequest;
import com.subtrack.util.BillingDateCalculator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;

@Service
@RequiredArgsConstructor
@Slf4j
public class NotificationService {

    public static final String ALERT_UPCOMING_RENEWAL = "UPCOMING_RENEWAL";
    public static final String ALERT_TRIAL_EXPIRING = "TRIAL_EXPIRING";
    public static final int TRIAL_GUARD_DAYS = 2;
    public static final int REMINDER_SCAN_DAYS = 14;

    private static final List<SubscriptionStatus> BILLABLE_STATUSES = List.of(
            SubscriptionStatus.ACTIVE,
            SubscriptionStatus.TRIAL
    );

    private final SubscriptionRepository subscriptionRepository;
    private final BillingHistoryRepository billingHistoryRepository;
    private final NotificationLogRepository notificationLogRepository;
    private final BillingDateCalculator billingDateCalculator;
    private final EmailNotificationService emailNotificationService;
    private final CurrentUserProvider currentUserProvider;

    @Transactional
    public RolloverResult runAutoRollover() {
        LocalDate today = LocalDate.now();
        List<Subscription> overdue = subscriptionRepository.findAllByStatusInAndNextBillingDateBefore(
                BILLABLE_STATUSES, today);
        return processAutoRollovers(overdue, today);
    }

    @Transactional
    public RolloverResult runAutoRolloverForUser(Long userId) {
        LocalDate today = LocalDate.now();
        List<Subscription> overdue = subscriptionRepository.findAllByUserIdAndStatusInAndNextBillingDateBefore(
                userId, BILLABLE_STATUSES, today);
        return processAutoRollovers(overdue, today);
    }

    @Transactional
    public ReminderResult runRenewalAndTrialReminders() {
        LocalDate today = LocalDate.now();
        List<Subscription> dueSoon = subscriptionRepository.findAllDueWithUser(
                BILLABLE_STATUSES, today, today.plusDays(REMINDER_SCAN_DAYS));
        return processReminders(dueSoon, today);
    }

    @Transactional
    public ReminderResult runRemindersForUser(Long userId) {
        LocalDate today = LocalDate.now();
        List<Subscription> dueSoon = subscriptionRepository.findAllDueForUser(
                userId, BILLABLE_STATUSES, today, today.plusDays(REMINDER_SCAN_DAYS));
        return processReminders(dueSoon, today);
    }

    @Transactional(readOnly = true)
    public List<UpcomingAlertResponse> getUpcomingAlerts() {
        User currentUser = currentUserProvider.getCurrentUser();
        LocalDate today = LocalDate.now();
        int scanDays = Math.max(REMINDER_SCAN_DAYS, currentUser.getAlertLeadDays());

        List<Subscription> candidates = subscriptionRepository.findAllDueForUser(
                currentUser.getId(), BILLABLE_STATUSES, today, today.plusDays(scanDays));

        List<UpcomingAlertResponse> upcoming = new ArrayList<>();
        for (Subscription sub : candidates) {
            long daysUntil = ChronoUnit.DAYS.between(today, sub.getNextBillingDate());
            String alertType = resolveAlertTypeIfDue(sub, currentUser, daysUntil);
            if (alertType == null) {
                continue;
            }
            boolean alreadyNotified = notificationLogRepository
                    .existsBySubscriptionIdAndAlertTypeAndBillingDateTarget(
                            sub.getId(), alertType, sub.getNextBillingDate());

            upcoming.add(new UpcomingAlertResponse(
                    sub.getId(),
                    sub.getName(),
                    sub.getCategory(),
                    sub.getAmount(),
                    sub.getCurrency(),
                    sub.getNextBillingDate(),
                    daysUntil,
                    alertType,
                    alreadyNotified
            ));
        }
        return upcoming;
    }

    @Transactional(readOnly = true)
    public Page<NotificationLogResponse> getNotificationLogs(Pageable pageable) {
        User currentUser = currentUserProvider.getCurrentUser();
        return notificationLogRepository.findAllBySubscriptionUserId(currentUser.getId(), pageable)
                .map(NotificationLogResponse::from);
    }

    @Transactional
    public NotificationRunSummaryResponse runManualCheck(boolean includeRollover) {
        User currentUser = currentUserProvider.getCurrentUser();
        RolloverResult rollover = includeRollover
                ? runAutoRolloverForUser(currentUser.getId())
                : new RolloverResult(0, 0, 0);
        ReminderResult reminders = runRemindersForUser(currentUser.getId());

        return new NotificationRunSummaryResponse(
                rollover.rolledOverSubscriptions(),
                rollover.billingEntriesCreated(),
                rollover.pausedSubscriptions(),
                reminders.alertsDispatched(),
                reminders.alertsSkippedAsDuplicate()
        );
    }

    private RolloverResult processAutoRollovers(List<Subscription> overdueSubscriptions, LocalDate today) {
        int rolledOverSubscriptions = 0;
        int billingEntriesCreated = 0;
        int pausedSubscriptions = 0;

        for (Subscription sub : overdueSubscriptions) {
            boolean wasRolledOver = false;
            while (sub.getNextBillingDate().isBefore(today)) {
                if (Boolean.TRUE.equals(sub.getAutoRenew())) {
                    billingHistoryRepository.save(BillingHistory.builder()
                            .subscription(sub)
                            .billedDate(sub.getNextBillingDate())
                            .amountPaid(sub.getAmount())
                            .currency(sub.getCurrency())
                            .priceChanged(Boolean.FALSE)
                            .build());
                    billingEntriesCreated++;
                    wasRolledOver = true;

                    if (sub.getStatus() == SubscriptionStatus.TRIAL) {
                        sub.setStatus(SubscriptionStatus.ACTIVE);
                    }

                    LocalDate advancedDate = billingDateCalculator.calculateNextBillingDate(
                            sub.getNextBillingDate(),
                            sub.getBillingCycle(),
                            sub.getCustomCycleDays()
                    );
                    sub.setNextBillingDate(advancedDate);
                } else {
                    sub.setStatus(SubscriptionStatus.PAUSED);
                    pausedSubscriptions++;
                    break;
                }
            }
            if (wasRolledOver) {
                rolledOverSubscriptions++;
            }
            subscriptionRepository.save(sub);
        }

        return new RolloverResult(rolledOverSubscriptions, billingEntriesCreated, pausedSubscriptions);
    }

    private ReminderResult processReminders(List<Subscription> dueSubscriptions, LocalDate today) {
        List<PendingAlert> pendingAlerts = new ArrayList<>();
        int skippedDuplicates = 0;

        for (Subscription sub : dueSubscriptions) {
            User owner = sub.getUser();
            long daysUntil = ChronoUnit.DAYS.between(today, sub.getNextBillingDate());
            String alertType = resolveAlertTypeIfDue(sub, owner, daysUntil);
            if (alertType == null) {
                continue;
            }

            boolean alreadyLogged = notificationLogRepository
                    .existsBySubscriptionIdAndAlertTypeAndBillingDateTarget(
                            sub.getId(), alertType, sub.getNextBillingDate());
            if (alreadyLogged) {
                skippedDuplicates++;
                continue;
            }

            NotificationEmailRequest emailRequest = new NotificationEmailRequest(
                    owner.getEmail(),
                    owner.getFullName(),
                    sub.getName(),
                    sub.getCategory(),
                    sub.getAmount(),
                    sub.getCurrency(),
                    sub.getNextBillingDate(),
                    daysUntil,
                    alertType
            );
            CompletableFuture<String> dispatchFuture = emailNotificationService.sendNotificationEmail(emailRequest);
            pendingAlerts.add(new PendingAlert(sub, alertType, sub.getNextBillingDate(), dispatchFuture));
        }

        int dispatched = 0;
        for (PendingAlert pending : pendingAlerts) {
            String deliveryStatus = pending.dispatchFuture().join();
            try {
                notificationLogRepository.saveAndFlush(NotificationLog.builder()
                        .subscription(pending.subscription())
                        .alertType(pending.alertType())
                        .billingDateTarget(pending.billingDateTarget())
                        .sentAt(LocalDateTime.now())
                        .status(deliveryStatus)
                        .build());
                dispatched++;
            } catch (DataIntegrityViolationException ex) {
                log.debug("Skipped duplicate notification log for subscription {} ({} on {})",
                        pending.subscription().getId(), pending.alertType(), pending.billingDateTarget());
                skippedDuplicates++;
            }
        }

        return new ReminderResult(dispatched, skippedDuplicates);
    }

    private String resolveAlertTypeIfDue(Subscription sub, User user, long daysUntilBilling) {
        if (daysUntilBilling < 0) {
            return null;
        }
        if (sub.getStatus() == SubscriptionStatus.TRIAL) {
            return daysUntilBilling <= TRIAL_GUARD_DAYS ? ALERT_TRIAL_EXPIRING : null;
        }
        if (sub.getStatus() == SubscriptionStatus.ACTIVE) {
            int leadDays = user.getAlertLeadDays() != null ? user.getAlertLeadDays() : 3;
            return daysUntilBilling <= leadDays ? ALERT_UPCOMING_RENEWAL : null;
        }
        return null;
    }

    public record RolloverResult(int rolledOverSubscriptions, int billingEntriesCreated, int pausedSubscriptions) {
    }

    public record ReminderResult(int alertsDispatched, int alertsSkippedAsDuplicate) {
    }

    private record PendingAlert(
            Subscription subscription,
            String alertType,
            LocalDate billingDateTarget,
            CompletableFuture<String> dispatchFuture
    ) {
    }
}
