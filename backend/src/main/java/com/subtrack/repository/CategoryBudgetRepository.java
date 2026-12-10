package com.subtrack.repository;

import com.subtrack.entity.CategoryBudget;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CategoryBudgetRepository extends JpaRepository<CategoryBudget, Long> {

    List<CategoryBudget> findAllByUserIdOrderByCategoryAsc(Long userId);

    Optional<CategoryBudget> findByUserIdAndCategoryIgnoreCase(Long userId, String category);
}
