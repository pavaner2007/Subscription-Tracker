package com.subtrack;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.subtrack.dto.AiChatRequest;
import com.subtrack.dto.AiChatResponse;
import com.subtrack.dto.BudgetUpsertRequest;
import com.subtrack.dto.OptimizationRecommendationDto;
import com.subtrack.dto.OptimizationReportResponse;
import com.subtrack.dto.ParseReceiptRequest;
import com.subtrack.dto.ParsedReceiptResponse;
import com.subtrack.dto.RegisterRequest;
import com.subtrack.dto.SubscriptionRequest;
import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.exception.AgentUnavailableException;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.CategoryBudgetRepository;
import com.subtrack.repository.NotificationLogRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.repository.UserRepository;
import com.subtrack.service.AiAssistantService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiAssistantControllerIntegrationTest {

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

    @MockitoBean
    private AiAssistantService aiAssistantService;

    private String token;

    @BeforeEach
    void setUp() throws Exception {
        categoryBudgetRepository.deleteAll();
        notificationLogRepository.deleteAll();
        billingHistoryRepository.deleteAll();
        subscriptionRepository.deleteAll();
        userRepository.deleteAll();

        RegisterRequest reg = new RegisterRequest("AI Tester", "ai@example.com", "StrongPass123", "INR");
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode json = objectMapper.readTree(regRes.getResponse().getContentAsString());
        token = json.get("accessToken").asText();

        mockMvc.perform(post("/api/subscriptions")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new SubscriptionRequest(
                                "Netflix", "Entertainment", new BigDecimal("649.00"), "INR",
                                BillingCycle.MONTHLY, null, LocalDate.now().minusMonths(1),
                                LocalDate.now().plusDays(5), SubscriptionStatus.ACTIVE, true, null
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(put("/api/budgets/Entertainment")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new BudgetUpsertRequest(new BigDecimal("1000.00"), "INR"))))
                .andExpect(status().isOk());
    }

    @Test
    void enforcesJwtAndProxiesAiAssistantEndpoints() throws Exception {
        mockMvc.perform(get("/api/ai/optimize"))
                .andExpect(status().isUnauthorized());

        when(aiAssistantService.parseReceipt(any(ParseReceiptRequest.class))).thenReturn(
                new ParsedReceiptResponse(
                        "ChatGPT Plus",
                        "AI & Productivity",
                        new BigDecimal("20.00"),
                        "USD",
                        BillingCycle.MONTHLY,
                        LocalDate.of(2027, 1, 15),
                        0.94,
                        "Parsed OpenAI receipt"
                )
        );

        mockMvc.perform(post("/api/ai/parse-receipt")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new ParseReceiptRequest("ChatGPT Plus $20/mo"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("ChatGPT Plus"))
                .andExpect(jsonPath("$.currency").value("USD"))
                .andExpect(jsonPath("$.confidence").value(0.94));

        when(aiAssistantService.optimizeUserSpend()).thenReturn(
                new OptimizationReportResponse(
                        new BigDecimal("149.00"),
                        List.of(new OptimizationRecommendationDto(
                                "Review Entertainment bundle",
                                "Entertainment",
                                new BigDecimal("149.00"),
                                "MEDIUM",
                                "Consider bundling mobile streaming plans."
                        ))
                )
        );

        mockMvc.perform(get("/api/ai/optimize")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPotentialMonthlySavings").value(149.00))
                .andExpect(jsonPath("$.recommendations[0].impactLevel").value("MEDIUM"));

        when(aiAssistantService.chatWithCopilot(any(AiChatRequest.class))).thenReturn(
                new AiChatResponse("Your Netflix subscription renews in 5 days.", List.of("Netflix"))
        );

        mockMvc.perform(post("/api/ai/chat")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AiChatRequest("Summarize my upcoming bills"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("Your Netflix subscription renews in 5 days."))
                .andExpect(jsonPath("$.referencedSubscriptions[0]").value("Netflix"));
    }

    @Test
    void returns503ProblemDetailWhenAgentIsUnavailable() throws Exception {
        when(aiAssistantService.optimizeUserSpend())
                .thenThrow(new AgentUnavailableException("AI Assistant service is temporarily unavailable.", null));

        mockMvc.perform(get("/api/ai/optimize")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("AI Assistant Unavailable"))
                .andExpect(jsonPath("$.status").value(503));
    }
}
