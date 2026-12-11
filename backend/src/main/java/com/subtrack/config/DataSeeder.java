package com.subtrack.config;

import com.subtrack.entity.BillingCycle;
import com.subtrack.entity.BillingHistory;
import com.subtrack.entity.CategoryBudget;
import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import com.subtrack.entity.User;
import com.subtrack.repository.BillingHistoryRepository;
import com.subtrack.repository.CategoryBudgetRepository;
import com.subtrack.repository.SubscriptionRepository;
import com.subtrack.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;

@Component
@Profile("!test")
@RequiredArgsConstructor
@Slf4j
public class DataSeeder implements CommandLineRunner {

    public static final String DEMO_EMAIL = "demo@subtrack.io";

    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final BillingHistoryRepository billingHistoryRepository;
    private final CategoryBudgetRepository categoryBudgetRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        seedDemoData();
    }

    @Transactional
    public void seedDemoData() {
        if (userRepository.existsByEmailIgnoreCase(DEMO_EMAIL)) {
            return;
        }

        User demoUser = userRepository.save(User.builder()
                .fullName("Demo User")
                .email(DEMO_EMAIL)
                .passwordHash(passwordEncoder.encode("Demo@1234"))
                .defaultCurrency("INR")
                .alertLeadDays(3)
                .build());

        LocalDate today = LocalDate.now();

        // 1. Netflix (includes price hike in 4-month history)
        Subscription netflix = saveSub(demoUser, "Netflix", "Entertainment", "649.00", "INR",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(2),
                SubscriptionStatus.ACTIVE, true, "Ultra HD 4K family plan");
        saveHistory(netflix, today.minusMonths(3), "499.00", "INR", false);
        saveHistory(netflix, today.minusMonths(2), "499.00", "INR", false);
        saveHistory(netflix, today.minusMonths(1), "499.00", "INR", false);
        saveHistory(netflix, today.minusDays(3), "649.00", "INR", true);

        // 2. Spotify Duo
        Subscription spotify = saveSub(demoUser, "Spotify Duo", "Entertainment", "149.00", "INR",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(5),
                SubscriptionStatus.ACTIVE, true, "Duo music plan");
        seedMonthlyHistory(spotify, 4, today, "149.00", "INR");

        // 3. YouTube Premium
        Subscription youtube = saveSub(demoUser, "YouTube Premium", "Entertainment", "149.00", "INR",
                BillingCycle.MONTHLY, today.minusMonths(3), today.plusDays(11),
                SubscriptionStatus.ACTIVE, true, "Ad-free video & YT Music");
        seedMonthlyHistory(youtube, 3, today, "149.00", "INR");

        // 4. ChatGPT Plus
        Subscription chatgpt = saveSub(demoUser, "ChatGPT Plus", "AI & Productivity", "20.00", "USD",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(1),
                SubscriptionStatus.ACTIVE, true, "Personal AI assistant");
        seedMonthlyHistory(chatgpt, 4, today, "20.00", "USD");

        // 5. AWS Cloud
        Subscription aws = saveSub(demoUser, "AWS Cloud", "Cloud & DevTools", "18.50", "USD",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(6),
                SubscriptionStatus.ACTIVE, true, "RDS & EC2 sandbox workloads");
        seedMonthlyHistory(aws, 4, today, "18.50", "USD");

        // 6. GitHub Copilot
        Subscription copilot = saveSub(demoUser, "GitHub Copilot", "Cloud & DevTools", "10.00", "USD",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(14),
                SubscriptionStatus.ACTIVE, true, "IDE coding assistant");
        seedMonthlyHistory(copilot, 4, today, "10.00", "USD");

        // 7. Cult.fit Elite (Yearly)
        Subscription cultfit = saveSub(demoUser, "Cult.fit Elite", "Fitness & Health", "14990.00", "INR",
                BillingCycle.YEARLY, today.minusMonths(4), today.plusMonths(8),
                SubscriptionStatus.ACTIVE, true, "Annual gym & group classes");
        saveHistory(cultfit, today.minusMonths(4), "14990.00", "INR", false);

        // 8. iCloud+ 200GB
        Subscription icloud = saveSub(demoUser, "iCloud+ 200GB", "Utilities", "219.00", "INR",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(19),
                SubscriptionStatus.ACTIVE, true, "Encrypted cloud backup");
        seedMonthlyHistory(icloud, 4, today, "219.00", "INR");

        // 9. Adobe Creative Cloud (Trial expiring in 2 days -> triggers TRIAL_EXPIRING)
        Subscription adobe = saveSub(demoUser, "Adobe Creative Cloud", "AI & Productivity", "1675.00", "INR",
                BillingCycle.MONTHLY, today.minusDays(12), today.plusDays(2),
                SubscriptionStatus.TRIAL, true, "14-day Creative Cloud trial");
        saveHistory(adobe, today.minusDays(12), "1675.00", "INR", false);

        // 10. Notion Plus (Paused)
        Subscription notion = saveSub(demoUser, "Notion Plus", "AI & Productivity", "10.00", "USD",
                BillingCycle.MONTHLY, today.minusMonths(4), today.plusDays(8),
                SubscriptionStatus.PAUSED, false, "Paused while consolidating notes");
        saveHistory(notion, today.minusMonths(3), "10.00", "USD", false);
        saveHistory(notion, today.minusMonths(2), "10.00", "USD", false);
        saveHistory(notion, today.minusMonths(1), "10.00", "USD", false);

        // 3 Category Budgets: WARNING (~86%), EXCEEDED (~120%), SAFE (~67%)
        saveBudget(demoUser, "Entertainment", "1100.00", "INR");
        saveBudget(demoUser, "Cloud & DevTools", "2000.00", "INR");
        saveBudget(demoUser, "AI & Productivity", "5000.00", "INR");

        log.info("Seeded demo user '{}' with 10 subscriptions, billing history, and 3 category budgets.", DEMO_EMAIL);
    }

    private Subscription saveSub(
            User user,
            String name,
            String category,
            String amount,
            String currency,
            BillingCycle cycle,
            LocalDate startDate,
            LocalDate nextBillingDate,
            SubscriptionStatus status,
            boolean autoRenew,
            String notes
    ) {
        return subscriptionRepository.save(Subscription.builder()
                .user(user)
                .name(name)
                .category(category)
                .amount(new BigDecimal(amount))
                .currency(currency)
                .billingCycle(cycle)
                .startDate(startDate)
                .nextBillingDate(nextBillingDate)
                .status(status)
                .autoRenew(autoRenew)
                .notes(notes)
                .build());
    }

    private void seedMonthlyHistory(Subscription sub, int months, LocalDate today, String amount, String currency) {
        for (int i = months - 1; i >= 0; i--) {
            saveHistory(sub, today.minusMonths(i), amount, currency, false);
        }
    }

    private void saveHistory(Subscription sub, LocalDate billedDate, String amount, String currency, boolean priceChanged) {
        billingHistoryRepository.save(BillingHistory.builder()
                .subscription(sub)
                .billedDate(billedDate)
                .amountPaid(new BigDecimal(amount))
                .currency(currency)
                .priceChanged(priceChanged)
                .build());
    }

    private void saveBudget(User user, String category, String limit, String currency) {
        categoryBudgetRepository.save(CategoryBudget.builder()
                .user(user)
                .category(category)
                .monthlyLimit(new BigDecimal(limit))
                .currency(currency)
                .build());
    }
}
