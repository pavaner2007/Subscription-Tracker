package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.BillingHistory;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.CategoryBudgetRepository;
import com.subtrack.repository.NotificationLogRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.repository.UserRepository;
import com.subtrack.scheduler.SubscriptionScheduler;
import com.subtrack.service.EmailNotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NotificationSchedulerAndApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private SubscriptionScheduler subscriptionScheduler;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private BillingHistoryRepository billingHistoryRepository;

    @Autowired
    private NotificationLogRepository notificationLogRepository;

    @Autowired
    private CategoryBudgetRepository categoryBudgetRepository;

    @MockitoSpyBean
    private EmailNotificationService emailNotificationService;

    private String userAToken;
    private String userBToken;
    private User userA;
    private User userB;

    @BeforeEach
    void setUp() throws Exception {
        categoryBudgetRepository.deleteAll();
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();

        userAToken = registerAndGetToken("Alice", "alice@example.com");
        userBToken = registerAndGetToken("Bob", "bob@example.com");
        userA = userRepository.findByEmailIgnoreCase("alice@example.com").orElseThrow();
        userB = userRepository.findByEmailIgnoreCase("bob@example.com").orElseThrow();
    }

    @Test
    void autoRolloverCatchesUpMultiCycleAutoRenewTransitionsTrialAndPausesManual() {
        LocalDate today = LocalDate.now();

        // 1. Weekly auto-renewing subscription 10 days overdue -> catches up 2 weekly cycles (10d ago, 3d ago) -> next = +4d
        Subscription weeklyAuto = subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Weekly Newsletter")
                .category("Media")
                .amount(new BigDecimal("99.00"))
                .currency("INR")
                .billingCycle(BillingCycle.WEEKLY)
                .startDate(today.minusWeeks(4))
                .nextBillingDate(today.minusDays(10))
                .status(SubscriptionStatus.ACTIVE)
                .autoRenew(true)
                .build());

        // 2. Trial auto-renewing subscription overdue by 1 day -> transitions TRIAL -> ACTIVE and advances 1 month
        Subscription overdueTrial = subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Figma Trial")
                .category("Design")
                .amount(new BigDecimal("1200.00"))
                .currency("INR")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(today.minusDays(15))
                .nextBillingDate(today.minusDays(1))
                .status(SubscriptionStatus.TRIAL)
                .autoRenew(true)
                .build());

        // 3. Overdue subscription with autoRenew = false -> transitions to PAUSED without adding history
        Subscription manualSub = subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Manual Domain")
                .category("Cloud")
                .amount(new BigDecimal("899.00"))
                .currency("INR")
                .billingCycle(BillingCycle.YEARLY)
                .startDate(today.minusYears(1).minusDays(2))
                .nextBillingDate(today.minusDays(2))
                .status(SubscriptionStatus.ACTIVE)
                .autoRenew(false)
                .build());

        subscriptionScheduler.runDailyAutoRollover();

        Subscription reloadedWeekly = subscriptionRepository.findById(weeklyAuto.getId()).orElseThrow();
        assertThat(reloadedWeekly.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(reloadedWeekly.getNextBillingDate()).isEqualTo(today.plusDays(4));
        List<BillingHistory> weeklyHistory = billingHistoryRepository
                .findAllBySubscriptionIdOrderByBilledDateDescIdDesc(weeklyAuto.getId());
        assertThat(weeklyHistory).hasSize(2);
        assertThat(weeklyHistory.get(0).getBilledDate()).isEqualTo(today.minusDays(3));
        assertThat(weeklyHistory.get(1).getBilledDate()).isEqualTo(today.minusDays(10));

        Subscription reloadedTrial = subscriptionRepository.findById(overdueTrial.getId()).orElseThrow();
        assertThat(reloadedTrial.getStatus()).isEqualTo(SubscriptionStatus.ACTIVE);
        assertThat(reloadedTrial.getNextBillingDate()).isEqualTo(today.minusDays(1).plusMonths(1));
        assertThat(billingHistoryRepository.findAllBySubscriptionIdOrderByBilledDateDescIdDesc(overdueTrial.getId()))
                .hasSize(1);

        Subscription reloadedManual = subscriptionRepository.findById(manualSub.getId()).orElseThrow();
        assertThat(reloadedManual.getStatus()).isEqualTo(SubscriptionStatus.PAUSED);
        assertThat(reloadedManual.getNextBillingDate()).isEqualTo(today.minusDays(2));
        assertThat(billingHistoryRepository.findAllBySubscriptionIdOrderByBilledDateDescIdDesc(manualSub.getId()))
                .isEmpty();
    }

    @Test
    void reminderJobIsIdempotentAndExposesUpcomingLogsAndManualRunEndpoints() throws Exception {
        LocalDate today = LocalDate.now();

        // Due in 2 days (within default alertLeadDays = 3) -> triggers UPCOMING_RENEWAL
        Subscription activeDueSoon = subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Netflix")
                .category("Entertainment")
                .amount(new BigDecimal("649.00"))
                .currency("INR")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(today.minusMonths(1).plusDays(2))
                .nextBillingDate(today.plusDays(2))
                .status(SubscriptionStatus.ACTIVE)
                .autoRenew(true)
                .build());

        // Trial due in 1 day (<= 2 day trial guard) -> triggers TRIAL_EXPIRING
        Subscription trialExpiring = subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Notion AI Trial")
                .category("Productivity")
                .amount(new BigDecimal("800.00"))
                .currency("INR")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(today.minusDays(13))
                .nextBillingDate(today.plusDays(1))
                .status(SubscriptionStatus.TRIAL)
                .autoRenew(true)
                .build());

        // Trial due in 4 days (> 2 day guard) -> should NOT trigger
        subscriptionRepository.save(Subscription.builder()
                .user(userA)
                .name("Linear Trial")
                .category("Productivity")
                .amount(new BigDecimal("500.00"))
                .currency("INR")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(today.minusDays(10))
                .nextBillingDate(today.plusDays(4))
                .status(SubscriptionStatus.TRIAL)
                .autoRenew(true)
                .build());

        // User B subscription due tomorrow (must remain isolated from User A endpoints)
        subscriptionRepository.save(Subscription.builder()
                .user(userB)
                .name("Bob's AWS")
                .category("Cloud")
                .amount(new BigDecimal("50.00"))
                .currency("USD")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(today.minusMonths(1).plusDays(1))
                .nextBillingDate(today.plusDays(1))
                .status(SubscriptionStatus.ACTIVE)
                .autoRenew(true)
                .build());

        // Before run: upcoming shows 2 alerts for User A with alreadyNotified = false
        mockMvc.perform(get("/api/notifications/upcoming")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].subscriptionId").value(trialExpiring.getId()))
                .andExpect(jsonPath("$[0].alertType").value("TRIAL_EXPIRING"))
                .andExpect(jsonPath("$[0].alreadyNotified").value(false))
                .andExpect(jsonPath("$[1].subscriptionId").value(activeDueSoon.getId()))
                .andExpect(jsonPath("$[1].alertType").value("UPCOMING_RENEWAL"))
                .andExpect(jsonPath("$[1].alreadyNotified").value(false));

        // 1st manual trigger for User A dispatches 2 alerts
        mockMvc.perform(post("/api/notifications/run-check")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alertsDispatched").value(2))
                .andExpect(jsonPath("$.alertsSkippedAsDuplicate").value(0));

        // 2nd manual trigger on the same day skips both as duplicates (zero new emails / logs)
        mockMvc.perform(post("/api/notifications/run-check")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alertsDispatched").value(0))
                .andExpect(jsonPath("$.alertsSkippedAsDuplicate").value(2));

        // Global scheduler run also skips User A's already-logged alerts and only dispatches User B's 1 alert
        subscriptionScheduler.runDailyRenewalAndTrialReminders();
        verify(emailNotificationService, times(3)).sendNotificationEmail(any());
        assertThat(notificationLogRepository.count()).isEqualTo(3);

        // Upcoming now shows alreadyNotified = true for User A
        mockMvc.perform(get("/api/notifications/upcoming")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].alreadyNotified").value(true))
                .andExpect(jsonPath("$[1].alreadyNotified").value(true));

        // Paginated logs for User A contain only User A's 2 logs; User B sees only User B's 1 log
        mockMvc.perform(get("/api/notifications/logs")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].status").value("SIMULATED_LOG"));

        mockMvc.perform(get("/api/notifications/logs")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].subscriptionName").value("Bob's AWS"));
    }

    private String registerAndGetToken(String fullName, String email) throws Exception {
        RegisterRequest req = new RegisterRequest(fullName, email, "StrongPass123", "INR");
        MvcResult result = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("accessToken").asText();
    }
}
