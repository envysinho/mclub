package com.example.gym.service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.ChangePasswordRequest;
import com.example.gym.dto.ProfileStatsResponse;
import com.example.gym.dto.UpdateProfileRequest;
import com.example.gym.dto.UserResponse;
import com.example.gym.entity.User;
import com.example.gym.repository.ClientAttendanceRepository;
import com.example.gym.repository.MovementRepository;
import com.example.gym.repository.UserRepository;

/** The signed-in user's own profile: name, phone, photo and a summary of their activity. */
@Service
public class ProfileService {

    // About 200 KB of base64: enough for a 256 px JPEG, far below anything that hurts the database.
    private static final int MAX_AVATAR_LENGTH = 280_000;

    private final UserRepository userRepository;
    private final MovementRepository movementRepository;
    private final ClientAttendanceRepository attendanceRepository;
    private final PasswordEncoder passwordEncoder;

    public ProfileService(
            UserRepository userRepository,
            MovementRepository movementRepository,
            ClientAttendanceRepository attendanceRepository,
            PasswordEncoder passwordEncoder) {
        this.passwordEncoder = passwordEncoder;
        this.userRepository = userRepository;
        this.movementRepository = movementRepository;
        this.attendanceRepository = attendanceRepository;
    }

    @Transactional
    public UserResponse update(User actor, UpdateProfileRequest request) {
        User user = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        user.setName(request.name().trim());

        String phone = request.phone() == null ? "" : request.phone().trim();
        user.setPhone(phone.isEmpty() ? null : phone);

        String avatar = request.avatar() == null ? "" : request.avatar().trim();
        if (!avatar.isEmpty()) {
            if (!avatar.startsWith("data:image/")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La foto no es una imagen válida");
            }
            if (avatar.length() > MAX_AVATAR_LENGTH) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La foto es muy pesada");
            }
        }
        user.setAvatar(avatar.isEmpty() ? null : avatar);

        return UserResponse.from(userRepository.save(user));
    }

    @Transactional
    public void changePassword(User actor, ChangePasswordRequest request) {
        User user = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));

        // 400, not 401: a 401 would make the app sign the person out for a simple typo.
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La contraseña actual no es correcta");
        }
        if (request.currentPassword().equals(request.newPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La nueva contraseña debe ser distinta a la actual");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
    }

    @Transactional(readOnly = true)
    public ProfileStatsResponse stats(User actor) {
        ZoneId zone = ZoneId.systemDefault();
        LocalDate today = LocalDate.now(zone);
        LocalDate monthStart = today.withDayOfMonth(1);
        Instant dayStart = today.atStartOfDay(zone).toInstant();
        Instant dayEnd = today.plusDays(1).atStartOfDay(zone).toInstant();
        Instant monthStartInstant = monthStart.atStartOfDay(zone).toInstant();
        Instant monthEnd = monthStart.plusMonths(1).atStartOfDay(zone).toInstant();

        return new ProfileStatsResponse(
                movementRepository.countByCreatedByIdBetween(actor.getId(), dayStart, dayEnd),
                movementRepository.countByCreatedByIdBetween(actor.getId(), monthStartInstant, monthEnd),
                movementRepository.sumAmountByCreatedByIdBetween(actor.getId(), monthStartInstant, monthEnd),
                attendanceRepository.countByRegisteredByIdAndAttendanceDateBetween(actor.getId(), monthStart, today));
    }
}
