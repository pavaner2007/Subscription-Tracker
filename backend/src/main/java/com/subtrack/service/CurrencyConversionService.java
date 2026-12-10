package com.subtrack.service;

import com.subtrack.dto.CurrencyRatesResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.MathContext;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CurrencyConversionService {

    private final ExchangeRateProvider exchangeRateProvider;

    @Cacheable(cacheNames = "exchangeRates", key = "{#amount, #fromCurrency, #toCurrency}")
    public BigDecimal convert(BigDecimal amount, String fromCurrency, String toCurrency) {
        if (amount == null) {
            throw new IllegalArgumentException("Amount must not be null");
        }
        String from = normalizeAndValidateCurrency(fromCurrency);
        String to = normalizeAndValidateCurrency(toCurrency);

        if (from.equals(to)) {
            return amount.setScale(2, RoundingMode.HALF_UP);
        }

        Map<String, BigDecimal> usdRates = exchangeRateProvider.getUsdRates().usdRates();
        BigDecimal fromRate = usdRates.get(from);
        BigDecimal toRate = usdRates.get(to);

        BigDecimal usdAmount = amount.divide(fromRate, MathContext.DECIMAL64);
        return usdAmount.multiply(toRate, MathContext.DECIMAL64).setScale(2, RoundingMode.HALF_UP);
    }

    public CurrencyRatesResponse getRatesForBase(String baseCurrency) {
        String base = normalizeAndValidateCurrency(baseCurrency);
        ExchangeRateProvider.ExchangeRateSnapshot snapshot = exchangeRateProvider.getUsdRates();
        Map<String, BigDecimal> usdRates = snapshot.usdRates();
        BigDecimal baseUsdRate = usdRates.get(base);

        Map<String, BigDecimal> relativeRates = new LinkedHashMap<>();
        for (String code : ExchangeRateProvider.SUPPORTED_CURRENCIES) {
            if (code.equals(base)) {
                relativeRates.put(code, BigDecimal.ONE.setScale(6, RoundingMode.HALF_UP));
            } else {
                BigDecimal targetUsdRate = usdRates.get(code);
                BigDecimal rate = targetUsdRate.divide(baseUsdRate, 6, RoundingMode.HALF_UP);
                relativeRates.put(code, rate);
            }
        }

        return new CurrencyRatesResponse(base, relativeRates, snapshot.liveRates());
    }

    public String normalizeAndValidateCurrency(String currency) {
        if (currency == null || currency.isBlank()) {
            throw new IllegalArgumentException("Currency must not be blank");
        }
        String normalized = currency.trim().toUpperCase(Locale.ROOT);
        if (!ExchangeRateProvider.SUPPORTED_CURRENCIES.contains(normalized)) {
            throw new IllegalArgumentException(
                    "Unsupported currency '" + normalized + "'. Supported currencies: "
                            + String.join(", ", ExchangeRateProvider.SUPPORTED_CURRENCIES)
            );
        }
        return normalized;
    }
}
