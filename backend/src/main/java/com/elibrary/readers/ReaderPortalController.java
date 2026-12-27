package com.elibrary.readers;

import com.elibrary.circulation.*;
import com.elibrary.circulation.CirculationDtos.FineResponse;
import com.elibrary.circulation.CirculationDtos.LoanItemResponse;
import com.elibrary.readers.ReaderDtos.ReaderResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/**
 * Cổng thông tin cá nhân dành cho bạn đọc (học sinh, giáo viên) tự tra cứu thẻ, sách đang mượn và khoản phạt.
 */
@RestController
@RequestMapping("/api/v1/portal")
@RequiredArgsConstructor
public class ReaderPortalController {

    private final ReaderRepository readerRepository;
    private final LoanItemRepository loanItemRepository;
    private final FineRepository fineRepository;
    private final CirculationService circulationService;

    @GetMapping("/profile")
    @Transactional(readOnly = true)
    public ReaderResponse myProfile(Authentication authentication) {
        Reader r = resolveReader(authentication.getName());
        SchoolClass sc = r.getSchoolClass();
        return new ReaderResponse(
                r.getId(),
                r.getReaderCode(),
                r.getFullName(),
                r.getReaderType(),
                sc != null ? sc.getId() : null,
                sc != null ? sc.getName() : null,
                sc != null ? sc.getAcademicYear() : null,
                r.getEmail(),
                r.getPhone(),
                r.getCardStatus(),
                r.getCreatedAt()
        );
    }

    @GetMapping("/loans")
    @Transactional(readOnly = true)
    public Page<LoanItemResponse> myLoans(
            @RequestParam(required = false) LoanItemStatus status,
            @PageableDefault(size = 20) Pageable pageable,
            Authentication authentication
    ) {
        Reader r = resolveReader(authentication.getName());
        return loanItemRepository.findByReaderId(r.getId(), status, pageable)
                .map(item -> new LoanItemResponse(
                        item.getId(),
                        item.getLoan().getId(),
                        item.getLoan().getLoanCode(),
                        item.getBookCopy().getId(),
                        item.getBookCopy().getBarcode(),
                        item.getBookCopy().getBook().getId(),
                        item.getBookCopy().getBook().getTitle(),
                        item.getDueDate(),
                        item.getReturnedAt(),
                        item.getRenewCount(),
                        item.getStatus(),
                        r.getReaderCode(),
                        r.getFullName()
                ));
    }

    @PostMapping("/loans/{itemId}/return-request")
    public LoanItemResponse requestReturn(
            @PathVariable Long itemId,
            Authentication authentication
    ) {
        return circulationService.requestReturnItem(itemId, authentication.getName());
    }

    @GetMapping("/fines")
    @Transactional(readOnly = true)
    public Page<FineResponse> myFines(
            @RequestParam(required = false) FineStatus status,
            @PageableDefault(size = 20) Pageable pageable,
            Authentication authentication
    ) {
        Reader r = resolveReader(authentication.getName());
        return fineRepository.search(r.getId(), status, pageable)
                .map(f -> new FineResponse(
                        f.getId(),
                        r.getId(),
                        r.getReaderCode(),
                        r.getFullName(),
                        f.getLoanItem() != null ? f.getLoanItem().getId() : null,
                        f.getAmount(),
                        f.getReason(),
                        f.getStatus(),
                        f.getCreatedAt(),
                        f.getResolvedAt()
                ));
    }

    private Reader resolveReader(String username) {
        return readerRepository.findByUserUsername(username)
                .orElseThrow(() -> new IllegalStateException("Tài khoản chưa được liên kết với hồ sơ bạn đọc"));
    }
}
