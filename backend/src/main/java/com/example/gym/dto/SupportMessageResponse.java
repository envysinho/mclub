package com.example.gym.dto;

import java.time.Instant;

import com.example.gym.entity.SupportMessage;

/** `fromSupport` tells which side wrote it, so the client can draw the bubble without knowing ids. */
public record SupportMessageResponse(Long id, boolean fromSupport, String body, Instant createdAt, Instant readAt) {
    public static SupportMessageResponse from(SupportMessage message) {
        return new SupportMessageResponse(
                message.getId(),
                !message.isFromUser(),
                message.getBody(),
                message.getCreatedAt(),
                message.getReadAt());
    }
}
