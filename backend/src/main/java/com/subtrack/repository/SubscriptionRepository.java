package com.subtrack.repository;

import com.subtrack.entity.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long>, JpaSpecificationExecutor<Subscription> {

    List<Subscription> findAllByUserId(Long userId);

    Optional<Subscription> findByIdAndUserId(Long id, Long userId);
}
