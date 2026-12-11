package com.subtrack.controller;

import com.subtrack.dto.AiChatRequest;
import com.subtrack.dto.AiChatResponse;
import com.subtrack.dto.OptimizationReportResponse;
import com.subtrack.dto.ParseReceiptRequest;
import com.subtrack.dto.ParsedReceiptResponse;
import com.subtrack.service.AiAssistantService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiAssistantController {

    private final AiAssistantService aiAssistantService;

    @PostMapping("/parse-receipt")
    public ResponseEntity<ParsedReceiptResponse> parseReceipt(@Valid @RequestBody ParseReceiptRequest request) {
        return ResponseEntity.ok(aiAssistantService.parseReceipt(request));
    }

    @GetMapping("/optimize")
    public ResponseEntity<OptimizationReportResponse> optimize() {
        return ResponseEntity.ok(aiAssistantService.optimizeUserSpend());
    }

    @PostMapping("/chat")
    public ResponseEntity<AiChatResponse> chat(@Valid @RequestBody AiChatRequest request) {
        return ResponseEntity.ok(aiAssistantService.chatWithCopilot(request));
    }
}
