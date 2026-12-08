package com.example.gym.repository;

import java.time.Instant;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.gym.entity.Product;

public interface ProductRepository extends JpaRepository<Product, Long> {
    List<Product> findByDeletedAtIsNull();

    long countByDeletedAtIsNull();

    /** Products that still existed at some point from `since` on (for monthly inventory). */
    @Query("SELECT p FROM Product p WHERE p.deletedAt IS NULL OR p.deletedAt >= :since")
    List<Product> findExistingSince(@Param("since") Instant since);
}
