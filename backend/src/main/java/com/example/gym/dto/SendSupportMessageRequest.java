package com.example.gym.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendSupportMessageRequest(
        @NotBlank(message = "Escribe un mensaje") @Size(max = 2000, message = "El mensaje es muy largo") String body) {
}
