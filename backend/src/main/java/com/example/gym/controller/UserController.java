package com.example.gym.controller;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.example.gym.dto.CreateUserRequest;
import com.example.gym.dto.ImpersonationResponse;
import com.example.gym.dto.ProfileStatsResponse;
import com.example.gym.dto.UpdateProfileRequest;
import com.example.gym.dto.UpdateUserRequest;
import com.example.gym.dto.UpdateUserResponse;
import com.example.gym.dto.UserResponse;
import com.example.gym.dto.UserTokenResponse;
import com.example.gym.entity.User;
import com.example.gym.service.ProfileService;
import com.example.gym.service.UserService;
import com.example.gym.security.JwtService;
import com.example.gym.security.UserPrincipal;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private static final Logger logger = LoggerFactory.getLogger(UserController.class);

    private final UserService userService;
    private final JwtService jwtService;
    private final ProfileService profileService;

    public UserController(
            UserService userService,
            JwtService jwtService,
            ProfileService profileService) {
        this.userService = userService;
        this.jwtService = jwtService;
        this.profileService = profileService;
    }

    /** Anyone signed in can change their own name, phone and photo. */
    @PutMapping("/me")
    public UpdateUserResponse updateProfile(
            @Valid @RequestBody UpdateProfileRequest request,
            Authentication authentication) {
        UserResponse user = profileService.update(authenticatedUser(authentication), request);
        return new UpdateUserResponse(user, null);
    }

    /** Anyone signed in can change their own password by giving the current one. */
    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(
            @Valid @RequestBody com.example.gym.dto.ChangePasswordRequest request,
            Authentication authentication) {
        profileService.changePassword(authenticatedUser(authentication), request);
    }

    @GetMapping("/me/stats")
    public ProfileStatsResponse profileStats(Authentication authentication) {
        return profileService.stats(authenticatedUser(authentication));
    }

    @GetMapping
    public List<UserResponse> listUsers(Authentication authentication) {
        return userService.findAll(authenticatedUser(authentication));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createUser(@Valid @RequestBody CreateUserRequest request, Authentication authentication) {
        return userService.create(request, authenticatedUser(authentication));
    }

    @GetMapping("/{id}/token")
    public UserTokenResponse getUserToken(
            @PathVariable("id") Long id,
            Authentication authentication) {
        User target = userService.getTokenTarget(id, authenticatedUser(authentication));
        return new UserTokenResponse(jwtService.generateToken(target));
    }

    @PutMapping("/{id}")
    public UpdateUserResponse updateUser(
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateUserRequest request,
            Authentication authentication) {
        UserResponse user = userService.update(id, request, authenticatedUser(authentication));
        String token = isAuthenticatedUser(authentication, user.id())
                ? jwtService.generateTokenForUserId(user.id())
                : null;
        return new UpdateUserResponse(user, token);
    }

    @PostMapping("/{id}/impersonate")
    public ImpersonationResponse impersonateUser(
            @PathVariable("id") Long id,
            Authentication authentication) {
        User actor = authenticatedUser(authentication);
        User target = userService.impersonate(id, actor);
        logger.info(
                "SUDO impersonation started: actorId={} actorUsername={} targetId={} targetUsername={}",
                actor.getId(),
                actor.getUsername(),
                target.getId(),
                target.getUsername());
        return new ImpersonationResponse(
                UserResponse.from(target),
                jwtService.generateImpersonationToken(target, actor),
                UserResponse.from(actor));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(
            @PathVariable("id") Long id,
            Authentication authentication) {
        userService.delete(id, authenticatedUser(authentication));
    }

    private boolean isAuthenticatedUser(Authentication authentication, Long userId) {
        return authentication != null
                && authentication.getPrincipal() instanceof UserPrincipal principal
                && principal.getUser().getId().equals(userId);
    }

    private com.example.gym.entity.User authenticatedUser(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser();
        }
        throw new org.springframework.web.server.ResponseStatusException(
                org.springframework.http.HttpStatus.UNAUTHORIZED, "Sesión inválida");
    }
}
