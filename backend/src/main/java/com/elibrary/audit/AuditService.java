package com.elibrary.audit;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Ghi nhận và tra cứu nhật ký thao tác hệ thống.
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public record AuditLogDto(
            Long id,
            String actorUsername,
            String action,
            String entityType,
            String entityId,
            String detail,
            LocalDateTime createdAt
    ) {}

    @Transactional
    public void record(String actorUsername, String action, String entityType, String entityId, String detail) {
        AuditLog log = AuditLog.builder()
                .actorUsername(actorUsername)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .detail(detail)
                .build();
        auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogDto> search(String actor, String action, String entityType, Pageable pageable) {
        return auditLogRepository.search(actor, action, entityType, pageable)
                .map(a -> new AuditLogDto(
                        a.getId(),
                        a.getActorUsername(),
                        a.getAction(),
                        a.getEntityType(),
                        a.getEntityId(),
                        a.getDetail(),
                        a.getCreatedAt()
                ));
    }
}
