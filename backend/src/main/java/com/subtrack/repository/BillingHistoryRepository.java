package com.subtrack.repository;

import com.subtrack.entity.BillingHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BillingHistoryRepository extends JpaRepository<BillingHistory, Long> {

    List<BillingHistory> findAllBySubscriptionIdOrderByBilledDateDesc(Long subscriptionId);
}
