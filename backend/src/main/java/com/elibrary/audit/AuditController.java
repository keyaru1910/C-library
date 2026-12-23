package com.elibrary.audit;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * API tra cứu nhật ký thao tác hệ thống (dành cho Admin và Ban giám hiệu).
 */
@RestController
@RequestMapping("/api/v1/audit-logs")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'MANAGEMENT')")
public class AuditController {

    private final AuditService auditService;

    @GetMapping
    public Page<AuditService.AuditLogDto> search(
            @RequestParam(required = false) String actor,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityType,
            @PageableDefault(size = 30) Pageable pageable
    ) {
        return auditService.search(actor, action, entityType, pageable);
    }
}
