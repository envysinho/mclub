package com.example.gym.dto;

/** `agent` is true for the support account, whose count covers every conversation. */
public record SupportUnreadResponse(boolean agent, long unread) {
}
