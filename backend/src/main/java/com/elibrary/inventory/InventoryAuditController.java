package com.elibrary.inventory;

import com.elibrary.inventory.InventoryAuditDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * API kiểm kê kho sách theo kệ hoặc toàn kho.
 */
@RestController
@RequestMapping("/api/v1/inventory-audits")
@RequiredArgsConstructor
public class InventoryAuditController {

    private final InventoryAuditService auditService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public List<InventoryAuditResponse> listAudits() {
        return auditService.listAudits();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public InventoryAuditResponse getAudit(@PathVariable Long id) {
        return auditService.getAudit(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public InventoryAuditResponse createAudit(
            @RequestBody(required = false) CreateAuditRequest request,
            Authentication authentication
    ) {
        return auditService.createAudit(request, authentication.getName());
    }

    @PostMapping("/{id}/scan")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public InventoryAuditResponse scanBarcode(
            @PathVariable Long id,
            @Valid @RequestBody AuditScanRequest request
    ) {
        return auditService.scanBarcode(id, request.barcode());
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public InventoryAuditResponse completeAudit(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return auditService.completeAudit(id, authentication.getName());
    }
}
