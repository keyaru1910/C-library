package com.elibrary.reports;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Các DTO cho thống kê Dashboard và báo cáo nghiệp vụ thư viện.
 */
public final class ReportsDtos {
    private ReportsDtos() {}

    public record ReportSummary(
            long totalTitles,
            long totalCopies,
            long availableCopies,
            long borrowedCopies,
            long totalReaders,
            long overdueItemsCount,
            BigDecimal unpaidFinesTotal
    ) {}

    public record OverdueReportItem(
            Long loanItemId,
            String loanCode,
            String readerCode,
            String readerName,
            String className,
            String barcode,
            String bookTitle,
            LocalDate dueDate,
            long daysOverdue
    ) {}

    public record InventoryReportItem(
            Long bookId,
            String isbn,
            String title,
            String shelfLocation,
            long totalCopies,
            long availableCopies,
            long borrowedCopies,
            long lostOrDamagedCopies
    ) {}
}
