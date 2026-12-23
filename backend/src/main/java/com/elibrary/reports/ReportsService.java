package com.elibrary.reports;

import com.elibrary.catalog.CatalogBook;
import com.elibrary.catalog.CatalogBookRepository;
import com.elibrary.circulation.FineRepository;
import com.elibrary.circulation.FineStatus;
import com.elibrary.circulation.LoanItem;
import com.elibrary.circulation.LoanItemRepository;
import com.elibrary.inventory.BookCopyRepository;
import com.elibrary.inventory.CopyStatus;
import com.elibrary.readers.ReaderRepository;
import com.elibrary.reports.ReportsDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Tổng hợp số liệu thống kê và xuất báo cáo CSV (hỗ trợ UTF-8 BOM cho Excel).
 */
@Service
@RequiredArgsConstructor
public class ReportsService {

    private final CatalogBookRepository bookRepository;
    private final BookCopyRepository copyRepository;
    private final ReaderRepository readerRepository;
    private final LoanItemRepository loanItemRepository;
    private final FineRepository fineRepository;

    @Transactional(readOnly = true)
    public ReportSummary getSummary() {
        long totalTitles = bookRepository.count();
        long totalCopies = copyRepository.count();
        long availableCopies = copyRepository.countByStatus(CopyStatus.AVAILABLE);
        long borrowedCopies = copyRepository.countByStatus(CopyStatus.BORROWED);
        long totalReaders = readerRepository.count();
        long overdueCount = loanItemRepository.findOverdueItems(LocalDate.now()).size();
        BigDecimal unpaidFines = fineRepository.sumAmountByStatus(FineStatus.UNPAID);

        return new ReportSummary(
                totalTitles,
                totalCopies,
                availableCopies,
                borrowedCopies,
                totalReaders,
                overdueCount,
                unpaidFines
        );
    }

    @Transactional(readOnly = true)
    public List<OverdueReportItem> getOverdueItems() {
        LocalDate today = LocalDate.now();
        return loanItemRepository.findOverdueItems(today).stream()
                .map(item -> toOverdueItem(item, today))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InventoryReportItem> getInventoryReport() {
        return bookRepository.findAll().stream()
                .map(this::toInventoryItem)
                .toList();
    }

    @Transactional(readOnly = true)
    public byte[] exportOverdueCsv() {
        List<OverdueReportItem> items = getOverdueItems();
        StringBuilder sb = new StringBuilder();
        sb.append("Mã phiếu,Mã bạn đọc,Họ tên bạn đọc,Lớp,Mã vạch sách,Tên sách,Hạn trả,Số ngày quá hạn\n");
        for (OverdueReportItem item : items) {
            sb.append(csv(item.loanCode())).append(',')
                    .append(csv(item.readerCode())).append(',')
                    .append(csv(item.readerName())).append(',')
                    .append(csv(item.className())).append(',')
                    .append(csv(item.barcode())).append(',')
                    .append(csv(item.bookTitle())).append(',')
                    .append(csv(item.dueDate().toString())).append(',')
                    .append(item.daysOverdue())
                    .append('\n');
        }
        return withUtf8Bom(sb.toString());
    }

    @Transactional(readOnly = true)
    public byte[] exportInventoryCsv() {
        List<InventoryReportItem> items = getInventoryReport();
        StringBuilder sb = new StringBuilder();
        sb.append("ID,ISBN,Tên đầu sách,Vị trí kệ,Tổng bản,Sẵn sàng,Đang mượn,Mất/Hỏng\n");
        for (InventoryReportItem item : items) {
            sb.append(item.bookId()).append(',')
                    .append(csv(item.isbn())).append(',')
                    .append(csv(item.title())).append(',')
                    .append(csv(item.shelfLocation())).append(',')
                    .append(item.totalCopies()).append(',')
                    .append(item.availableCopies()).append(',')
                    .append(item.borrowedCopies()).append(',')
                    .append(item.lostOrDamagedCopies())
                    .append('\n');
        }
        return withUtf8Bom(sb.toString());
    }

    private OverdueReportItem toOverdueItem(LoanItem item, LocalDate today) {
        long days = Math.max(0, ChronoUnit.DAYS.between(item.getDueDate(), today));
        var reader = item.getLoan().getReader();
        String className = reader.getSchoolClass() != null ? reader.getSchoolClass().getName() : "";
        return new OverdueReportItem(
                item.getId(),
                item.getLoan().getLoanCode(),
                reader.getReaderCode(),
                reader.getFullName(),
                className,
                item.getBookCopy().getBarcode(),
                item.getBookCopy().getBook().getTitle(),
                item.getDueDate(),
                days
        );
    }

    private InventoryReportItem toInventoryItem(CatalogBook book) {
        long total = copyRepository.countByBookId(book.getId());
        long available = copyRepository.countByBookIdAndStatus(book.getId(), CopyStatus.AVAILABLE);
        long borrowed = copyRepository.countByBookIdAndStatus(book.getId(), CopyStatus.BORROWED);
        long lost = copyRepository.countByBookIdAndStatus(book.getId(), CopyStatus.LOST);
        long damaged = copyRepository.countByBookIdAndStatus(book.getId(), CopyStatus.DAMAGED);
        return new InventoryReportItem(
                book.getId(),
                book.getIsbn(),
                book.getTitle(),
                book.getShelfLocation(),
                total,
                available,
                borrowed,
                lost + damaged
        );
    }

    private String csv(String value) {
        if (value == null) return "";
        String escaped = value.replace("\"", "\"\"");
        if (escaped.contains(",") || escaped.contains("\"") || escaped.contains("\n") || escaped.contains("\r")) {
            return "\"" + escaped + "\"";
        }
        return escaped;
    }

    private byte[] withUtf8Bom(String content) {
        byte[] bom = new byte[] {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
        byte[] data = content.getBytes(StandardCharsets.UTF_8);
        byte[] result = new byte[bom.length + data.length];
        System.arraycopy(bom, 0, result, 0, bom.length);
        System.arraycopy(data, 0, result, bom.length, data.length);
        return result;
    }
}
