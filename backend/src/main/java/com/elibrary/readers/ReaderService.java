package com.elibrary.readers;

import com.elibrary.circulation.CirculationLoanRepository;
import com.elibrary.circulation.FineRepository;
import com.elibrary.readers.ReaderDtos.*;
import com.elibrary.reservations.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Quản lý hồ sơ bạn đọc (học sinh, giáo viên, nhân viên).
 */
@Service
@RequiredArgsConstructor
public class ReaderService {

    private final ReaderRepository readerRepository;
    private final SchoolClassRepository classRepository;
    private final CirculationLoanRepository loanRepository;
    private final FineRepository fineRepository;
    private final ReservationRepository reservationRepository;

    @Transactional(readOnly = true)
    public List<SchoolClassResponse> listClasses() {
        return classRepository.findAllByOrderByAcademicYearDescNameAsc().stream()
                .map(this::toClassResponse)
                .toList();
    }

    @Transactional
    public SchoolClassResponse createClass(SchoolClassRequest request) {
        String name = request.name().trim();
        String year = request.academicYear().trim();
        if (classRepository.existsByNameAndAcademicYear(name, year)) {
            throw new IllegalArgumentException("Lớp " + name + " (" + year + ") đã tồn tại");
        }
        SchoolClass saved = classRepository.save(SchoolClass.builder()
                .name(name)
                .gradeLevel(request.gradeLevel())
                .academicYear(year)
                .active(request.active())
                .build());
        return toClassResponse(saved);
    }

    @Transactional(readOnly = true)
    public Page<ReaderResponse> searchReaders(
            String keyword,
            Long classId,
            ReaderType readerType,
            CardStatus cardStatus,
            Pageable pageable) {
        return readerRepository.search(keyword, classId, readerType, cardStatus, pageable)
                .map(this::toReaderResponse);
    }

    @Transactional(readOnly = true)
    public ReaderResponse getByCode(String readerCode) {
        Reader reader = readerRepository.findByReaderCode(readerCode.trim())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bạn đọc với mã: " + readerCode));
        return toReaderResponse(reader);
    }

    @Transactional
    public ReaderResponse createReader(ReaderRequest request) {
        String code = request.readerCode().trim();
        if (readerRepository.existsByReaderCode(code)) {
            throw new IllegalArgumentException("Mã bạn đọc đã tồn tại: " + code);
        }
        Reader reader = new Reader();
        applyReaderFields(reader, request, code);
        return toReaderResponse(readerRepository.save(reader));
    }

    @Transactional
    public ReaderResponse updateReader(Long id, ReaderRequest request) {
        Reader reader = readerRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bạn đọc #" + id));
        String code = request.readerCode().trim();
        if (!reader.getReaderCode().equals(code) && readerRepository.existsByReaderCode(code)) {
            throw new IllegalArgumentException("Mã bạn đọc đã tồn tại: " + code);
        }
        applyReaderFields(reader, request, code);
        return toReaderResponse(readerRepository.save(reader));
    }

    @Transactional
    public void deleteReader(Long id) {
        Reader reader = readerRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bạn đọc #" + id));
        if (loanRepository.existsByReaderId(id)) {
            throw new IllegalStateException("Bạn đọc đã có lịch sử mượn/trả, không thể xóa");
        }
        if (fineRepository.existsByReaderId(id)) {
            throw new IllegalStateException("Bạn đọc đang có dữ liệu khoản phạt, không thể xóa");
        }
        reservationRepository.deleteByReaderId(id);
        readerRepository.delete(reader);
    }

    private void applyReaderFields(Reader reader, ReaderRequest request, String code) {
        reader.setReaderCode(code);
        reader.setFullName(request.fullName().trim());
        reader.setReaderType(request.readerType());
        reader.setEmail(request.email());
        reader.setPhone(request.phone());
        reader.setCardStatus(request.cardStatus() == null ? CardStatus.ACTIVE : request.cardStatus());

        if (request.classId() != null) {
            SchoolClass schoolClass = classRepository.findById(request.classId())
                    .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lớp #" + request.classId()));
            reader.setSchoolClass(schoolClass);
        } else {
            reader.setSchoolClass(null);
        }
    }

    private SchoolClassResponse toClassResponse(SchoolClass sc) {
        return new SchoolClassResponse(
                sc.getId(),
                sc.getName(),
                sc.getGradeLevel(),
                sc.getAcademicYear(),
                sc.isActive(),
                sc.getCreatedAt());
    }

    private ReaderResponse toReaderResponse(Reader r) {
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
                r.getCreatedAt());
    }
}
