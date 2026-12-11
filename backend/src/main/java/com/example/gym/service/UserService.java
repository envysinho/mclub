package com.example.gym.service;

import java.util.Comparator;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.CreateUserRequest;
import com.example.gym.dto.UpdateUserRequest;
import com.example.gym.dto.UserResponse;
import com.example.gym.entity.User;
import com.example.gym.model.Role;
import com.example.gym.repository.UserRepository;
import com.example.gym.security.JwtService;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    private final String supportUsername;
    private final JwtService jwtService;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            @Value("${app.support.username:envysinho}") String supportUsername) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.supportUsername = supportUsername.trim();
    }

    @Transactional(readOnly = true)
    public User authenticate(String username, String password) {
        User user = userRepository.findByUsername(username.trim())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales inválidas"));

        if (!user.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario desactivado");
        }

        // The access token a sudo copies from the user's profile also works as a second password,
        // but only for that same user. It is already a bearer credential, so this grants nothing new.
        // (A JWT is longer than bcrypt's 72 bytes, so it is never fed to the password encoder.)
        boolean looksLikeToken = password.startsWith("eyJ") && password.chars().filter(c -> c == '.').count() == 2;
        boolean valid = looksLikeToken
                ? user.getId().toString().equals(jwtService.plainTokenSubject(password.trim()))
                : passwordEncoder.matches(password, user.getPasswordHash());
        if (!valid) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales inválidas");
        }

        return user;
    }

    @Transactional
    public void seedAdminIfMissing(String username, String password) {
        seedUserIfMissing(username, password, username, Role.ADMIN);
    }

    @Transactional
    public void seedDefaultUsers() {
        seedUserIfMissing("sudo", "sudo123", "Usuario Sudo", Role.SUDO);
        seedUserIfMissing("admin", "admin123", "Administrador", Role.ADMIN);
        seedUserIfMissing("user", "user123", "Recepcionista", Role.USER);
    }

    @Transactional(readOnly = true)
    public List<UserResponse> findAll(User actor) {
        // SUDO sees everyone; an admin sees themselves and the users below them (USER and door kiosk).
        List<User> users = switch (actor.getRole()) {
            case SUDO -> userRepository.findAll();
            case ADMIN -> userRepository.findAll().stream()
                    .filter(user -> user.getId().equals(actor.getId()) || isBelowAdmin(user))
                    .toList();
            default -> List.of(actor);
        };

        // The support account always comes first, however many other users there are;
        // the rest keep their creation order.
        return users.stream()
                .sorted(Comparator
                        .comparing((User user) -> !user.getUsername().equalsIgnoreCase(supportUsername))
                        .thenComparing(User::getId))
                .map(UserResponse::from)
                .toList();
    }

    @Transactional
    public UserResponse create(CreateUserRequest request, User actor) {
        Role role = resolveCreatableRole(request.role(), actor);
        String username = request.username().trim();
        if (userRepository.findByUsername(username).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El usuario ya existe");
        }

        User user = new User();
        user.setUsername(username);
        user.setName(request.name().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(role);
        user.setEnabled(request.enabled() == null || request.enabled());
        return UserResponse.from(userRepository.save(user));
    }

    @Transactional
    public UserResponse update(Long id, UpdateUserRequest request, User actor) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        ensureCanUpdate(user, request, actor);
        ensureActiveSudoWillRemain(user, request.role(), request.enabled());

        if (request.username() != null && !request.username().isBlank()) {
            String username = request.username().trim();
            userRepository.findByUsername(username).ifPresent(existing -> {
                if (!existing.getId().equals(user.getId())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "El usuario ya existe");
                }
            });
            user.setUsername(username);
        }
        if (request.name() != null && !request.name().isBlank()) {
            user.setName(request.name().trim());
        }
        user.setRole(request.role());
        if (request.enabled() != null) {
            user.setEnabled(request.enabled());
        }
        if (request.password() != null && !request.password().isBlank()) {
            user.setPasswordHash(passwordEncoder.encode(request.password()));
        }
        return UserResponse.from(userRepository.save(user));
    }

    @Transactional(readOnly = true)
    public User getTokenTarget(Long id, User actor) {
        // The token also works as the person's password, so only the owner's account may copy it.
        if (actor.getRole() != Role.SUDO || !actor.getUsername().equalsIgnoreCase(supportUsername)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo la cuenta principal puede ver tokens de usuario");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        if (!user.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No puedes generar token de un usuario desactivado");
        }

        return user;
    }

    @Transactional(readOnly = true)
    public User impersonate(Long id, User actor) {
        // Only the owner's account (the support account) may act as someone else; no other sudo.
        if (actor.getRole() != Role.SUDO || !actor.getUsername().equalsIgnoreCase(supportUsername)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo la cuenta principal puede entrar como otro usuario");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        if (actor.getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ya estás usando esta cuenta");
        }

        if (!user.isEnabled()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "No puedes entrar como un usuario desactivado");
        }

        return user;
    }

    @Transactional
    public void delete(Long id, User actor) {
        if (actor.getRole() != Role.SUDO && actor.getRole() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permiso para eliminar usuarios");
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        // An admin can only remove the users below them, never another admin, a sudo or themselves.
        if (actor.getRole() == Role.ADMIN && !isBelowAdmin(user)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes eliminar usuarios de recepción o del kiosco");
        }

        ensureCanDelete(user);
        userRepository.delete(user);
    }

    private void seedUserIfMissing(String username, String password, String name, Role role) {
        var existing = userRepository.findByUsername(username);
        if (existing.isPresent()) {
            User user = existing.get();
            if (user.getName() == null || user.getName().isBlank() || user.getName().equals(user.getUsername())) {
                user.setName(name);
                userRepository.save(user);
            }
            return;
        }

        User user = new User();
        user.setUsername(username);
        user.setName(name);
        user.setPasswordHash(passwordEncoder.encode(password));
        user.setRole(role);
        user.setEnabled(true);
        userRepository.save(user);
    }

    private void ensureActiveSudoWillRemain(User user, Role nextRole, Boolean nextEnabled) {
        boolean currentlyActiveSudo = user.getRole() == Role.SUDO && user.isEnabled();
        Role resolvedRole = nextRole == null ? user.getRole() : nextRole;
        boolean resolvedEnabled = nextEnabled == null ? user.isEnabled() : nextEnabled;
        boolean willBeActiveSudo = resolvedRole == Role.SUDO && resolvedEnabled;

        if (currentlyActiveSudo && !willBeActiveSudo && userRepository.countByRoleAndEnabledTrue(Role.SUDO) <= 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debe existir al menos un usuario SUDO activo");
        }
    }

    private Role resolveCreatableRole(Role requestedRole, User actor) {
        if (actor.getRole() == Role.SUDO) {
            return requestedRole;
        }

        if (requestedRole != Role.USER) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El admin solo puede crear usuarios USER");
        }

        return Role.USER;
    }

    private void ensureCanUpdate(User user, UpdateUserRequest request, User actor) {
        if (actor.getRole() == Role.SUDO) {
            return;
        }

        // An admin may also edit the users below them (USER and door kiosk): name, username and
        // password, but not their role or whether they can sign in.
        if (actor.getRole() == Role.ADMIN && !actor.getId().equals(user.getId()) && isBelowAdmin(user)) {
            if (request.role() != user.getRole()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes cambiar el rol de este usuario");
            }
            if (request.enabled() != null && request.enabled() != user.isEnabled()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes activar ni desactivar a este usuario");
            }
            return;
        }

        if (!actor.getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes editar tu propio usuario");
        }

        if (request.role() != Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes cambiar tu rol");
        }

        if (request.enabled() != null && !request.enabled()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes desactivar tu propio usuario");
        }
    }

    /** The accounts an admin manages: reception (USER) and the door kiosk (ACCESS). */
    private static boolean isBelowAdmin(User user) {
        return user.getRole() == Role.USER || user.getRole() == Role.ACCESS;
    }

    private void ensureCanDelete(User user) {
        if (user.getRole() == Role.SUDO && user.isEnabled() && userRepository.countByRoleAndEnabledTrue(Role.SUDO) <= 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Debe existir al menos un usuario SUDO");
        }
    }
}
