package com.subtrack.repository;

import com.subtrack.entity.BillingHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface BillingHistoryRepository extends JpaRepository<BillingHistory, Long> {

    List<BillingHistory> findAllBySubscriptionIdOrderByBilledDateDesc(Long subscriptionId);

    List<BillingHistory> findAllBySubscriptionIdOrderByBilledDateDescIdDesc(Long subscriptionId);

    Optional<BillingHistory> findFirstBySubscriptionIdOrderByBilledDateDescIdDesc(Long subscriptionId);

    List<BillingHistory> findAllBySubscriptionUserIdAndBilledDateBetween(
            Long userId,
            LocalDate startDate,
            LocalDate endDate
    );
}
