package com.example.gym.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** What anyone can change about themselves: name, phone and photo. */
public record UpdateProfileRequest(
        @NotBlank(message = "El nombre es obligatorio") @Size(max = 80, message = "El nombre es muy largo") String name,
        @Size(max = 30, message = "El celular es muy largo") String phone,
        String avatar) {
}
