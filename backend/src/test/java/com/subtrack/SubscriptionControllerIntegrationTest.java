package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.dto.StatusUpdateRequest;
import com.subtrack.dto.SubscriptionRequest;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.repository.BillingHistoryRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SubscriptionControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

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
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();

        userAToken = registerAndGetToken("User A", "usera@example.com", "INR");
        userBToken = registerAndGetToken("User B", "userb@example.com", "USD");
    }

    @Test
    void createFilterSortAndDeleteSubscriptionsWithTenantIsolation() throws Exception {
        LocalDate today = LocalDate.now();

        SubscriptionRequest netflix = new SubscriptionRequest(
                "Netflix Premium",
                "Entertainment",
                new BigDecimal("649.00"),
                "   ",
                BillingCycle.MONTHLY,
                null,
                today.minusMonths(2),
                today.plusDays(10),
                null,
                null,
                "4K plan"
        );

        MvcResult createResult = mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(netflix)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Netflix Premium"))
                .andExpect(jsonPath("$.currency").value("INR"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.autoRenew").value(true))
                .andExpect(jsonPath("$.monthlyEquivalent").value(649.00))
                .andExpect(jsonPath("$.daysUntilNextBilling").value(10))
                .andExpect(jsonPath("$.hasRecentPriceHike").value(false))
                .andReturn();

        long netflixId = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();

        // Create second subscription for User A with earlier nextBillingDate (auto-computed when null)
        SubscriptionRequest notion = new SubscriptionRequest(
                "Notion Plus",
                "Productivity",
                new BigDecimal("960.00"),
                "INR",
                BillingCycle.YEARLY,
                null,
                today.minusYears(1).plusDays(3),
                null,
                SubscriptionStatus.TRIAL,
                true,
                null
        );

        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(notion)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nextBillingDate").value(today.plusDays(3).toString()))
                .andExpect(jsonPath("$.monthlyEquivalent").value(80.00));

        // Create subscription for User B to ensure isolation
        SubscriptionRequest userBSub = new SubscriptionRequest(
                "AWS Route53",
                "Cloud",
                new BigDecimal("12.00"),
                null,
                BillingCycle.MONTHLY,
                null,
                today,
                today.plusMonths(1),
                SubscriptionStatus.ACTIVE,
                true,
                null
        );
        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + userBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(userBSub)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.currency").value("USD"));

        // User A list is sorted by nextBillingDate ASC by default and excludes User B's data
        mockMvc.perform(get("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].name").value("Notion Plus"))
                .andExpect(jsonPath("$.content[1].name").value("Netflix Premium"));

        // Filter by status, category (case-insensitive), and search on name
        mockMvc.perform(get("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken)
                        .param("status", "ACTIVE")
                        .param("category", "entertainment")
                        .param("search", "net"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(netflixId));

        // User B cannot access or mutate User A's subscription (HTTP 404)
        mockMvc.perform(get("/api/subscriptions/" + netflixId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));

        mockMvc.perform(put("/api/subscriptions/" + netflixId)
                        .header("Authorization", "Bearer " + userBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(netflix)))
                .andExpect(status().isNotFound());

        mockMvc.perform(patch("/api/subscriptions/" + netflixId + "/status")
                        .header("Authorization", "Bearer " + userBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StatusUpdateRequest(SubscriptionStatus.PAUSED))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/subscriptions/" + netflixId + "/renew")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/subscriptions/" + netflixId + "/history")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/subscriptions/" + netflixId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isNotFound());

        // User A deletes own subscription -> 204 and then 404
        mockMvc.perform(delete("/api/subscriptions/" + netflixId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/subscriptions/" + netflixId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void detectsPriceHikeHandlesStatusToggleAndRecordsManualRenewal() throws Exception {
        LocalDate today = LocalDate.now();
        LocalDate startDate = today.minusMonths(1);

        SubscriptionRequest initial = new SubscriptionRequest(
                "Spotify",
                "Entertainment",
                new BigDecimal("119.00"),
                "INR",
                BillingCycle.MONTHLY,
                null,
                startDate,
                today.minusDays(2),
                SubscriptionStatus.TRIAL,
                true,
                null
        );

        MvcResult created = mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(initial)))
                .andExpect(status().isCreated())
                .andReturn();

        long subId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // Update with higher amount -> price hike logged
        SubscriptionRequest hiked = new SubscriptionRequest(
                "Spotify",
                "Entertainment",
                new BigDecimal("149.00"),
                "INR",
                BillingCycle.MONTHLY,
                null,
                startDate,
                today.minusDays(2),
                SubscriptionStatus.TRIAL,
                true,
                "Price increased"
        );

        mockMvc.perform(put("/api/subscriptions/" + subId)
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(hiked)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(149.00))
                .andExpect(jsonPath("$.hasRecentPriceHike").value(true));

        // History has 2 entries sorted newest first, latest shows priceChanged = true
        mockMvc.perform(get("/api/subscriptions/" + subId + "/history")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].amountPaid").value(149.00))
                .andExpect(jsonPath("$[0].priceChanged").value(true))
                .andExpect(jsonPath("$[1].amountPaid").value(119.00))
                .andExpect(jsonPath("$[1].priceChanged").value(false));

        // Manual renewal converts TRIAL -> ACTIVE, logs history, advances nextBillingDate by 1 month
        LocalDate expectedAfterRenew = today.minusDays(2).plusMonths(1);
        mockMvc.perform(post("/api/subscriptions/" + subId + "/renew")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.nextBillingDate").value(expectedAfterRenew.toString()));

        // Pause, backdate nextBillingDate to the past via PUT, then resume -> recalculates forward from today
        mockMvc.perform(patch("/api/subscriptions/" + subId + "/status")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StatusUpdateRequest(SubscriptionStatus.PAUSED))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PAUSED"));

        SubscriptionRequest pausedPastDue = new SubscriptionRequest(
                "Spotify",
                "Entertainment",
                new BigDecimal("149.00"),
                "INR",
                BillingCycle.MONTHLY,
                null,
                startDate,
                today.minusDays(5),
                SubscriptionStatus.PAUSED,
                true,
                null
        );
        mockMvc.perform(put("/api/subscriptions/" + subId)
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(pausedPastDue)))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/subscriptions/" + subId + "/status")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new StatusUpdateRequest(SubscriptionStatus.ACTIVE))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.nextBillingDate").value(today.plusMonths(1).toString()));
    }

    @Test
    void rejectsCustomCycleWithoutPositiveDays() throws Exception {
        SubscriptionRequest invalidCustom = new SubscriptionRequest(
                "Gym Pass",
                "Fitness",
                new BigDecimal("500.00"),
                "INR",
                BillingCycle.CUSTOM,
                0,
                LocalDate.now(),
                null,
                null,
                null,
                null
        );

        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidCustom)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation Failed"));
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
