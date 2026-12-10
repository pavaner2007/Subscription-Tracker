package com.subtrack.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
@Slf4j
public class ExchangeRateProvider {

    public static final List<String> SUPPORTED_CURRENCIES = List.of(
            "INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "JPY"
    );

    private static final Map<String, BigDecimal> FALLBACK_USD_RATES = createFallbackRates();

    private final RestClient restClient;
    private final String apiUrl;
    private final boolean liveRatesEnabled;

    @Autowired
    public ExchangeRateProvider(
            RestClient.Builder restClientBuilder,
            @Value("${app.currency.api-url:https://open.er-api.com/v6/latest/USD}") String apiUrl,
            @Value("${app.currency.live-rates-enabled:true}") boolean liveRatesEnabled,
            @Value("${app.currency.timeout-ms:3000}") int timeoutMs
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(timeoutMs));
        requestFactory.setReadTimeout(Duration.ofMillis(timeoutMs));
        this.restClient = restClientBuilder.requestFactory(requestFactory).build();
        this.apiUrl = apiUrl;
        this.liveRatesEnabled = liveRatesEnabled;
    }

    // Convenient constructor for unit testing
    public ExchangeRateProvider(RestClient restClient, String apiUrl, boolean liveRatesEnabled) {
        this.restClient = restClient;
        this.apiUrl = apiUrl;
        this.liveRatesEnabled = liveRatesEnabled;
    }

    @Cacheable(cacheNames = "exchangeRates", key = "'USD_BASE_RATES'")
    public ExchangeRateSnapshot getUsdRates() {
        if (!liveRatesEnabled) {
            return new ExchangeRateSnapshot(FALLBACK_USD_RATES, false);
        }

        try {
            ExternalRateResponse response = restClient.get()
                    .uri(apiUrl)
                    .retrieve()
                    .body(ExternalRateResponse.class);

            if (response != null && response.rates() != null && !response.rates().isEmpty()) {
                Map<String, BigDecimal> merged = new LinkedHashMap<>();
                for (String code : SUPPORTED_CURRENCIES) {
                    BigDecimal liveRate = response.rates().get(code);
                    merged.put(code, liveRate != null && liveRate.compareTo(BigDecimal.ZERO) > 0
                            ? liveRate
                            : FALLBACK_USD_RATES.get(code));
                }
                return new ExchangeRateSnapshot(Collections.unmodifiableMap(merged), true);
            }
        } catch (Exception ex) {
            log.warn("Unable to fetch live exchange rates from {}; using static fallback rates: {}",
                    apiUrl, ex.getMessage());
        }

        return new ExchangeRateSnapshot(FALLBACK_USD_RATES, false);
    }

    public static Map<String, BigDecimal> getFallbackUsdRates() {
        return FALLBACK_USD_RATES;
    }

    private static Map<String, BigDecimal> createFallbackRates() {
        Map<String, BigDecimal> map = new LinkedHashMap<>();
        map.put("INR", new BigDecimal("84.50"));
        map.put("USD", BigDecimal.ONE);
        map.put("EUR", new BigDecimal("0.92"));
        map.put("GBP", new BigDecimal("0.79"));
        map.put("AUD", new BigDecimal("1.54"));
        map.put("CAD", new BigDecimal("1.40"));
        map.put("SGD", new BigDecimal("1.34"));
        map.put("JPY", new BigDecimal("151.00"));
        return Collections.unmodifiableMap(map);
    }

    public record ExchangeRateSnapshot(Map<String, BigDecimal> usdRates, boolean liveRates) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record ExternalRateResponse(String result, Map<String, BigDecimal> rates) {
    }
}
