package com.example.gym.dto;

/**
 * `agent` is true for the support account, whose count covers every conversation.
 * `proxy` is true when the support account is acting as this user through "Entrar como" and may use the chat as them.
 */
public record SupportUnreadResponse(boolean agent, long unread, boolean proxy) {
}
