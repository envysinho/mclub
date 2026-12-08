package com.example.gym.dto;

import java.time.Instant;

/** One row of support's inbox. No avatar on purpose: this is polled, photos are not small. */
public record SupportConversationResponse(
        Long userId,
        String username,
        String name,
        String lastMessage,
        boolean lastFromSupport,
        Instant lastAt,
        long unread) {
}
