package com.example.gym.dto;

import java.time.Instant;

public record PresenceResponse(Long userId, Instant lastSeenAt, boolean active) {
}
