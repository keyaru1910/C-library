package com.elibrary.reservations;

import com.elibrary.audit.AuditService;
import com.elibrary.catalog.CatalogBook;
import com.elibrary.catalog.CatalogBookRepository;
import com.elibrary.readers.CardStatus;
import com.elibrary.readers.Reader;
import com.elibrary.readers.ReaderRepository;
import com.elibrary.reservations.ReservationDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Xử lý nghiệp vụ đặt trước sách và hàng đợi bạn đọc.
 */
@Service
@RequiredArgsConstructor
public class ReservationService {

    private static final List<ReservationStatus> ACTIVE_STATUSES = List.of(
            ReservationStatus.WAITING,
            ReservationStatus.READY
    );

    private final ReservationRepository reservationRepository;
    private final CatalogBookRepository bookRepository;
    private final ReaderRepository readerRepository;
    private final AuditService auditService;

    @Transactional
    public ReservationResponse reserveForUser(String username, CreateReservationRequest request) {
        Reader reader = readerRepository.findByUserUsername(username)
                .orElseThrow(() -> new IllegalStateException("Tài khoản chưa được liên kết với hồ sơ bạn đọc"));

        if (reader.getCardStatus() != CardStatus.ACTIVE) {
            throw new IllegalStateException("Thẻ bạn đọc không ở trạng thái hoạt động");
        }

        CatalogBook book = bookRepository.findById(request.bookId())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đầu sách #" + request.bookId()));

        if (book.isArchived()) {
            throw new IllegalStateException("Đầu sách đã ngừng lưu hành");
        }

        if (reservationRepository.existsByReaderIdAndBookIdAndStatusIn(reader.getId(), book.getId(), ACTIVE_STATUSES)) {
            throw new IllegalStateException("Bạn đã đặt trước đầu sách này rồi");
        }

        int nextPosition = reservationRepository.findMaxQueuePosition(book.getId(), ACTIVE_STATUSES) + 1;

        Reservation reservation = Reservation.builder()
                .book(book)
                .reader(reader)
                .queuePosition(nextPosition)
                .status(ReservationStatus.WAITING)
                .build();

        Reservation saved = reservationRepository.save(reservation);
        auditService.record(
                username,
                "RESERVE_BOOK",
                "RESERVATION",
                String.valueOf(saved.getId()),
                "Đặt trước sách #" + book.getId() + " (vị trí hàng đợi: " + nextPosition + ")"
        );
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> listMyReservations(String username) {
        Reader reader = readerRepository.findByUserUsername(username)
                .orElseThrow(() -> new IllegalStateException("Tài khoản chưa được liên kết với hồ sơ bạn đọc"));
        return reservationRepository.findByReaderId(reader.getId()).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<ReservationResponse> searchReservations(Long bookId, ReservationStatus status, Pageable pageable) {
        return reservationRepository.search(bookId, status, pageable).map(this::toResponse);
    }

    @Transactional
    public ReservationResponse cancelReservation(Long id, String username, boolean isStaff) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu đặt trước #" + id));

        if (!isStaff) {
            Reader reader = readerRepository.findByUserUsername(username)
                    .orElseThrow(() -> new IllegalStateException("Tài khoản chưa được liên kết với hồ sơ bạn đọc"));
            if (!reservation.getReader().getId().equals(reader.getId())) {
                throw new IllegalStateException("Bạn không có quyền hủy đặt trước của người khác");
            }
        }

        if (reservation.getStatus() == ReservationStatus.CANCELLED || reservation.getStatus() == ReservationStatus.FULFILLED) {
            return toResponse(reservation);
        }

        reservation.setStatus(ReservationStatus.CANCELLED);
        Reservation saved = reservationRepository.save(reservation);
        auditService.record(
                username,
                "CANCEL_RESERVATION",
                "RESERVATION",
                String.valueOf(saved.getId()),
                "Hủy yêu cầu đặt trước #" + saved.getId()
        );
        return toResponse(saved);
    }

    @Transactional
    public ReservationResponse markReady(Long id, String staffUsername) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu đặt trước #" + id));
        if (reservation.getStatus() != ReservationStatus.WAITING) {
            throw new IllegalStateException("Chỉ có thể chuyển sang SẴN SÀNG từ trạng thái ĐANG CHỜ");
        }
        reservation.setStatus(ReservationStatus.READY);
        reservation.setNotifiedAt(LocalDateTime.now());
        reservation.setExpiresAt(LocalDateTime.now().plusDays(3));
        Reservation saved = reservationRepository.save(reservation);
        auditService.record(staffUsername, "RESERVATION_READY", "RESERVATION", String.valueOf(saved.getId()), "Sách đặt trước đã sẵn sàng nhận");
        return toResponse(saved);
    }

    @Transactional
    public ReservationResponse markFulfilled(Long id, String staffUsername) {
        Reservation reservation = reservationRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu đặt trước #" + id));
        if (reservation.getStatus() != ReservationStatus.READY && reservation.getStatus() != ReservationStatus.WAITING) {
            throw new IllegalStateException("Trạng thái đặt trước không hợp lệ để hoàn tất");
        }
        reservation.setStatus(ReservationStatus.FULFILLED);
        Reservation saved = reservationRepository.save(reservation);
        auditService.record(staffUsername, "RESERVATION_FULFILLED", "RESERVATION", String.valueOf(saved.getId()), "Hoàn tất nhận sách đặt trước");
        return toResponse(saved);
    }

    private ReservationResponse toResponse(Reservation r) {
        return new ReservationResponse(
                r.getId(),
                r.getBook().getId(),
                r.getBook().getTitle(),
                r.getReader().getId(),
                r.getReader().getReaderCode(),
                r.getReader().getFullName(),
                r.getQueuePosition(),
                r.getStatus(),
                r.getCreatedAt(),
                r.getNotifiedAt(),
                r.getExpiresAt()
        );
    }
}
