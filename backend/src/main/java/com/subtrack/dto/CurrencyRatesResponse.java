package com.subtrack.dto;

import java.math.BigDecimal;
import java.util.Map;

public record CurrencyRatesResponse(
        String base,
        Map<String, BigDecimal> rates,
        boolean liveRates
) {
}
