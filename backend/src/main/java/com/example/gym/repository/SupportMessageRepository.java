package com.example.gym.repository;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.gym.entity.SupportMessage;

public interface SupportMessageRepository extends JpaRepository<SupportMessage, Long> {

    /** The latest messages of a conversation, newest first (the caller reverses them). */
    List<SupportMessage> findTop50ByConversationUserIdOrderByIdDesc(Long conversationUserId);

    /** An older page, newest first (for "load earlier messages"). */
    List<SupportMessage> findTop50ByConversationUserIdAndIdLessThanOrderByIdDesc(Long conversationUserId, Long beforeId);

    List<SupportMessage> findTop200ByConversationUserIdAndIdGreaterThanOrderByIdAsc(Long conversationUserId, Long afterId);

    /** Messages from support the user has not read yet. */
    @Query("select count(m) from SupportMessage m where m.conversationUserId = :id and m.senderId <> :id and m.readAt is null")
    long countUnreadForUser(@Param("id") Long conversationUserId);

    /** Messages from users the support account has not read yet (all conversations). */
    @Query("select count(m) from SupportMessage m where m.senderId = m.conversationUserId and m.readAt is null")
    long countUnreadForSupport();

    @Modifying
    @Query("update SupportMessage m set m.readAt = :now where m.conversationUserId = :id and m.senderId <> :id and m.readAt is null")
    int markReadByUser(@Param("id") Long conversationUserId, @Param("now") Instant now);

    @Modifying
    @Query("update SupportMessage m set m.readAt = :now where m.conversationUserId = :id and m.senderId = :id and m.readAt is null")
    int markReadBySupport(@Param("id") Long conversationUserId, @Param("now") Instant now);

    /** Per conversation: [conversationUserId, lastMessageId, unreadFromUser]. */
    @Query("""
            select m.conversationUserId, max(m.id),
                   sum(case when m.senderId = m.conversationUserId and m.readAt is null then 1 else 0 end)
            from SupportMessage m
            group by m.conversationUserId
            """)
    List<Object[]> summarizeConversations();
}
