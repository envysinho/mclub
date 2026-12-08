package com.example.gym.entity;

import java.time.Instant;

import org.hibernate.annotations.CreationTimestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

/**
 * One message of a support chat. Every user has a single conversation with the support
 * account; `conversationUserId` is that user, and the sender is either them or support.
 * Ids are plain columns (no foreign key) so deleting a user never fails because of the chat.
 */
@Entity
@Table(name = "support_messages", indexes = @Index(name = "idx_support_conversation", columnList = "conversation_user_id, id"))
public class SupportMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "conversation_user_id", nullable = false)
    private Long conversationUserId;

    @Column(name = "sender_id", nullable = false)
    private Long senderId;

    @Column(nullable = false, length = 2000)
    private String body;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "read_at")
    private Instant readAt;

    protected SupportMessage() {
    }

    public SupportMessage(Long conversationUserId, Long senderId, String body) {
        this.conversationUserId = conversationUserId;
        this.senderId = senderId;
        this.body = body;
    }

    public Long getId() {
        return id;
    }

    public Long getConversationUserId() {
        return conversationUserId;
    }

    public Long getSenderId() {
        return senderId;
    }

    public String getBody() {
        return body;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getReadAt() {
        return readAt;
    }

    /** A message written by the user of the conversation (not by support). */
    public boolean isFromUser() {
        return senderId.equals(conversationUserId);
    }
}
