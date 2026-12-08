package com.example.gym.service;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.ClientResponse;
import com.example.gym.dto.CreateClientRequest;
import com.example.gym.dto.UpdateClientRequest;
import com.example.gym.entity.Client;
import com.example.gym.entity.ClientMembership;
import com.example.gym.entity.User;
import com.example.gym.model.MembershipStatus;
import com.example.gym.repository.ClientMembershipRepository;
import com.example.gym.repository.ClientRepository;
import com.example.gym.repository.MovementRepository;

@Service
public class ClientService {

    private final ClientRepository clientRepository;
    private final ClientMembershipRepository clientMembershipRepository;
    private final MovementRepository movementRepository;
    private final MembershipStatusService membershipStatusService;

    public ClientService(
            ClientRepository clientRepository,
            ClientMembershipRepository clientMembershipRepository,
            MovementRepository movementRepository,
            MembershipStatusService membershipStatusService) {
        this.clientRepository = clientRepository;
        this.clientMembershipRepository = clientMembershipRepository;
        this.movementRepository = movementRepository;
        this.membershipStatusService = membershipStatusService;
    }

    @Transactional(readOnly = true)
    public List<ClientResponse> findAll() {
        membershipStatusService.refreshExpiredMemberships();
        return clientRepository.findByDeletedAtIsNull().stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ClientResponse findById(Long id) {
        membershipStatusService.refreshExpiredMemberships();
        return toResponse(getClientOrThrow(id));
    }

    @Transactional
    public ClientResponse create(CreateClientRequest request, User createdBy) {
        Client client = new Client();
        applyFields(client, request.firstName(), request.lastName(),
                request.phone(), request.documentId());
        client.setActive(request.active() == null || request.active());
        client.setCreatedBy(createdBy);
        return toResponse(clientRepository.save(client));
    }

    @Transactional
    public ClientResponse update(Long id, UpdateClientRequest request) {
        Client client = getClientOrThrow(id);
        applyFields(client, request.firstName(), request.lastName(),
                request.phone(), request.documentId());
        if (request.active() != null) {
            client.setActive(request.active());
        }
        return toResponse(clientRepository.save(client));
    }

    @Transactional
    public void delete(Long id) {
        Client client = getClientOrThrow(id);
        // Soft delete: the client disappears from the lists, but their sales, memberships and
        // attendances stay, so reports and past movements keep the client's name.
        client.setDeletedAt(java.time.Instant.now());
        client.setActive(false);
        clientMembershipRepository
                .findByClientIdAndStatusIn(client.getId(), List.of(MembershipStatus.ACTIVE, MembershipStatus.PENDING))
                .forEach(membership -> membership.setStatus(MembershipStatus.CANCELLED));
        clientRepository.save(client);
    }

    Client getClientOrThrow(Long id) {
        return clientRepository.findById(id)
                .filter(client -> !client.isDeleted())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cliente no encontrado"));
    }

    private ClientResponse toResponse(Client client) {
        ClientMembership activeMembership = clientMembershipRepository
                .findFirstByClientIdAndStatusInOrderByEndDateDesc(
                        client.getId(),
                        List.of(MembershipStatus.ACTIVE, MembershipStatus.PENDING))
                .orElse(null);
        ClientMembership lastExpiredMembership = activeMembership != null ? null
                : clientMembershipRepository
                        .findFirstByClientIdAndStatusOrderByEndDateDesc(client.getId(), MembershipStatus.EXPIRED)
                        .orElse(null);
        return ClientResponse.from(client, activeMembership, lastExpiredMembership);
    }

    private void applyFields(
            Client client,
            String firstName,
            String lastName,
            String phone,
            String documentId) {
        client.setFirstName(firstName.trim());
        client.setLastName(lastName.trim());
        client.setPhone(trimToNull(phone));
        client.setDocumentId(trimToNull(documentId));
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
