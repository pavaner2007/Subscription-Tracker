package com.subtrack.service;

import com.subtrack.dto.BudgetStatusResponse;
import com.subtrack.dto.BudgetUpsertRequest;
import com.subtrack.entity.BudgetAlertLevel;
import com.subtrack.entity.CategoryBudget;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.exception.ResourceNotFoundException;
import com.subtrack.repository.CategoryBudgetRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.security.CurrentUserProvider;
import com.subtrack.util.BillingDateCalculator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class BudgetService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal EIGHTY = BigDecimal.valueOf(80);

    private final CategoryBudgetRepository categoryBudgetRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final CurrentUserProvider currentUserProvider;
    private final BillingDateCalculator billingDateCalculator;
    private final CurrencyConversionService currencyConversionService;

    @Transactional(readOnly = true)
    public List<BudgetStatusResponse> getBudgets() {
        User currentUser = currentUserProvider.getCurrentUser();
        List<CategoryBudget> budgets = categoryBudgetRepository.findAllByUserIdOrderByCategoryAsc(currentUser.getId());
        if (budgets.isEmpty()) {
            return List.of();
        }
        List<Subscription> subscriptions = subscriptionRepository.findAllByUserId(currentUser.getId());
        return budgets.stream()
                .map(budget -> enrichBudget(budget, subscriptions))
                .toList();
    }

    @Transactional
    public BudgetStatusResponse upsertBudget(String rawCategory, BudgetUpsertRequest request) {
        String category = validateCategory(rawCategory);
        User currentUser = currentUserProvider.getCurrentUser();

        CategoryBudget budget = categoryBudgetRepository
                .findByUserIdAndCategoryIgnoreCase(currentUser.getId(), category)
                .orElse(null);

        String resolvedCurrency;
        if (request.currency() != null && !request.currency().isBlank()) {
            resolvedCurrency = currencyConversionService.normalizeAndValidateCurrency(request.currency());
        } else if (budget != null) {
            resolvedCurrency = budget.getCurrency();
        } else {
            resolvedCurrency = currencyConversionService.normalizeAndValidateCurrency(currentUser.getDefaultCurrency());
        }

        if (budget == null) {
            budget = CategoryBudget.builder()
                    .user(currentUser)
                    .category(category)
                    .monthlyLimit(request.monthlyLimit().setScale(2, RoundingMode.HALF_UP))
                    .currency(resolvedCurrency)
                    .build();
        } else {
            budget.setMonthlyLimit(request.monthlyLimit().setScale(2, RoundingMode.HALF_UP));
            budget.setCurrency(resolvedCurrency);
        }

        CategoryBudget saved = categoryBudgetRepository.save(budget);
        List<Subscription> subscriptions = subscriptionRepository.findAllByUserId(currentUser.getId());
        return enrichBudget(saved, subscriptions);
    }

    @Transactional
    public void deleteBudget(String rawCategory) {
        String category = validateCategory(rawCategory);
        User currentUser = currentUserProvider.getCurrentUser();

        CategoryBudget budget = categoryBudgetRepository
                .findByUserIdAndCategoryIgnoreCase(currentUser.getId(), category)
                .orElseThrow(() -> new ResourceNotFoundException("Category budget not found for category: " + category));

        categoryBudgetRepository.delete(budget);
    }

    private BudgetStatusResponse enrichBudget(CategoryBudget budget, List<Subscription> userSubscriptions) {
        String budgetCategoryKey = budget.getCategory().trim().toLowerCase(Locale.ROOT);
        BigDecimal currentSpend = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        for (Subscription sub : userSubscriptions) {
            if (sub.getStatus() != SubscriptionStatus.ACTIVE && sub.getStatus() != SubscriptionStatus.TRIAL) {
                continue;
            }
            if (!sub.getCategory().trim().toLowerCase(Locale.ROOT).equals(budgetCategoryKey)) {
                continue;
            }
            BigDecimal monthlyEquivSource = billingDateCalculator.calculateMonthlyEquivalent(
                    sub.getAmount(),
                    sub.getBillingCycle(),
                    sub.getCustomCycleDays()
            );
            BigDecimal convertedSpend = currencyConversionService.convert(
                    monthlyEquivSource,
                    sub.getCurrency(),
                    budget.getCurrency()
            );
            currentSpend = currentSpend.add(convertedSpend);
        }

        BigDecimal limit = budget.getMonthlyLimit().setScale(2, RoundingMode.HALF_UP);
        currentSpend = currentSpend.setScale(2, RoundingMode.HALF_UP);
        BigDecimal remaining = limit.subtract(currentSpend).setScale(2, RoundingMode.HALF_UP);

        BigDecimal utilization = currentSpend.multiply(HUNDRED)
                .divide(limit, 1, RoundingMode.HALF_UP);

        BudgetAlertLevel alertLevel;
        if (currentSpend.compareTo(limit) >= 0) {
            alertLevel = BudgetAlertLevel.EXCEEDED;
        } else if (currentSpend.multiply(HUNDRED).compareTo(limit.multiply(EIGHTY)) >= 0) {
            alertLevel = BudgetAlertLevel.WARNING;
        } else {
            alertLevel = BudgetAlertLevel.SAFE;
        }

        return new BudgetStatusResponse(
                budget.getId(),
                budget.getCategory(),
                limit,
                budget.getCurrency(),
                currentSpend,
                remaining,
                utilization,
                alertLevel
        );
    }

    private String validateCategory(String rawCategory) {
        if (rawCategory == null || rawCategory.isBlank()) {
            throw new IllegalArgumentException("Category must not be blank");
        }
        String trimmed = rawCategory.trim();
        if (trimmed.length() > 50) {
            throw new IllegalArgumentException("Category must not exceed 50 characters");
        }
        return trimmed;
    }
}
