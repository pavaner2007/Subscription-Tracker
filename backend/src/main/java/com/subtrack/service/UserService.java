package com.subtrack.service;

import com.subtrack.dto.UpdateUserPreferencesRequest;
import com.subtrack.dto.UserProfileResponse;
import com.subtrack.entity.User;
import com.subtrack.exception.ResourceNotFoundException;
import com.subtrack.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public UserProfileResponse getCurrentUser(Long userId) {
        return UserProfileResponse.from(findUserById(userId));
    }

    @Transactional
    public UserProfileResponse updatePreferences(Long userId, UpdateUserPreferencesRequest request) {
        User user = findUserById(userId);

        if (request.defaultCurrency() != null) {
            user.setDefaultCurrency(request.defaultCurrency().trim().toUpperCase(Locale.ROOT));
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
