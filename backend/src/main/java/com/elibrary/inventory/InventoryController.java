package com.elibrary.inventory;

import com.elibrary.inventory.InventoryDtos.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * API quản lý bản sách vật lý và mã vạch (barcode).
 */
@RestController
@RequestMapping("/api/v1/copies")
@RequiredArgsConstructor
public class InventoryController {

    private final InventoryService inventoryService;

    @GetMapping
    public Page<BookCopyResponse> searchCopies(
            @RequestParam(required = false) Long bookId,
            @RequestParam(required = false) CopyStatus status,
            @RequestParam(required = false) String barcode,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return inventoryService.searchCopies(bookId, status, barcode, pageable);
    }

    @GetMapping("/barcode/{barcode}")
    public BookCopyResponse getByBarcode(@PathVariable String barcode) {
        return inventoryService.getByBarcode(barcode);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public BookCopyResponse createCopy(@Valid @RequestBody BookCopyRequest request) {
        return inventoryService.createCopy(request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public BookCopyResponse updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody BookCopyStatusUpdateRequest request
    ) {
        return inventoryService.updateStatus(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN')")
    public void deleteCopy(@PathVariable Long id) {
        inventoryService.deleteCopy(id);
    }
}
