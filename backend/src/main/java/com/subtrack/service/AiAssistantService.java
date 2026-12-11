package com.subtrack.service;

import com.subtrack.dto.AiChatRequest;
import com.subtrack.dto.AiChatResponse;
import com.subtrack.dto.BudgetStatusResponse;
import com.subtrack.dto.OptimizationReportResponse;
import com.subtrack.dto.ParseReceiptRequest;
import com.subtrack.dto.ParsedReceiptResponse;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.User;
import com.subtrack.exception.AgentUnavailableException;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.security.CurrentUserProvider;
import com.subtrack.util.BillingDateCalculator;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
@Slf4j
public class AiAssistantService {

    private final RestClient agentRestClient;
    private final CurrentUserProvider currentUserProvider;
    private final SubscriptionRepository subscriptionRepository;
    private final BillingHistoryRepository billingHistoryRepository;
    private final BudgetService budgetService;
    private final BillingDateCalculator billingDateCalculator;

    public AiAssistantService(
            @Qualifier("agentRestClient") RestClient agentRestClient,
            CurrentUserProvider currentUserProvider,
            SubscriptionRepository subscriptionRepository,
            BillingHistoryRepository billingHistoryRepository,
            BudgetService budgetService,
            BillingDateCalculator billingDateCalculator
    ) {
        this.agentRestClient = agentRestClient;
        this.currentUserProvider = currentUserProvider;
        this.subscriptionRepository = subscriptionRepository;
        this.billingHistoryRepository = billingHistoryRepository;
        this.budgetService = budgetService;
        this.billingDateCalculator = billingDateCalculator;
    }

    public ParsedReceiptResponse parseReceipt(ParseReceiptRequest request) {
        return postToAgent("/agent/parse-receipt", request, ParsedReceiptResponse.class);
    }

    @Transactional(readOnly = true)
    public OptimizationReportResponse optimizeUserSpend() {
        UserSnapshot snapshot = buildUserSnapshot();
        AgentOptimizePayload payload = new AgentOptimizePayload(
                snapshot.defaultCurrency(),
                snapshot.subscriptions(),
                snapshot.budgets()
        );
        return postToAgent("/agent/optimize", payload, OptimizationReportResponse.class);
    }

    @Transactional(readOnly = true)
    public AiChatResponse chatWithCopilot(AiChatRequest request) {
        UserSnapshot snapshot = buildUserSnapshot();
        AgentChatPayload payload = new AgentChatPayload(
                request.message(),
                snapshot.defaultCurrency(),
                snapshot.subscriptions(),
                snapshot.budgets()
        );
        return postToAgent("/agent/chat", payload, AiChatResponse.class);
    }

    private <T> T postToAgent(String path, Object body, Class<T> responseType) {
        try {
            T response = agentRestClient.post()
                    .uri(path)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(responseType);
            if (response == null) {
                throw new AgentUnavailableException("AI Agent returned an empty response", null);
            }
            return response;
        } catch (RestClientException ex) {
            log.warn("AI Agent request to {} failed: {}", path, ex.getMessage());
            throw new AgentUnavailableException(
                    "AI Assistant service is temporarily unavailable. Please ensure the /ai-agent service is running.",
                    ex
            );
        }
    }

    private UserSnapshot buildUserSnapshot() {
        User currentUser = currentUserProvider.getCurrentUser();
        List<SubscriptionSnapshotItem> subscriptions = subscriptionRepository
                .findAllByUserIdOrderByNextBillingDateAsc(currentUser.getId())
                .stream()
                .map(this::toSubscriptionSnapshot)
                .toList();

        List<BudgetSnapshotItem> budgets = budgetService.getBudgets()
                .stream()
                .map(this::toBudgetSnapshot)
                .toList();

        return new UserSnapshot(currentUser.getDefaultCurrency(), subscriptions, budgets);
    }

    private SubscriptionSnapshotItem toSubscriptionSnapshot(Subscription sub) {
        BigDecimal monthlyEquivalent = billingDateCalculator.calculateMonthlyEquivalent(
                sub.getAmount(),
                sub.getBillingCycle(),
                sub.getCustomCycleDays()
        );
        boolean hasPriceHike = billingHistoryRepository
                .findFirstBySubscriptionIdOrderByBilledDateDescIdDesc(sub.getId())
                .map(history -> Boolean.TRUE.equals(history.getPriceChanged()))
                .orElse(false);

        return new SubscriptionSnapshotItem(
                sub.getId(),
                sub.getName(),
                sub.getCategory(),
                sub.getAmount(),
                sub.getCurrency(),
                sub.getBillingCycle().name(),
                monthlyEquivalent,
                sub.getNextBillingDate(),
                sub.getStatus().name(),
                Boolean.TRUE.equals(sub.getAutoRenew()),
                hasPriceHike
        );
    }

    private BudgetSnapshotItem toBudgetSnapshot(BudgetStatusResponse budget) {
        return new BudgetSnapshotItem(
                budget.category(),
                budget.monthlyLimit(),
                budget.currency(),
                budget.currentMonthlySpend(),
                budget.utilizationPercentage(),
                budget.alertLevel().name()
        );
    }

    private record UserSnapshot(
            String defaultCurrency,
            List<SubscriptionSnapshotItem> subscriptions,
            List<BudgetSnapshotItem> budgets
    ) {
    }

    private record AgentOptimizePayload(
            String defaultCurrency,
            List<SubscriptionSnapshotItem> subscriptions,
            List<BudgetSnapshotItem> budgets
    ) {
    }

    private record AgentChatPayload(
            String message,
            String defaultCurrency,
            List<SubscriptionSnapshotItem> subscriptions,
            List<BudgetSnapshotItem> budgets
    ) {
    }

    private record SubscriptionSnapshotItem(
            Long id,
            String name,
            String category,
            BigDecimal amount,
            String currency,
            String billingCycle,
            BigDecimal monthlyEquivalent,
            LocalDate nextBillingDate,
            String status,
            boolean autoRenew,
            boolean hasRecentPriceHike
    ) {
    }

    private record BudgetSnapshotItem(
            String category,
            BigDecimal monthlyLimit,
            String currency,
            BigDecimal currentMonthlySpend,
            BigDecimal utilizationPercentage,
            String alertLevel
    ) {
    }
}
