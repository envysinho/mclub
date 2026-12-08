package com.example.gym.dto;

import java.time.Instant;

import com.example.gym.entity.User;

public record UserResponse(
        Long id,
        String username,
        String name,
        String role,
        boolean enabled,
        String phone,
        String avatar,
        Instant createdAt) {
    public static UserResponse from(User user) {
        return new UserResponse(
                user.getId(),
                user.getUsername(),
                user.getName(),
                user.getRole().name(),
                user.isEnabled(),
                user.getPhone(),
                user.getAvatar(),
                user.getCreatedAt());
    }
}
