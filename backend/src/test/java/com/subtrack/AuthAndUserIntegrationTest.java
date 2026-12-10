package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.dto.LoginRequest;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.dto.UpdateUserPreferencesRequest;
import com.subtrack.entity.*;
import com.subtrack.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthAndUserIntegrationTest {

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

    @BeforeEach
    void cleanDatabase() {
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void registerLoginAndManagePreferencesFlow() throws Exception {
        RegisterRequest registerRequest = new RegisterRequest(
                "Aarav Sharma",
                "Aarav@Example.com",
                "StrongPass123",
                null
        );

        MvcResult registerResult = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registerRequest)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.user.email").value("aarav@example.com"))
                .andExpect(jsonPath("$.user.defaultCurrency").value("INR"))
                .andExpect(jsonPath("$.user.alertLeadDays").value(3))
                .andReturn();

        JsonNode registerJson = objectMapper.readTree(registerResult.getResponse().getContentAsString());
        String token = registerJson.get("accessToken").asText();

        // Duplicate email returns RFC 7807 ProblemDetail 409 Conflict
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(registerRequest)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Email Already Registered"))
                .andExpect(jsonPath("$.status").value(409));

        // Login works with normalized email
        LoginRequest loginRequest = new LoginRequest("aarav@example.com", "StrongPass123");
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(loginRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.fullName").value("Aarav Sharma"));

        // GET /api/users/me with valid Bearer token
        mockMvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("aarav@example.com"))
                .andExpect(jsonPath("$.defaultCurrency").value("INR"))
                .andExpect(jsonPath("$.alertLeadDays").value(3));

        // PATCH /api/users/me updates defaultCurrency and alertLeadDays
        UpdateUserPreferencesRequest patchRequest = new UpdateUserPreferencesRequest("usd", 7);
        mockMvc.perform(patch("/api/users/me")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(patchRequest)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultCurrency").value("USD"))
                .andExpect(jsonPath("$.alertLeadDays").value(7));
    }

    @Test
    void returnsProblemDetailsForValidationAndUnauthorizedRequests() throws Exception {
        // Validation error -> 400 ProblemDetail with field errors
        RegisterRequest invalidRequest = new RegisterRequest("", "not-an-email", "short", "IN");
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidRequest)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation Failed"))
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.password").exists())
                .andExpect(jsonPath("$.errors.fullName").exists())
                .andExpect(jsonPath("$.errors.defaultCurrency").exists());

        // Unauthenticated request -> 401 ProblemDetail
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        // Invalid JWT token -> 401 ProblemDetail
        mockMvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        // Wrong password login -> 401 ProblemDetail
        LoginRequest badLogin = new LoginRequest("nobody@example.com", "WrongPass123");
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badLogin)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void schemaEntitiesAndNotificationIdempotencyConstraintWork() {
        User user = userRepository.save(User.builder()
                .fullName("Priya Nair")
                .email("priya@example.com")
                .passwordHash("hashed")
                .defaultCurrency("INR")
                .alertLeadDays(5)
                .build());

        Subscription sub = subscriptionRepository.save(Subscription.builder()
                .user(user)
                .name("Spotify Duo")
                .category("Entertainment")
                .amount(new BigDecimal("149.00"))
                .currency("INR")
                .billingCycle(BillingCycle.MONTHLY)
                .startDate(LocalDate.of(2026, 1, 1))
                .nextBillingDate(LocalDate.of(2026, 2, 1))
                .status(SubscriptionStatus.ACTIVE)
                .autoRenew(true)
                .notes("Shared plan")
                .build());

        BillingHistory history = billingHistoryRepository.save(BillingHistory.builder()
                .subscription(sub)
                .billedDate(LocalDate.of(2026, 1, 1))
                .amountPaid(new BigDecimal("149.00"))
                .currency("INR")
                .priceChanged(false)
                .build());

        assertThat(history.getId()).isNotNull();
        assertThat(history.getCreatedAt()).isNotNull();

        LocalDate targetDate = LocalDate.of(2026, 2, 1);
        notificationLogRepository.saveAndFlush(NotificationLog.builder()
                .subscription(sub)
                .alertType("UPCOMING_RENEWAL")
                .billingDateTarget(targetDate)
                .sentAt(LocalDateTime.now())
                .status("SENT")
                .build());

        NotificationLog duplicateLog = NotificationLog.builder()
                .subscription(sub)
                .alertType("UPCOMING_RENEWAL")
                .billingDateTarget(targetDate)
                .sentAt(LocalDateTime.now())
                .status("SENT")
                .build();

        assertThatThrownBy(() -> notificationLogRepository.saveAndFlush(duplicateLog))
                .isInstanceOf(DataIntegrityViolationException.class);
    }
}
