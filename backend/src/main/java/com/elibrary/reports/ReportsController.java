package com.elibrary.reports;

import com.elibrary.reports.ReportsDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * API thống kê Dashboard, báo cáo quá hạn / tồn kho và xuất tệp CSV.
 */
@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'LIBRARIAN', 'MANAGEMENT')")
public class ReportsController {

    private final ReportsService reportsService;

    @GetMapping("/summary")
    public ReportSummary summary() {
        return reportsService.getSummary();
    }

    @GetMapping("/overdue")
    public List<OverdueReportItem> overdue() {
        return reportsService.getOverdueItems();
    }

    @GetMapping("/inventory")
    public List<InventoryReportItem> inventory() {
        return reportsService.getInventoryReport();
    }

    @GetMapping("/overdue/export")
    public ResponseEntity<byte[]> exportOverdueCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"bao-cao-qua-han.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(reportsService.exportOverdueCsv());
    }

    @GetMapping("/inventory/export")
    public ResponseEntity<byte[]> exportInventoryCsv() {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"bao-cao-ton-kho.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(reportsService.exportInventoryCsv());
    }
}
