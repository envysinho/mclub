package com.example.gym.service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.PresenceResponse;
import com.example.gym.dto.SupportConversationResponse;
import com.example.gym.dto.SupportMessageResponse;
import com.example.gym.dto.SupportUnreadResponse;
import com.example.gym.entity.SupportMessage;
import com.example.gym.entity.User;
import com.example.gym.model.Role;
import com.example.gym.repository.SupportMessageRepository;
import com.example.gym.repository.UserRepository;

/**
 * Support chat and "who is online". There is one support account (configured by username);
 * everyone else talks only with it, and only it can see the other conversations and who is online.
 */
@Service
public class SupportService {

    /** Someone counts as online if the app reported in during this window (the app pings every 30 s). */
    private static final Duration ACTIVE_WINDOW = Duration.ofSeconds(90);

    private final SupportMessageRepository messages;
    private final UserRepository users;
    private final String supportUsername;

    public SupportService(
            SupportMessageRepository messages,
            UserRepository users,
            @Value("${app.support.username:envysinho}") String supportUsername) {
        this.messages = messages;
        this.users = users;
        this.supportUsername = supportUsername.trim();
    }

    public boolean isAgent(User user) {
        return user.getUsername().equalsIgnoreCase(supportUsername);
    }

    /** Is this id the support account? (Used to allow its read-only look through "Entrar como".) */
    @Transactional(readOnly = true)
    public boolean isAgentId(Long userId) {
        return userId != null && users.findById(userId).map(this::isAgent).orElse(false);
    }

    // --- presence -----------------------------------------------------------------

    @Transactional
    public void heartbeat(User user) {
        users.touchLastSeen(user.getId(), Instant.now());
    }

    /** The app is closing: show them offline now. A later heartbeat (e.g. another tab) brings them back. */
    @Transactional
    public void goOffline(User user) {
        users.markOffline(user.getId(), Instant.now());
    }

    @Transactional(readOnly = true)
    public List<PresenceResponse> presence(User actor) {
        requireAgent(actor);
        Instant threshold = Instant.now().minus(ACTIVE_WINDOW);
        return users.findAll().stream()
                .map(user -> {
                    Instant seen = user.getLastSeenAt();
                    Instant left = user.getOfflineAt();
                    boolean leftAfterSeen = seen != null && left != null && left.isAfter(seen);
                    boolean active = user.isEnabled() && seen != null && seen.isAfter(threshold) && !leftAfterSeen;
                    // "Visto hace…" counts from the moment they left, when we know it.
                    Instant lastSeen = leftAfterSeen ? left : seen;
                    return new PresenceResponse(user.getId(), lastSeen, active);
                })
                .toList();
    }

    // --- the user's own conversation ----------------------------------------------

    @Transactional(readOnly = true)
    public List<SupportMessageResponse> myMessages(User actor, Long afterId, Long beforeId) {
        requireParticipant(actor);
        return load(actor.getId(), afterId, beforeId);
    }

    @Transactional
    public SupportMessageResponse send(User actor, String body) {
        requireParticipant(actor);
        return save(actor.getId(), actor.getId(), body);
    }

    @Transactional
    public void markMineRead(User actor) {
        requireParticipant(actor);
        messages.markReadByUser(actor.getId(), Instant.now());
    }

    @Transactional(readOnly = true)
    public SupportUnreadResponse unread(User actor) {
        if (isAgent(actor)) {
            return new SupportUnreadResponse(true, messages.countUnreadForSupport(), false);
        }
        return new SupportUnreadResponse(false, messages.countUnreadForUser(actor.getId()), false);
    }

    // --- support's side -----------------------------------------------------------

    @Transactional(readOnly = true)
    public List<SupportConversationResponse> conversations(User actor) {
        requireAgent(actor);
        List<Object[]> rows = messages.summarizeConversations();
        Map<Long, SupportMessage> lastById = messages
                .findAllById(rows.stream().map(row -> (Long) row[1]).toList()).stream()
                .collect(Collectors.toMap(SupportMessage::getId, Function.identity()));
        Map<Long, User> userById = users
                .findAllById(rows.stream().map(row -> (Long) row[0]).toList()).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        List<SupportConversationResponse> result = new ArrayList<>();
        for (Object[] row : rows) {
            User user = userById.get((Long) row[0]);
            SupportMessage last = lastById.get((Long) row[1]);
            if (user == null || last == null) {
                continue; // the user was deleted
            }
            result.add(new SupportConversationResponse(
                    user.getId(),
                    user.getUsername(),
                    user.getName(),
                    last.getBody(),
                    !last.isFromUser(),
                    last.getCreatedAt(),
                    row[2] == null ? 0 : ((Number) row[2]).longValue()));
        }
        result.sort(Comparator.comparing(SupportConversationResponse::lastAt).reversed());
        return result;
    }

    @Transactional(readOnly = true)
    public List<SupportMessageResponse> messagesWith(User actor, Long userId, Long afterId, Long beforeId) {
        requireAgent(actor);
        requireTarget(userId);
        return load(userId, afterId, beforeId);
    }

    @Transactional
    public SupportMessageResponse reply(User actor, Long userId, String body) {
        requireAgent(actor);
        requireTarget(userId);
        return save(userId, actor.getId(), body);
    }

    @Transactional
    public void markRead(User actor, Long userId) {
        requireAgent(actor);
        messages.markReadBySupport(userId, Instant.now());
    }

    // --- helpers ------------------------------------------------------------------

    /**
     * Oldest first. No cursor: the latest page (30). `beforeId`: the page just older than that
     * message (scrolling up). `afterId`: everything newer (polling).
     */
    private List<SupportMessageResponse> load(Long conversationUserId, Long afterId, Long beforeId) {
        List<SupportMessage> found;
        if (beforeId != null) {
            found = new ArrayList<>(messages.findTop30ByConversationUserIdAndIdLessThanOrderByIdDesc(conversationUserId, beforeId));
            Collections.reverse(found);
        } else if (afterId == null) {
            found = new ArrayList<>(messages.findTop30ByConversationUserIdOrderByIdDesc(conversationUserId));
            Collections.reverse(found);
        } else {
            found = messages.findTop200ByConversationUserIdAndIdGreaterThanOrderByIdAsc(conversationUserId, afterId);
        }
        return found.stream().map(SupportMessageResponse::from).toList();
    }

    private SupportMessageResponse save(Long conversationUserId, Long senderId, String body) {
        String text = body == null ? "" : body.trim();
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Escribe un mensaje");
        }
        return SupportMessageResponse.from(messages.save(new SupportMessage(conversationUserId, senderId, text)));
    }

    /** Anyone who works in the app can write to support, except the support account itself and kiosk accounts. */
    private void requireParticipant(User actor) {
        if (isAgent(actor) || actor.getRole() == Role.ACCESS) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No disponible para esta cuenta");
        }
    }

    private void requireAgent(User actor) {
        if (!isAgent(actor)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo soporte puede hacer esto");
        }
    }

    private void requireTarget(Long userId) {
        User target = users.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        if (isAgent(target)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No puedes escribirte a ti mismo");
        }
    }
}
