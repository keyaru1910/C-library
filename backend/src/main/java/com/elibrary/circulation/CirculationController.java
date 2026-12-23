package com.elibrary.circulation;

import com.elibrary.circulation.CirculationDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/**
 * API nghiệp vụ quầy mượn, trả, gia hạn sách và xử lý phạt quá hạn.
 */
@RestController
@RequestMapping("/api/v1/circulation")
@RequiredArgsConstructor
public class CirculationController {

    private final CirculationService circulationService;

    @GetMapping("/loans")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public Page<LoanResponse> searchLoans(
            @RequestParam(required = false) Long readerId,
            @RequestParam(required = false) String keyword,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return circulationService.searchLoans(readerId, keyword, pageable);
    }

    @GetMapping("/loans/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public LoanResponse getLoan(@PathVariable Long id) {
        return circulationService.getLoan(id);
    }

    @PostMapping("/loans")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public LoanResponse createLoan(
            @Valid @RequestBody CreateLoanRequest request,
            Authentication authentication
    ) {
        return circulationService.createLoan(request, authentication.getName());
    }

    @PostMapping("/loans/{loanId}/items/{itemId}/return")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public LoanItemResponse returnItem(
            @PathVariable Long loanId,
            @PathVariable Long itemId,
            Authentication authentication
    ) {
        return circulationService.returnItem(loanId, itemId, authentication.getName());
    }

    @PostMapping("/return-by-barcode")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public LoanItemResponse returnByBarcode(
            @Valid @RequestBody ReturnByBarcodeRequest request,
            Authentication authentication
    ) {
        return circulationService.returnByBarcode(request, authentication.getName());
    }

    @PostMapping("/loans/{loanId}/items/{itemId}/renew")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public LoanItemResponse renewItem(
            @PathVariable Long loanId,
            @PathVariable Long itemId
    ) {
        return circulationService.renewItem(loanId, itemId);
    }

    @GetMapping("/fines")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public Page<FineResponse> searchFines(
            @RequestParam(required = false) Long readerId,
            @RequestParam(required = false) FineStatus status,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return circulationService.searchFines(readerId, status, pageable);
    }

    @PostMapping("/fines/{fineId}/pay")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public FineResponse payFine(@PathVariable Long fineId, Authentication authentication) {
        return circulationService.resolveFine(fineId, FineStatus.PAID, authentication.getName());
    }

    @PostMapping("/fines/{fineId}/waive")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public FineResponse waiveFine(@PathVariable Long fineId, Authentication authentication) {
        return circulationService.resolveFine(fineId, FineStatus.WAIVED, authentication.getName());
    }
}
