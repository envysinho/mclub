package com.example.gym.dto;

import java.math.BigDecimal;

/** The signed-in user's own activity: what they registered today and this month. */
public record ProfileStatsResponse(
        long salesToday,
        long salesThisMonth,
        BigDecimal amountThisMonth,
        long attendancesThisMonth) {
}
