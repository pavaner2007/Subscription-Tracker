package com.subtrack.service;

import com.subtrack.dto.AnalyticsSummaryResponse;
import com.subtrack.dto.CategorySpendDto;
import com.subtrack.dto.MonthlyTrendDto;
import com.subtrack.entity.BillingHistory;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.security.CurrentUserProvider;
import com.subtrack.util.BillingDateCalculator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AnalyticsService {

    private static final DateTimeFormatter MONTH_LABEL_FORMAT = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final SubscriptionRepository subscriptionRepository;
    private final BillingHistoryRepository billingHistoryRepository;
    private final CurrentUserProvider currentUserProvider;
    private final CurrencyConversionService currencyConversionService;
    private final BillingDateCalculator billingDateCalculator;

    @Transactional(readOnly = true)
    public AnalyticsSummaryResponse getSummary(String requestedCurrency) {
        User currentUser = currentUserProvider.getCurrentUser();
        String targetCurrency = (requestedCurrency == null || requestedCurrency.isBlank())
                ? currencyConversionService.normalizeAndValidateCurrency(currentUser.getDefaultCurrency())
                : currencyConversionService.normalizeAndValidateCurrency(requestedCurrency);

        List<Subscription> subscriptions = subscriptionRepository.findAllByUserId(currentUser.getId());
        LocalDate today = LocalDate.now();
        LocalDate plus7Days = today.plusDays(7);
        LocalDate plus30Days = today.plusDays(30);

        int activeCount = 0;
        int trialCount = 0;
        int pausedCount = 0;

        BigDecimal monthlyRecurringSpend = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal upcoming7DaysOutflow = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal upcoming30DaysOutflow = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        Map<String, CategoryAccumulator> categoryAccumulators = new LinkedHashMap<>();

        for (Subscription sub : subscriptions) {
            if (sub.getStatus() == SubscriptionStatus.ACTIVE) {
                activeCount++;
            } else if (sub.getStatus() == SubscriptionStatus.TRIAL) {
                trialCount++;
            } else if (sub.getStatus() == SubscriptionStatus.PAUSED) {
                pausedCount++;
            }

            if (!isBillableStatus(sub.getStatus())) {
                continue;
            }

            BigDecimal monthlyEquivSource = billingDateCalculator.calculateMonthlyEquivalent(
                    sub.getAmount(),
                    sub.getBillingCycle(),
                    sub.getCustomCycleDays()
            );
            BigDecimal monthlyEquivConverted = currencyConversionService.convert(
                    monthlyEquivSource,
                    sub.getCurrency(),
                    targetCurrency
            );
            monthlyRecurringSpend = monthlyRecurringSpend.add(monthlyEquivConverted);

            String normalizedCategoryKey = sub.getCategory().trim().toLowerCase(Locale.ROOT);
            CategoryAccumulator acc = categoryAccumulators.computeIfAbsent(
                    normalizedCategoryKey,
                    k -> new CategoryAccumulator(sub.getCategory().trim())
            );
            acc.add(monthlyEquivConverted);

            LocalDate nextBilling = sub.getNextBillingDate();
            if (!nextBilling.isBefore(today) && !nextBilling.isAfter(plus30Days)) {
                BigDecimal convertedAmount = currencyConversionService.convert(
                        sub.getAmount(),
                        sub.getCurrency(),
                        targetCurrency
                );
                upcoming30DaysOutflow = upcoming30DaysOutflow.add(convertedAmount);
                if (!nextBilling.isAfter(plus7Days)) {
                    upcoming7DaysOutflow = upcoming7DaysOutflow.add(convertedAmount);
                }
            }
        }

        BigDecimal finalMonthlySpend = monthlyRecurringSpend.setScale(2, RoundingMode.HALF_UP);
        BigDecimal annualProjectedSpend = finalMonthlySpend.multiply(BigDecimal.valueOf(12))
                .setScale(2, RoundingMode.HALF_UP);

        List<CategorySpendDto> categoryBreakdown = buildCategoryBreakdown(categoryAccumulators, finalMonthlySpend);
        List<MonthlyTrendDto> cashFlowTrend = buildMonthlyCashFlowTrend(
                currentUser.getId(),
                subscriptions,
                today,
                targetCurrency,
                finalMonthlySpend
        );

        return new AnalyticsSummaryResponse(
                targetCurrency,
                finalMonthlySpend,
                annualProjectedSpend,
                upcoming7DaysOutflow.setScale(2, RoundingMode.HALF_UP),
                upcoming30DaysOutflow.setScale(2, RoundingMode.HALF_UP),
                activeCount,
                trialCount,
                pausedCount,
                categoryBreakdown,
                cashFlowTrend
        );
    }

    private List<CategorySpendDto> buildCategoryBreakdown(
            Map<String, CategoryAccumulator> accumulators,
            BigDecimal totalMonthlySpend
    ) {
        return accumulators.values().stream()
                .map(acc -> {
                    BigDecimal amount = acc.monthlyAmount.setScale(2, RoundingMode.HALF_UP);
                    BigDecimal percentage = totalMonthlySpend.compareTo(BigDecimal.ZERO) > 0
                            ? amount.multiply(HUNDRED).divide(totalMonthlySpend, 2, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
                    return new CategorySpendDto(acc.displayName, amount, percentage, acc.subscriptionCount);
                })
                .sorted(Comparator.comparing(CategorySpendDto::monthlyAmount).reversed())
                .toList();
    }

    private List<MonthlyTrendDto> buildMonthlyCashFlowTrend(
            Long userId,
            List<Subscription> subscriptions,
            LocalDate today,
            String targetCurrency,
            BigDecimal normalizedRunRate
    ) {
        YearMonth currentMonth = YearMonth.from(today);
        YearMonth pastStartMonth = currentMonth.minusMonths(2);
        LocalDate pastStartDate = pastStartMonth.atDay(1);
        LocalDate pastEndDate = currentMonth.atEndOfMonth();

        List<BillingHistory> historyRecords = billingHistoryRepository
                .findAllBySubscriptionUserIdAndBilledDateBetween(userId, pastStartDate, pastEndDate);

        Map<YearMonth, BigDecimal> actualByMonth = new HashMap<>();
        for (BillingHistory record : historyRecords) {
            YearMonth ym = YearMonth.from(record.getBilledDate());
            BigDecimal converted = currencyConversionService.convert(
                    record.getAmountPaid(),
                    record.getCurrency(),
                    targetCurrency
            );
            actualByMonth.merge(ym, converted, BigDecimal::add);
        }

        YearMonth futureStartMonth = currentMonth.plusMonths(1);
        YearMonth futureEndMonth = currentMonth.plusMonths(3);
        LocalDate futureStartDate = futureStartMonth.atDay(1);
        LocalDate futureEndDate = futureEndMonth.atEndOfMonth();

        Map<YearMonth, BigDecimal> projectedByMonth = new HashMap<>();
        for (Subscription sub : subscriptions) {
            if (!isBillableStatus(sub.getStatus()) || !Boolean.TRUE.equals(sub.getAutoRenew())) {
                continue;
            }
            BigDecimal convertedAmount = currencyConversionService.convert(
                    sub.getAmount(),
                    sub.getCurrency(),
                    targetCurrency
            );

            LocalDate baseDate = sub.getNextBillingDate();
            long step = 0;
            LocalDate candidate = baseDate;
            while (!candidate.isAfter(futureEndDate)) {
                if (!candidate.isBefore(futureStartDate)) {
                    YearMonth ym = YearMonth.from(candidate);
                    projectedByMonth.merge(ym, convertedAmount, BigDecimal::add);
                }
                step++;
                candidate = billingDateCalculator.advanceBySteps(
                        baseDate,
                        sub.getBillingCycle(),
                        sub.getCustomCycleDays(),
                        step
                );
            }
        }

        List<MonthlyTrendDto> trend = new ArrayList<>(6);
        for (int i = 2; i >= 0; i--) {
            YearMonth ym = currentMonth.minusMonths(i);
            BigDecimal amount = actualByMonth.getOrDefault(ym, normalizedRunRate)
                    .setScale(2, RoundingMode.HALF_UP);
            trend.add(new MonthlyTrendDto(ym.toString(), ym.format(MONTH_LABEL_FORMAT), amount, false));
        }
        for (int i = 1; i <= 3; i++) {
            YearMonth ym = currentMonth.plusMonths(i);
            BigDecimal amount = projectedByMonth.getOrDefault(ym, BigDecimal.ZERO)
                    .setScale(2, RoundingMode.HALF_UP);
            trend.add(new MonthlyTrendDto(ym.toString(), ym.format(MONTH_LABEL_FORMAT), amount, true));
        }

        return trend;
    }

    private boolean isBillableStatus(SubscriptionStatus status) {
        return status == SubscriptionStatus.ACTIVE || status == SubscriptionStatus.TRIAL;
    }

    private static final class CategoryAccumulator {
        private final String displayName;
        private BigDecimal monthlyAmount = BigDecimal.ZERO;
        private int subscriptionCount = 0;

        private CategoryAccumulator(String displayName) {
            this.displayName = displayName;
        }

        private void add(BigDecimal amount) {
            this.monthlyAmount = this.monthlyAmount.add(amount);
            this.subscriptionCount++;
        }
    }
}
