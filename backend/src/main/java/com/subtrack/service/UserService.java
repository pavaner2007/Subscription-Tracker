package com.subtrack.service;

import com.subtrack.dto.UpdateUserPreferencesRequest;
import com.subtrack.dto.UserProfileResponse;
import com.subtrack.entity.User;
import com.subtrack.exception.ResourceNotFoundException;
import com.subtrack.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final CurrencyConversionService currencyConversionService;

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUser(Long userId) {
        return UserProfileResponse.from(findUserById(userId));
    }

    @Transactional
    public UserProfileResponse updatePreferences(Long userId, UpdateUserPreferencesRequest request) {
        User user = findUserById(userId);

        if (request.fullName() != null) {
            String trimmedName = request.fullName().trim();
            if (trimmedName.isEmpty()) {
                throw new IllegalArgumentException("Full name must not be blank");
            }
            user.setFullName(trimmedName);
        }
        if (request.defaultCurrency() != null) {
            user.setDefaultCurrency(currencyConversionService.normalizeAndValidateCurrency(request.defaultCurrency()));
        }
        if (request.alertLeadDays() != null) {
            user.setAlertLeadDays(request.alertLeadDays());
        }

        User updated = userRepository.save(user);
        return UserProfileResponse.from(updated);
    }

    private User findUserById(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found with id: " + userId));
    }
}
