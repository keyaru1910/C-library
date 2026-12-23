package com.elibrary.readers;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SchoolClassRepository extends JpaRepository<SchoolClass, Long> {
    boolean existsByNameAndAcademicYear(String name, String academicYear);

    List<SchoolClass> findAllByOrderByAcademicYearDescNameAsc();
}
