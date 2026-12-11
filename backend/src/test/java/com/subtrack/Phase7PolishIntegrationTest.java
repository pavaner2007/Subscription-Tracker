package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.config.DataSeeder;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.dto.SubscriptionRequest;
import com.subtrack.dto.UpdateUserPreferencesRequest;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.BudgetAlertLevel;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class Phase7PolishIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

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

    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void cleanDb() {
        categoryBudgetRepository.deleteAll();
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void exportsCsvWithEscapedCommasAndQuotesAndSupportsFullNameUpdate() throws Exception {
        RegisterRequest reg = new RegisterRequest("Csv Tester", "csv@example.com", "StrongPass123", "INR");
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg)))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("accessToken").asText();

        SubscriptionRequest subReq = new SubscriptionRequest(
                "Acme, \"Pro\" Suite",
                "Cloud & DevTools",
                new BigDecimal("199.50"),
                "USD",
                BillingCycle.MONTHLY,
                null,
                LocalDate.of(2026, 12, 1),
                LocalDate.of(2027, 1, 1),
                SubscriptionStatus.ACTIVE,
                true,
                "Includes \"team\" seats, priority support"
        );
        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(subReq)))
                .andExpect(status().isCreated());

        MvcResult csvRes = mockMvc.perform(get("/api/subscriptions/export/csv")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("subscriptions_export.csv")))
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andReturn();

        String csvBody = csvRes.getResponse().getContentAsString();
        assertThat(csvBody).startsWith("Name,Category,Amount,Currency,BillingCycle,MonthlyEquivalent,NextBillingDate,Status,AutoRenew,Notes\n");
        assertThat(csvBody).contains("\"Acme, \"\"Pro\"\" Suite\"");
        assertThat(csvBody).contains("\"Includes \"\"team\"\" seats, priority support\"");

        // Update fullName + preferences via PATCH /api/users/me
        UpdateUserPreferencesRequest patchReq = new UpdateUserPreferencesRequest("USD", 7, "Updated Name");
        mockMvc.perform(patch("/api/users/me")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Updated Name"))
                .andExpect(jsonPath("$.defaultCurrency").value("USD"))
                .andExpect(jsonPath("$.alertLeadDays").value(7));
    }

    @Test
    void exposesOpenApiSpecWithoutAuthAndSeederIsIdempotent() throws Exception {
        mockMvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth").exists());

        DataSeeder seeder = new DataSeeder(
                userRepository,
                subscriptionRepository,
                billingHistoryRepository,
                categoryBudgetRepository,
                passwordEncoder
        );
        seeder.seedDemoData();
        // Second invocation is a no-op
        seeder.seedDemoData();

        assertThat(userRepository.existsByEmailIgnoreCase(DataSeeder.DEMO_EMAIL)).isTrue();
        assertThat(subscriptionRepository.count()).isEqualTo(10);
        assertThat(categoryBudgetRepository.count()).isEqualTo(3);

        // Login with seeded demo credentials and verify budgets cover SAFE, WARNING, and EXCEEDED
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"demo@subtrack.io\",\"password\":\"Demo@1234\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String demoToken = objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("accessToken").asText();

        MvcResult budgetsRes = mockMvc.perform(get("/api/budgets")
                        .header("Authorization", "Bearer " + demoToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode budgets = objectMapper.readTree(budgetsRes.getResponse().getContentAsString());
        assertThat(budgets.size()).isEqualTo(3);
        assertThat(budgets.toString()).contains(BudgetAlertLevel.SAFE.name());
        assertThat(budgets.toString()).contains(BudgetAlertLevel.WARNING.name());
        assertThat(budgets.toString()).contains(BudgetAlertLevel.EXCEEDED.name());
    }
}
