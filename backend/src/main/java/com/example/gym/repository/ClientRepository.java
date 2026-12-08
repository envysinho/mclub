package com.example.gym.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.gym.entity.Client;

public interface ClientRepository extends JpaRepository<Client, Long> {
    List<Client> findByDeletedAtIsNull();

    long countByDeletedAtIsNull();
}
