package com.elibrary.config;

import com.elibrary.catalog.Category;
import com.elibrary.catalog.CategoryRepository;
import com.elibrary.model.AppUser;
import com.elibrary.model.Book;
import com.elibrary.model.Member;
import com.elibrary.model.Role;
import com.elibrary.repository.AppUserRepository;
import com.elibrary.repository.BookRepository;
import com.elibrary.repository.MemberRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.math.BigDecimal;
import java.util.List;

@Configuration
public class DataSeeder {

    private static final List<String> DEFAULT_CATEGORIES = List.of(
            "Văn học",
            "Khoa học & Công nghệ",
            "Kinh tế & Quản trị",
            "Tâm lý & Kỹ năng sống",
            "Lịch sử & Địa lý",
            "Giáo dục & Tham khảo",
            "Thiếu nhi",
            "Ngoại ngữ",
            "Nghệ thuật & Giải trí",
            "Triết học & Tôn giáo",
            "Khác"
    );

    @Bean
    CommandLineRunner seed(AppUserRepository users, BookRepository books, MemberRepository members,
            CategoryRepository categories, PasswordEncoder encoder) {
        return args -> {
            if (users.count() == 0)
                users.save(AppUser.builder().username("admin").password(encoder.encode("Clib@123")).role(Role.ADMIN)
                        .build());
            if (books.count() == 0) {
                books.save(Book.builder().title("Clean Code").author("Robert C. Martin").isbn("9780132350884")
                        .category("Programming")
                        .description("A handbook of practical habits for writing readable, maintainable software.")
                        .price(new BigDecimal("499.00")).rating(4.8).totalCopies(5).availableCopies(5).build());
                books.save(Book.builder().title("The Pragmatic Programmer").author("David Thomas").isbn("9780135957059")
                        .category("Programming")
                        .description(
                                "Timeless advice for developers who want to think clearly and build better systems.")
                        .price(new BigDecimal("599.00")).rating(4.7).totalCopies(3).availableCopies(3).build());
            }
            if (members.count() == 0)
                members.save(Member.builder().name("Demo Member").email("member@example.com").phone("9876543210")
                        .active(true).build());

            // Khởi tạo 11 thể loại sách chung nếu chưa có trong cơ sở dữ liệu
            for (String categoryName : DEFAULT_CATEGORIES) {
                if (categories.findByNameIgnoreCase(categoryName).isEmpty()) {
                    categories.save(Category.builder().name(categoryName).build());
                }
            }
        };
    }
}
