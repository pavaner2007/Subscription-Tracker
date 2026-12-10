package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.dto.BudgetUpsertRequest;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.dto.SubscriptionRequest;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.CategoryBudgetRepository;
import com.subtrack.repository.NotificationLogRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AnalyticsAndBudgetIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CategoryBudgetRepository categoryBudgetRepository;

    @Autowired
    private NotificationLogRepository notificationLogRepository;

    @Autowired
    private BillingHistoryRepository billingHistoryRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private UserRepository userRepository;

    private String userAToken;
    private String userBToken;

    @BeforeEach
    void setUp() throws Exception {
        categoryBudgetRepository.deleteAll();
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();

        userAToken = registerAndGetToken("Analyst User", "analyst@example.com", "INR");
        userBToken = registerAndGetToken("Other User", "other@example.com", "USD");
    }

    @Test
    void aggregatesMixedCyclesAndCurrenciesInAnalyticsSummary() throws Exception {
        LocalDate today = LocalDate.now();

        // 1. MONTHLY in INR: 500.00 INR/month, renewing in 3 days (in both 7-day and 30-day outflow)
        createSubscription(userAToken, new SubscriptionRequest(
                "Netflix", "Entertainment", new BigDecimal("500.00"), "INR",
                BillingCycle.MONTHLY, null, today.minusMonths(1), today.plusDays(3),
                SubscriptionStatus.ACTIVE, true, null
        ));

        // 2. YEARLY in USD: 120.00 USD/year -> 10.00 USD/month -> 845.00 INR/month, renewing in 15 days (30-day only)
        createSubscription(userAToken, new SubscriptionRequest(
                "GitHub Copilot", "Developer Tools", new BigDecimal("120.00"), "USD",
                BillingCycle.YEARLY, null, today.minusYears(1), today.plusDays(15),
                SubscriptionStatus.TRIAL, true, null
        ));

        // 3. WEEKLY in EUR: 9.20 EUR/week -> 39.87 EUR/month (9.20*52/12 = 39.87)
        //    39.87 EUR -> INR via fallback (39.87 / 0.92 * 84.50 = 3661.97 INR)
        //    Renewing in 45 days (neither 7-day nor 30-day outflow)
        createSubscription(userAToken, new SubscriptionRequest(
                "Cloud Storage", "Cloud", new BigDecimal("9.20"), "EUR",
                BillingCycle.WEEKLY, null, today.minusWeeks(2), today.plusDays(45),
                SubscriptionStatus.ACTIVE, true, null
        ));

        // 4. PAUSED in INR: counted in pausedCount only, excluded from spend & upcoming outflows
        createSubscription(userAToken, new SubscriptionRequest(
                "Paused Gym", "Fitness", new BigDecimal("2000.00"), "INR",
                BillingCycle.MONTHLY, null, today.minusMonths(2), today.plusDays(2),
                SubscriptionStatus.PAUSED, false, null
        ));

        // 5. User B subscription should never leak into User A analytics
        createSubscription(userBToken, new SubscriptionRequest(
                "User B Tool", "Cloud", new BigDecimal("999.00"), "USD",
                BillingCycle.MONTHLY, null, today, today.plusDays(1),
                SubscriptionStatus.ACTIVE, true, null
        ));

        // Expected monthlyRecurringSpend in INR: 500.00 + 845.00 + 3661.97 = 5006.97
        // Expected annualProjectedSpend: 5006.97 * 12 = 60083.64
        // Expected upcoming7DaysOutflow: 500.00
        // Expected upcoming30DaysOutflow: 500.00 + (120.00 USD -> 10140.00 INR) = 10640.00
        mockMvc.perform(get("/api/analytics/summary")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.monthlyRecurringSpend").value(5006.97))
                .andExpect(jsonPath("$.annualProjectedSpend").value(60083.64))
                .andExpect(jsonPath("$.upcoming7DaysOutflow").value(500.00))
                .andExpect(jsonPath("$.upcoming30DaysOutflow").value(10640.00))
                .andExpect(jsonPath("$.activeCount").value(2))
                .andExpect(jsonPath("$.trialCount").value(1))
                .andExpect(jsonPath("$.pausedCount").value(1))
                .andExpect(jsonPath("$.categoryBreakdown", hasSize(3)))
                .andExpect(jsonPath("$.categoryBreakdown[0].category").value("Cloud"))
                .andExpect(jsonPath("$.categoryBreakdown[1].category").value("Developer Tools"))
                .andExpect(jsonPath("$.categoryBreakdown[2].category").value("Entertainment"))
                .andExpect(jsonPath("$.monthlyCashFlowTrend", hasSize(6)))
                .andExpect(jsonPath("$.monthlyCashFlowTrend[0].isProjected").value(false))
                .andExpect(jsonPath("$.monthlyCashFlowTrend[2].isProjected").value(false))
                .andExpect(jsonPath("$.monthlyCashFlowTrend[3].isProjected").value(true))
                .andExpect(jsonPath("$.monthlyCashFlowTrend[5].isProjected").value(true));

        // Currency override via ?currency=USD
        mockMvc.perform(get("/api/analytics/summary")
                        .param("currency", "USD")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("USD"))
                .andExpect(jsonPath("$.upcoming30DaysOutflow").value(125.92));

        // Currency rates endpoint
        mockMvc.perform(get("/api/currencies/rates")
                        .param("base", "INR")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.base").value("INR"))
                .andExpect(jsonPath("$.rates.INR").value(1.0))
                .andExpect(jsonPath("$.rates.USD").exists())
                .andExpect(jsonPath("$.rates.JPY").exists());
    }

    @Test
    void tracksBudgetAlertLevelTransitionsSafeWarningExceededAndDeletes() throws Exception {
        LocalDate today = LocalDate.now();

        // Active monthly spend in Entertainment = 800.00 INR
        createSubscription(userAToken, new SubscriptionRequest(
                "Streaming Bundle", "Entertainment", new BigDecimal("800.00"), "INR",
                BillingCycle.MONTHLY, null, today.minusDays(5), today.plusDays(25),
                SubscriptionStatus.ACTIVE, true, null
        ));

        // 1. Limit 1200.00 -> 800/1200 = 66.7% -> SAFE
        mockMvc.perform(put("/api/budgets/Entertainment")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BudgetUpsertRequest(new BigDecimal("1200.00"), null))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("Entertainment"))
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.currentMonthlySpend").value(800.00))
                .andExpect(jsonPath("$.remainingAmount").value(400.00))
                .andExpect(jsonPath("$.utilizationPercentage").value(66.7))
                .andExpect(jsonPath("$.alertLevel").value("SAFE"));

        // 2. Upsert limit to 1000.00 -> 800/1000 = 80.0% -> WARNING
        mockMvc.perform(put("/api/budgets/entertainment")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BudgetUpsertRequest(new BigDecimal("1000.00"), "INR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.utilizationPercentage").value(80.0))
                .andExpect(jsonPath("$.alertLevel").value("WARNING"));

        // 3. Upsert limit to 750.00 -> 800/750 = 106.7% -> EXCEEDED with negative remainingAmount
        mockMvc.perform(put("/api/budgets/Entertainment")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BudgetUpsertRequest(new BigDecimal("750.00"), "INR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.remainingAmount").value(-50.00))
                .andExpect(jsonPath("$.utilizationPercentage").value(106.7))
                .andExpect(jsonPath("$.alertLevel").value("EXCEEDED"));

        // GET /api/budgets returns the enriched budget for User A and empty for User B
        mockMvc.perform(get("/api/budgets")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].alertLevel").value("EXCEEDED"));

        mockMvc.perform(get("/api/budgets")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        // User B cannot delete User A's budget -> 404
        mockMvc.perform(delete("/api/budgets/Entertainment")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound());

        // User A deletes budget -> 204 and GET returns empty
        mockMvc.perform(delete("/api/budgets/Entertainment")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/budgets")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    private void createSubscription(String token, SubscriptionRequest request) throws Exception {
        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated());
    }

    private String registerAndGetToken(String fullName, String email, String currency) throws Exception {
        RegisterRequest req = new RegisterRequest(fullName, email, "StrongPass123", currency);
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }
}
