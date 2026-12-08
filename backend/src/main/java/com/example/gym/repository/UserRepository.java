package com.example.gym.repository;

import java.util.Optional;

import java.time.Instant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.gym.entity.User;
import com.example.gym.model.Role;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    long countByRole(Role role);
    long countByRoleAndEnabledTrue(Role role);

    /** Bulk update on purpose: it must not touch updated_at or load the (large) avatar. */
    @Modifying
    @Query("update User u set u.lastSeenAt = :now where u.id = :id")
    int touchLastSeen(@Param("id") Long id, @Param("now") Instant now);

    @Modifying
    @Query("update User u set u.offlineAt = :now where u.id = :id")
    int markOffline(@Param("id") Long id, @Param("now") Instant now);
}
