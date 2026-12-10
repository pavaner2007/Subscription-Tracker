package com.subtrack.service;

import com.subtrack.dto.CurrencyRatesResponse;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class CurrencyConversionServiceTest {

    @Test
    void convertsAcrossInrUsdAndEurUsingStaticFallbackRates() {
        ExchangeRateProvider provider = new ExchangeRateProvider(
                RestClient.builder(),
                "https://open.er-api.com/v6/latest/USD",
                false,
                3000
        );
        CurrencyConversionService service = new CurrencyConversionService(provider);

        // Same currency keeps value at scale 2
        assertThat(service.convert(new BigDecimal("199.5"), "inr", "INR"))
                .isEqualByComparingTo("199.50");

        // USD -> INR (fallback rate: 1 USD = 84.50 INR)
        assertThat(service.convert(new BigDecimal("10.00"), "USD", "INR"))
                .isEqualByComparingTo("845.00");

        // INR -> USD (845.00 / 84.50 = 10.00)
        assertThat(service.convert(new BigDecimal("845.00"), "INR", "USD"))
                .isEqualByComparingTo("10.00");

        // EUR -> INR via USD pivot (fallback: 1 USD = 0.92 EUR, 84.50 INR)
        // 9.20 EUR -> 10.00 USD -> 845.00 INR
        assertThat(service.convert(new BigDecimal("9.20"), "EUR", "INR"))
                .isEqualByComparingTo("845.00");

        // INR -> EUR: 845.00 INR -> 10.00 USD -> 9.20 EUR
        assertThat(service.convert(new BigDecimal("845.00"), "INR", "EUR"))
                .isEqualByComparingTo("9.20");
    }

    @Test
    void fallsBackToStaticRatesWhenLiveApiFails() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://open.er-api.com/v6/latest/USD"))
                .andRespond(withServerError());

        ExchangeRateProvider provider = new ExchangeRateProvider(
                builder.build(),
                "https://open.er-api.com/v6/latest/USD",
                true
        );
        CurrencyConversionService service = new CurrencyConversionService(provider);

        CurrencyRatesResponse response = service.getRatesForBase("INR");
        assertThat(response.liveRates()).isFalse();
        assertThat(response.base()).isEqualTo("INR");
        assertThat(response.rates()).containsKeys("INR", "USD", "EUR", "GBP", "AUD", "CAD", "SGD", "JPY");
        assertThat(response.rates().get("INR")).isEqualByComparingTo("1.000000");

        server.verify();
    }

    @Test
    void usesLiveRatesWhenApiSucceeds() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        String json = """
                {
                  "result": "success",
                  "rates": {
                    "USD": 1,
                    "INR": 85.00,
                    "EUR": 0.90,
                    "GBP": 0.80,
                    "AUD": 1.50,
                    "CAD": 1.35,
                    "SGD": 1.30,
                    "JPY": 150.00
                  }
                }
                """;
        server.expect(ExpectedCount.twice(), requestTo("https://open.er-api.com/v6/latest/USD"))
                .andRespond(withSuccess(json, MediaType.APPLICATION_JSON));

        ExchangeRateProvider provider = new ExchangeRateProvider(
                builder.build(),
                "https://open.er-api.com/v6/latest/USD",
                true
        );
        CurrencyConversionService service = new CurrencyConversionService(provider);

        assertThat(service.convert(new BigDecimal("10.00"), "USD", "INR"))
                .isEqualByComparingTo("850.00");
        assertThat(service.getRatesForBase("USD").liveRates()).isTrue();

        server.verify();
    }

    @Test
    void rejectsUnsupportedCurrency() {
        ExchangeRateProvider provider = new ExchangeRateProvider(
                RestClient.builder(),
                "https://open.er-api.com/v6/latest/USD",
                false,
                3000
        );
        CurrencyConversionService service = new CurrencyConversionService(provider);

        assertThatThrownBy(() -> service.convert(BigDecimal.TEN, "XYZ", "INR"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
