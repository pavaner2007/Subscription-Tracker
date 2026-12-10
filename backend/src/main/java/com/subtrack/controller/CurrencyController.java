package com.subtrack.controller;

import com.subtrack.dto.CurrencyRatesResponse;
import com.subtrack.service.CurrencyConversionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/currencies")
@RequiredArgsConstructor
public class CurrencyController {

    private final CurrencyConversionService currencyConversionService;

    @GetMapping("/rates")
    public ResponseEntity<CurrencyRatesResponse> getRates(
            @RequestParam(defaultValue = "INR") String base
    ) {
        return ResponseEntity.ok(currencyConversionService.getRatesForBase(base));
    }
}
