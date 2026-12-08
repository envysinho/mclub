package com.example.gym.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import com.example.gym.dto.MovementResponse;
import com.example.gym.entity.Movement;
import com.example.gym.model.MembershipStatus;
import com.example.gym.model.MovementType;
import com.example.gym.model.Role;
import com.example.gym.repository.ClientMembershipRepository;
import com.example.gym.repository.MovementRepository;
import com.example.gym.repository.ProductRepository;
import com.example.gym.security.UserPrincipal;

@Service
public class MovementService {

    // The business day closes in Lima: only movements registered today can be removed.
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("America/Lima");

    private final MovementRepository movementRepository;
    private final ClientMembershipRepository clientMembershipRepository;
    private final ProductRepository productRepository;
    private final InventoryService inventoryService;

    public MovementService(
            MovementRepository movementRepository,
            ClientMembershipRepository clientMembershipRepository,
            ProductRepository productRepository,
            InventoryService inventoryService) {
        this.movementRepository = movementRepository;
        this.clientMembershipRepository = clientMembershipRepository;
        this.productRepository = productRepository;
        this.inventoryService = inventoryService;
    }

    @Transactional(readOnly = true)
    public List<MovementResponse> findRecent(int limit, Authentication authentication) {
        int safeLimit = Math.min(Math.max(limit, 1), 50);
        var movements = isUser(authentication)
                ? movementRepository.findTop20ByCreatedByIdOrderByCreatedAtDesc(authenticatedUserId(authentication))
                : movementRepository.findTop20ByOrderByCreatedAtDesc();

        return movements.stream()
                .limit(safeLimit)
                .map(MovementResponse::from)
                .toList();
    }

    /**
     * Removes a sale registered today. Only the movement is deleted: the client and the
     * product stay. What the sale created is undone without losing history: the membership
     * it sold is marked CANCELLED and the units of a product sale go back to stock.
     */
    @Transactional
    public void delete(Long id) {
        Movement movement = movementRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Movimiento no encontrado"));

        LocalDate movementDay = movement.getCreatedAt().atZone(BUSINESS_ZONE).toLocalDate();
        if (!movementDay.equals(LocalDate.now(BUSINESS_ZONE))) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Solo se pueden eliminar movimientos del día de hoy. Los días anteriores ya están cerrados.");
        }

        if (isMembershipMovement(movement) && movement.getReferenceId() != null) {
            clientMembershipRepository.findById(movement.getReferenceId())
                    .ifPresent(membership -> {
                        membership.setStatus(MembershipStatus.CANCELLED);
                        clientMembershipRepository.save(membership);
                    });
        }

        if (movement.getType() == MovementType.PRODUCT_SALE && movement.getReferenceId() != null) {
            productRepository.findById(movement.getReferenceId())
                    .ifPresent(product -> {
                        product.setStock(product.getStock() + movement.getQuantity());
                        productRepository.save(product);
                        inventoryService.recordSaleReversal(product, movement.getQuantity());
                    });
        }

        movementRepository.delete(movement);
    }

    private boolean isMembershipMovement(Movement movement) {
        return movement.getType() == MovementType.MEMBERSHIP_SALE
                || movement.getType() == MovementType.MEMBERSHIP_RENEWAL;
    }

    private boolean isUser(Authentication authentication) {
        return authentication != null
                && authentication.getPrincipal() instanceof UserPrincipal principal
                && principal.getUser().getRole() == Role.USER;
    }

    private Long authenticatedUserId(Authentication authentication) {
        return ((UserPrincipal) authentication.getPrincipal()).getUser().getId();
    }
}
