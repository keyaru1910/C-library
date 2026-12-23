package com.elibrary.reservations;

import com.elibrary.reservations.ReservationDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * API đặt trước sách cho bạn đọc và quản lý hàng đợi cho thủ thư.
 */
@RestController
@RequestMapping("/api/v1/reservations")
@RequiredArgsConstructor
public class ReservationController {

    private final ReservationService reservationService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse createReservation(
            @Valid @RequestBody CreateReservationRequest request,
            Authentication authentication
    ) {
        return reservationService.reserveForUser(authentication.getName(), request);
    }

    @GetMapping("/me")
    public List<ReservationResponse> myReservations(Authentication authentication) {
        return reservationService.listMyReservations(authentication.getName());
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public Page<ReservationResponse> searchReservations(
            @RequestParam(required = false) Long bookId,
            @RequestParam(required = false) ReservationStatus status,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return reservationService.searchReservations(bookId, status, pageable);
    }

    @DeleteMapping("/{id}")
    public ReservationResponse cancelReservation(@PathVariable Long id, Authentication authentication) {
        boolean isStaff = authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN") || a.getAuthority().equals("ROLE_LIBRARIAN"));
        return reservationService.cancelReservation(id, authentication.getName(), isStaff);
    }

    @PostMapping("/{id}/ready")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public ReservationResponse markReady(@PathVariable Long id, Authentication authentication) {
        return reservationService.markReady(id, authentication.getName());
    }

    @PostMapping("/{id}/fulfill")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public ReservationResponse markFulfilled(@PathVariable Long id, Authentication authentication) {
        return reservationService.markFulfilled(id, authentication.getName());
    }
}
