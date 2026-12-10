package com.subtrack.dto;

import com.subtrack.entity.BillingHistory;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record BillingHistoryResponse(
        Long id,
        LocalDate billedDate,
        BigDecimal amountPaid,
        String currency,
        Boolean priceChanged,
        LocalDateTime createdAt
) {
    public static BillingHistoryResponse from(BillingHistory history) {
        return new BillingHistoryResponse(
                history.getId(),
                history.getBilledDate(),
                history.getAmountPaid(),
                history.getCurrency(),
                history.getPriceChanged(),
                history.getCreatedAt()
        );
    }
}
