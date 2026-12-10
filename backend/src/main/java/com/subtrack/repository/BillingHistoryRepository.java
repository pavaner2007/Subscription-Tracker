package com.subtrack.repository;

import com.subtrack.entity.BillingHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BillingHistoryRepository extends JpaRepository<BillingHistory, Long> {

    List<BillingHistory> findAllBySubscriptionIdOrderByBilledDateDesc(Long subscriptionId);

    List<BillingHistory> findAllBySubscriptionIdOrderByBilledDateDescIdDesc(Long subscriptionId);

    Optional<BillingHistory> findFirstBySubscriptionIdOrderByBilledDateDescIdDesc(Long subscriptionId);
}
