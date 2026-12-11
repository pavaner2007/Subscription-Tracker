package com.subtrack.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ParseReceiptRequest(
        @NotBlank(message = "Receipt text is required")
        @Size(max = 10000, message = "Receipt text must not exceed 10000 characters")
        String rawText
) {
}
