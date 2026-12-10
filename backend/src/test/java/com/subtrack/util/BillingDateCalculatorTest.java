package com.subtrack.util;

import com.subtrack.entity.BillingCycle;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BillingDateCalculatorTest {

    private final BillingDateCalculator calculator = new BillingDateCalculator();

    @Test
    void calculatesNextBillingDateForAllStandardCycles() {
        LocalDate base = LocalDate.of(2026, 3, 15);

        assertThat(calculator.calculateNextBillingDate(base, BillingCycle.WEEKLY, null))
                .isEqualTo(LocalDate.of(2026, 3, 22));
        assertThat(calculator.calculateNextBillingDate(base, BillingCycle.MONTHLY, null))
                .isEqualTo(LocalDate.of(2026, 4, 15));
        assertThat(calculator.calculateNextBillingDate(base, BillingCycle.QUARTERLY, null))
                .isEqualTo(LocalDate.of(2026, 6, 15));
        assertThat(calculator.calculateNextBillingDate(base, BillingCycle.YEARLY, null))
                .isEqualTo(LocalDate.of(2027, 3, 15));
        assertThat(calculator.calculateNextBillingDate(base, BillingCycle.CUSTOM, 45))
                .isEqualTo(LocalDate.of(2026, 4, 29));
    }

    @Test
    void handlesEndOfMonthAndLeapYearEdgeCases() {
        // Non-leap year: Jan 31 -> Feb 28
        assertThat(calculator.calculateNextBillingDate(LocalDate.of(2026, 1, 31), BillingCycle.MONTHLY, null))
                .isEqualTo(LocalDate.of(2026, 2, 28));

        // Leap year: Jan 31 -> Feb 29
        assertThat(calculator.calculateNextBillingDate(LocalDate.of(2024, 1, 31), BillingCycle.MONTHLY, null))
                .isEqualTo(LocalDate.of(2024, 2, 29));

        // Leap day + 1 year -> Feb 28
        assertThat(calculator.calculateNextBillingDate(LocalDate.of(2024, 2, 29), BillingCycle.YEARLY, null))
                .isEqualTo(LocalDate.of(2025, 2, 28));

        // Quarterly from Nov 30 -> Feb 29 in leap year, Feb 28 in non-leap year
        assertThat(calculator.calculateNextBillingDate(LocalDate.of(2023, 11, 30), BillingCycle.QUARTERLY, null))
                .isEqualTo(LocalDate.of(2024, 2, 29));
        assertThat(calculator.calculateNextBillingDate(LocalDate.of(2025, 11, 30), BillingCycle.QUARTERLY, null))
                .isEqualTo(LocalDate.of(2026, 2, 28));
    }

    @Test
    void rejectsInvalidCustomCycleDays() {
        LocalDate base = LocalDate.of(2026, 5, 1);

        assertThatThrownBy(() -> calculator.calculateNextBillingDate(base, BillingCycle.CUSTOM, null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> calculator.calculateNextBillingDate(base, BillingCycle.CUSTOM, 0))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> calculator.calculateNextBillingDate(base, BillingCycle.CUSTOM, -10))
                .isInstanceOf(IllegalArgumentException.class);

        assertThatThrownBy(() -> calculator.calculateMonthlyEquivalent(BigDecimal.TEN, BillingCycle.CUSTOM, 0))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void computesInitialNextBillingDateOnOrAfterReferenceDate() {
        // Past start date advances forward until on or after reference date, preserving day-of-month anchor
        LocalDate jan31 = LocalDate.of(2026, 1, 31);
        assertThat(calculator.calculateNextBillingDateOnOrAfter(
                jan31, BillingCycle.MONTHLY, null, LocalDate.of(2026, 3, 15)))
                .isEqualTo(LocalDate.of(2026, 3, 31));

        // Lands exactly on reference date
        assertThat(calculator.calculateNextBillingDateOnOrAfter(
                LocalDate.of(2026, 2, 10), BillingCycle.MONTHLY, null, LocalDate.of(2026, 4, 10)))
                .isEqualTo(LocalDate.of(2026, 4, 10));

        // Start date on reference date advances one cycle
        assertThat(calculator.calculateNextBillingDateOnOrAfter(
                LocalDate.of(2026, 4, 10), BillingCycle.WEEKLY, null, LocalDate.of(2026, 4, 10)))
                .isEqualTo(LocalDate.of(2026, 4, 17));

        // Future start date stays as start date
        assertThat(calculator.calculateNextBillingDateOnOrAfter(
                LocalDate.of(2026, 5, 1), BillingCycle.MONTHLY, null, LocalDate.of(2026, 4, 10)))
                .isEqualTo(LocalDate.of(2026, 5, 1));
    }

    @Test
    void normalizesMonthlyEquivalentWithHalfUpRounding() {
        // WEEKLY: 100 * 52 / 12 = 433.3333... -> 433.33
        assertThat(calculator.calculateMonthlyEquivalent(new BigDecimal("100.00"), BillingCycle.WEEKLY, null))
                .isEqualByComparingTo("433.33");

        // MONTHLY: 649.00 -> 649.00
        assertThat(calculator.calculateMonthlyEquivalent(new BigDecimal("649.00"), BillingCycle.MONTHLY, null))
                .isEqualByComparingTo("649.00");

        // QUARTERLY: 1000 / 3 = 333.3333... -> 333.33
        assertThat(calculator.calculateMonthlyEquivalent(new BigDecimal("1000.00"), BillingCycle.QUARTERLY, null))
                .isEqualByComparingTo("333.33");

        // YEARLY: 1199 / 12 = 99.9166... -> 99.92
        assertThat(calculator.calculateMonthlyEquivalent(new BigDecimal("1199.00"), BillingCycle.YEARLY, null))
                .isEqualByComparingTo("99.92");

        // CUSTOM (14 days): 200 * 30.4375 / 14 = 434.8214... -> 434.82
        assertThat(calculator.calculateMonthlyEquivalent(new BigDecimal("200.00"), BillingCycle.CUSTOM, 14))
                .isEqualByComparingTo("434.82");
    }
}
