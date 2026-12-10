package com.subtrack.controller;

import com.subtrack.dto.BudgetStatusResponse;
import com.subtrack.dto.BudgetUpsertRequest;
import com.subtrack.service.BudgetService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/budgets")
@RequiredArgsConstructor
public class BudgetController {

    private final BudgetService budgetService;

    @GetMapping
    public ResponseEntity<List<BudgetStatusResponse>> getBudgets() {
        return ResponseEntity.ok(budgetService.getBudgets());
    }

    @PutMapping("/{category}")
    public ResponseEntity<BudgetStatusResponse> upsertBudget(
            @PathVariable String category,
            @Valid @RequestBody BudgetUpsertRequest request
    ) {
        return ResponseEntity.ok(budgetService.upsertBudget(category, request));
    }

    @DeleteMapping("/{category}")
    public ResponseEntity<Void> deleteBudget(@PathVariable String category) {
        budgetService.deleteBudget(category);
        return ResponseEntity.noContent().build();
    }
}
