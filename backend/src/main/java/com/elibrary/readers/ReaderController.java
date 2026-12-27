package com.elibrary.readers;

import com.elibrary.readers.ReaderDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * API quản lý lớp học và hồ sơ bạn đọc.
 */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ReaderController {

    private final ReaderService readerService;

    @GetMapping("/classes")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public List<SchoolClassResponse> listClasses() {
        return readerService.listClasses();
    }

    @PostMapping("/classes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public SchoolClassResponse createClass(@Valid @RequestBody SchoolClassRequest request) {
        return readerService.createClass(request);
    }

    @GetMapping("/readers")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
    public Page<ReaderResponse> searchReaders(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long classId,
            @RequestParam(required = false) ReaderType readerType,
            @RequestParam(required = false) CardStatus cardStatus,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return readerService.searchReaders(keyword, classId, readerType, cardStatus, pageable);
    }

    @GetMapping("/readers/code/{readerCode}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public ReaderResponse getByCode(@PathVariable String readerCode) {
        return readerService.getByCode(readerCode);
    }

    @PostMapping("/readers")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public ReaderResponse createReader(@Valid @RequestBody ReaderRequest request) {
        return readerService.createReader(request);
    }

    @PutMapping("/readers/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public ReaderResponse updateReader(
            @PathVariable Long id,
            @Valid @RequestBody ReaderRequest request
    ) {
        return readerService.updateReader(id, request);
    }

    @DeleteMapping("/readers/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public void deleteReader(@PathVariable Long id) {
        readerService.deleteReader(id);
    }
}
