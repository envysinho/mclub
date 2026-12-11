package com.example.gym.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Changing your own password: the current one proves it is really you. */
public record ChangePasswordRequest(
        @NotBlank(message = "Escribe tu contraseña actual") String currentPassword,
        @NotBlank(message = "Escribe la nueva contraseña")
        @Size(min = 6, max = 72, message = "La nueva contraseña debe tener entre 6 y 72 caracteres") String newPassword) {
}
