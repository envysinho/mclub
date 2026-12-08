package com.example.gym.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.PresenceResponse;
import com.example.gym.dto.SendSupportMessageRequest;
import com.example.gym.dto.SupportConversationResponse;
import com.example.gym.dto.SupportMessageResponse;
import com.example.gym.dto.SupportUnreadResponse;
import com.example.gym.entity.User;
import com.example.gym.security.JwtAuthenticationFilter;
import com.example.gym.security.UserPrincipal;
import com.example.gym.service.SupportService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/**
 * Support chat + online presence. A sudo who entered as another user ("Entrar como") neither
 * counts as online nor can write: those requests are ignored or refused so the real user's
 * conversation is never touched.
 */
@RestController
@RequestMapping("/api")
public class SupportController {

    private final SupportService supportService;

    public SupportController(SupportService supportService) {
        this.supportService = supportService;
    }

    // --- presence -----------------------------------------------------------------

    @PostMapping("/presence/heartbeat")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void heartbeat(Authentication authentication, HttpServletRequest request) {
        if (isImpersonated(request)) {
            return;
        }
        supportService.heartbeat(user(authentication));
    }

    @PostMapping("/presence/offline")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void offline(Authentication authentication, HttpServletRequest request) {
        if (isImpersonated(request)) {
            return;
        }
        supportService.goOffline(user(authentication));
    }

    @GetMapping("/presence")
    public List<PresenceResponse> presence(Authentication authentication) {
        return supportService.presence(user(authentication));
    }

    // --- the user's own chat --------------------------------------------------------

    @GetMapping("/support/unread")
    public SupportUnreadResponse unread(Authentication authentication, HttpServletRequest request) {
        if (isImpersonated(request)) {
            return new SupportUnreadResponse(false, 0);
        }
        return supportService.unread(user(authentication));
    }

    @GetMapping("/support/messages")
    public List<SupportMessageResponse> myMessages(
            @RequestParam(name = "after", required = false) Long after,
            Authentication authentication,
            HttpServletRequest request) {
        refuseImpersonation(request);
        return supportService.myMessages(user(authentication), after);
    }

    @PostMapping("/support/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportMessageResponse send(
            @Valid @RequestBody SendSupportMessageRequest body,
            Authentication authentication,
            HttpServletRequest request) {
        refuseImpersonation(request);
        return supportService.send(user(authentication), body.body());
    }

    @PostMapping("/support/messages/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markMineRead(Authentication authentication, HttpServletRequest request) {
        refuseImpersonation(request);
        supportService.markMineRead(user(authentication));
    }

    // --- support's inbox ----------------------------------------------------------

    @GetMapping("/support/conversations")
    public List<SupportConversationResponse> conversations(Authentication authentication, HttpServletRequest request) {
        refuseImpersonation(request);
        return supportService.conversations(user(authentication));
    }

    @GetMapping("/support/conversations/{userId}/messages")
    public List<SupportMessageResponse> messagesWith(
            @PathVariable("userId") Long userId,
            @RequestParam(name = "after", required = false) Long after,
            Authentication authentication,
            HttpServletRequest request) {
        refuseImpersonation(request);
        return supportService.messagesWith(user(authentication), userId, after);
    }

    @PostMapping("/support/conversations/{userId}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportMessageResponse reply(
            @PathVariable("userId") Long userId,
            @Valid @RequestBody SendSupportMessageRequest body,
            Authentication authentication,
            HttpServletRequest request) {
        refuseImpersonation(request);
        return supportService.reply(user(authentication), userId, body.body());
    }

    @PostMapping("/support/conversations/{userId}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(
            @PathVariable("userId") Long userId,
            Authentication authentication,
            HttpServletRequest request) {
        refuseImpersonation(request);
        supportService.markRead(user(authentication), userId);
    }

    private boolean isImpersonated(HttpServletRequest request) {
        return Boolean.TRUE.equals(request.getAttribute(JwtAuthenticationFilter.IMPERSONATED_ATTRIBUTE));
    }

    private void refuseImpersonation(HttpServletRequest request) {
        if (isImpersonated(request)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No disponible mientras entras como otro usuario");
        }
    }

    private User user(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser();
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión inválida");
    }
}
