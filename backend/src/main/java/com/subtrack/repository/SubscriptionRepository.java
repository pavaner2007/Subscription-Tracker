package com.subtrack.repository;

import com.subtrack.entity.Subscription;
import com.subtrack.entity.SubscriptionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long>, JpaSpecificationExecutor<Subscription> {

    List<Subscription> findAllByUserId(Long userId);

    List<Subscription> findAllByUserIdOrderByNextBillingDateAsc(Long userId);

    Optional<Subscription> findByIdAndUserId(Long id, Long userId);

    List<Subscription> findAllByStatusInAndNextBillingDateBefore(
            Collection<SubscriptionStatus> statuses,
            LocalDate date
    );

    List<Subscription> findAllByUserIdAndStatusInAndNextBillingDateBefore(
            Long userId,
            Collection<SubscriptionStatus> statuses,
            LocalDate date
    );

    @Query("""
            SELECT s FROM Subscription s
            JOIN FETCH s.user
            WHERE s.status IN :statuses
              AND s.nextBillingDate BETWEEN :startDate AND :endDate
            ORDER BY s.nextBillingDate ASC
            """)
    List<Subscription> findAllDueWithUser(
            @Param("statuses") Collection<SubscriptionStatus> statuses,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );

    @Query("""
            SELECT s FROM Subscription s
            JOIN FETCH s.user
            WHERE s.user.id = :userId
              AND s.status IN :statuses
              AND s.nextBillingDate BETWEEN :startDate AND :endDate
            ORDER BY s.nextBillingDate ASC
            """)
    List<Subscription> findAllDueForUser(
            @Param("userId") Long userId,
            @Param("statuses") Collection<SubscriptionStatus> statuses,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate
    );
}
