package com.subtrack.dto;

import com.subtrack.entity.User;

import java.time.LocalDateTime;

public record UserProfileResponse(
        Long id,
        String fullName,
        String email,
        String defaultCurrency,
        Integer alertLeadDays,
        LocalDateTime createdAt
) {
    public static UserProfileResponse from(User user) {
        return new UserProfileResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getDefaultCurrency(),
                user.getAlertLeadDays(),
                user.getCreatedAt()
        );
    }
}
