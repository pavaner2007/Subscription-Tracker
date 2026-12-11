package com.subtrack.service;

import com.subtrack.dto.BillingHistoryResponse;
import com.subtrack.dto.StatusUpdateRequest;
import com.subtrack.dto.SubscriptionRequest;
import com.subtrack.dto.SubscriptionResponse;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.BillingHistory;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.exception.ResourceNotFoundException;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.security.CurrentUserProvider;
import com.subtrack.util.BillingDateCalculator;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final BillingHistoryRepository billingHistoryRepository;
    private final CurrentUserProvider currentUserProvider;
    private final BillingDateCalculator billingDateCalculator;

    @Transactional
    public SubscriptionResponse createSubscription(SubscriptionRequest request) {
        User currentUser = currentUserProvider.getCurrentUser();

        Integer customDays = resolveCustomCycleDays(request.billingCycle(), request.customCycleDays());
        LocalDate nextBillingDate = request.nextBillingDate() != null
                ? request.nextBillingDate()
                : billingDateCalculator.calculateInitialNextBillingDate(
                        request.startDate(), request.billingCycle(), customDays);

        String currency = resolveCurrency(request.currency(), currentUser.getDefaultCurrency());
        SubscriptionStatus status = request.status() != null ? request.status() : SubscriptionStatus.ACTIVE;
        Boolean autoRenew = request.autoRenew() != null ? request.autoRenew() : Boolean.TRUE;

        Subscription subscription = Subscription.builder()
                .user(currentUser)
                .name(request.name().trim())
                .category(request.category().trim())
                .amount(request.amount())
                .currency(currency)
                .billingCycle(request.billingCycle())
                .customCycleDays(customDays)
                .startDate(request.startDate())
                .nextBillingDate(nextBillingDate)
                .status(status)
                .autoRenew(autoRenew)
                .notes(trimToNull(request.notes()))
                .build();

        Subscription saved = subscriptionRepository.save(subscription);

        billingHistoryRepository.save(BillingHistory.builder()
                .subscription(saved)
                .billedDate(saved.getStartDate())
                .amountPaid(saved.getAmount())
                .currency(saved.getCurrency())
                .priceChanged(Boolean.FALSE)
                .build());

        return toResponse(saved, false);
    }

    @Transactional(readOnly = true)
    public Page<SubscriptionResponse> getSubscriptions(
            SubscriptionStatus status,
            String category,
            String search,
            Pageable pageable
    ) {
        User currentUser = currentUserProvider.getCurrentUser();
        Specification<Subscription> spec = buildFilterSpecification(currentUser.getId(), status, category, search);
        return subscriptionRepository.findAll(spec, pageable).map(this::toResponse);
    }

    @Transactional(readOnly = true)
    public SubscriptionResponse getSubscriptionById(Long subscriptionId) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());
        return toResponse(subscription);
    }

    @Transactional
    public SubscriptionResponse updateSubscription(Long subscriptionId, SubscriptionRequest request) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());

        BigDecimal previousAmount = subscription.getAmount();
        Integer customDays = resolveCustomCycleDays(request.billingCycle(), request.customCycleDays());
        LocalDate nextBillingDate = request.nextBillingDate() != null
                ? request.nextBillingDate()
                : billingDateCalculator.calculateInitialNextBillingDate(
                        request.startDate(), request.billingCycle(), customDays);

        subscription.setName(request.name().trim());
        subscription.setCategory(request.category().trim());
        subscription.setAmount(request.amount());
        subscription.setCurrency(resolveCurrency(request.currency(), currentUser.getDefaultCurrency()));
        subscription.setBillingCycle(request.billingCycle());
        subscription.setCustomCycleDays(customDays);
        subscription.setStartDate(request.startDate());
        subscription.setNextBillingDate(nextBillingDate);
        if (request.status() != null) {
            subscription.setStatus(request.status());
        }
        if (request.autoRenew() != null) {
            subscription.setAutoRenew(request.autoRenew());
        }
        subscription.setNotes(trimToNull(request.notes()));

        Subscription updated = subscriptionRepository.save(subscription);

        boolean priceHiked = updated.getAmount().compareTo(previousAmount) > 0;
        if (priceHiked) {
            billingHistoryRepository.save(BillingHistory.builder()
                    .subscription(updated)
                    .billedDate(LocalDate.now())
                    .amountPaid(updated.getAmount())
                    .currency(updated.getCurrency())
                    .priceChanged(Boolean.TRUE)
                    .build());
            return toResponse(updated, true);
        }

        return toResponse(updated);
    }

    @Transactional
    public SubscriptionResponse updateStatus(Long subscriptionId, StatusUpdateRequest request) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());

        SubscriptionStatus previousStatus = subscription.getStatus();
        SubscriptionStatus newStatus = request.status();
        subscription.setStatus(newStatus);

        boolean isResumingFromPaused = previousStatus == SubscriptionStatus.PAUSED
                && (newStatus == SubscriptionStatus.ACTIVE || newStatus == SubscriptionStatus.TRIAL);
        if (isResumingFromPaused && subscription.getNextBillingDate().isBefore(LocalDate.now())) {
            LocalDate recalculated = billingDateCalculator.calculateNextBillingDate(
                    LocalDate.now(),
                    subscription.getBillingCycle(),
                    subscription.getCustomCycleDays()
            );
            subscription.setNextBillingDate(recalculated);
        }

        Subscription updated = subscriptionRepository.save(subscription);
        return toResponse(updated);
    }

    @Transactional
    public SubscriptionResponse recordManualRenewal(Long subscriptionId) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());

        billingHistoryRepository.save(BillingHistory.builder()
                .subscription(subscription)
                .billedDate(LocalDate.now())
                .amountPaid(subscription.getAmount())
                .currency(subscription.getCurrency())
                .priceChanged(Boolean.FALSE)
                .build());

        if (subscription.getStatus() == SubscriptionStatus.TRIAL) {
            subscription.setStatus(SubscriptionStatus.ACTIVE);
        }

        LocalDate advancedDate = billingDateCalculator.calculateNextBillingDate(
                subscription.getNextBillingDate(),
                subscription.getBillingCycle(),
                subscription.getCustomCycleDays()
        );
        subscription.setNextBillingDate(advancedDate);

        Subscription updated = subscriptionRepository.save(subscription);
        return toResponse(updated, false);
    }

    @Transactional
    public void deleteSubscription(Long subscriptionId) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());
        subscriptionRepository.delete(subscription);
    }

    @Transactional(readOnly = true)
    public List<BillingHistoryResponse> getBillingHistory(Long subscriptionId) {
        User currentUser = currentUserProvider.getCurrentUser();
        Subscription subscription = findOwnedSubscription(subscriptionId, currentUser.getId());
        return billingHistoryRepository
                .findAllBySubscriptionIdOrderByBilledDateDescIdDesc(subscription.getId())
                .stream()
                .map(BillingHistoryResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public String exportSubscriptionsCsv() {
        User currentUser = currentUserProvider.getCurrentUser();
        List<Subscription> subscriptions = subscriptionRepository
                .findAllByUserIdOrderByNextBillingDateAsc(currentUser.getId());

        StringBuilder csv = new StringBuilder();
        csv.append("Name,Category,Amount,Currency,BillingCycle,MonthlyEquivalent,NextBillingDate,Status,AutoRenew,Notes\n");
        for (Subscription sub : subscriptions) {
            BigDecimal monthlyEquivalent = billingDateCalculator.calculateMonthlyEquivalent(
                    sub.getAmount(),
                    sub.getBillingCycle(),
                    sub.getCustomCycleDays()
            );
            csv.append(escapeCsv(sub.getName())).append(',')
                    .append(escapeCsv(sub.getCategory())).append(',')
                    .append(sub.getAmount().toPlainString()).append(',')
                    .append(escapeCsv(sub.getCurrency())).append(',')
                    .append(sub.getBillingCycle().name()).append(',')
                    .append(monthlyEquivalent.toPlainString()).append(',')
                    .append(sub.getNextBillingDate()).append(',')
                    .append(sub.getStatus().name()).append(',')
                    .append(Boolean.TRUE.equals(sub.getAutoRenew())).append(',')
                    .append(escapeCsv(sub.getNotes()))
                    .append('\n');
        }
        return csv.toString();
    }

    private String escapeCsv(String value) {
        if (value == null) {
            return "";
        }
        boolean needsQuoting = value.contains(",")
                || value.contains("\"")
                || value.contains("\n")
                || value.contains("\r");
        if (!needsQuoting) {
            return value;
        }
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }

    private Subscription findOwnedSubscription(Long subscriptionId, Long userId) {
        return subscriptionRepository.findByIdAndUserId(subscriptionId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription not found with id: " + subscriptionId));
    }

    private Specification<Subscription> buildFilterSpecification(
            Long userId,
            SubscriptionStatus status,
            String category,
            String search
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("user").get("id"), userId));

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (category != null && !category.isBlank()) {
                predicates.add(cb.equal(
                        cb.lower(root.get("category")),
                        category.trim().toLowerCase(Locale.ROOT)
                ));
            }
            if (search != null && !search.isBlank()) {
                predicates.add(cb.like(
                        cb.lower(root.get("name")),
                        "%" + search.trim().toLowerCase(Locale.ROOT) + "%"
                ));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private SubscriptionResponse toResponse(Subscription subscription) {
        boolean hasRecentPriceHike = billingHistoryRepository
                .findFirstBySubscriptionIdOrderByBilledDateDescIdDesc(subscription.getId())
                .map(history -> Boolean.TRUE.equals(history.getPriceChanged()))
                .orElse(false);
        return toResponse(subscription, hasRecentPriceHike);
    }

    private SubscriptionResponse toResponse(Subscription subscription, boolean hasRecentPriceHike) {
        BigDecimal monthlyEquivalent = billingDateCalculator.calculateMonthlyEquivalent(
                subscription.getAmount(),
                subscription.getBillingCycle(),
                subscription.getCustomCycleDays()
        );
        return SubscriptionResponse.from(subscription, monthlyEquivalent, hasRecentPriceHike);
    }

    private Integer resolveCustomCycleDays(BillingCycle cycle, Integer customCycleDays) {
        if (cycle != BillingCycle.CUSTOM) {
            return null;
        }
        if (customCycleDays == null || customCycleDays <= 0) {
            throw new IllegalArgumentException("customCycleDays must be greater than 0 when billingCycle is CUSTOM");
        }
        return customCycleDays;
    }

    private String resolveCurrency(String requestedCurrency, String fallbackCurrency) {
        if (requestedCurrency == null || requestedCurrency.isBlank()) {
            return fallbackCurrency;
        }
        return requestedCurrency.trim().toUpperCase(Locale.ROOT);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
