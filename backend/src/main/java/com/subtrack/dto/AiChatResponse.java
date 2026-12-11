package com.subtrack.dto;

import java.util.List;

public record AiChatResponse(
        String reply,
        List<String> referencedSubscriptions
) {
}
