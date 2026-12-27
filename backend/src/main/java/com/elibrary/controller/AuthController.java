package com.elibrary.controller;

import com.elibrary.dto.*;
import com.elibrary.model.AppUser;
import com.elibrary.model.Role;
import com.elibrary.readers.CardStatus;
import com.elibrary.readers.Reader;
import com.elibrary.readers.ReaderRepository;
import com.elibrary.readers.ReaderType;
import com.elibrary.repository.AppUserRepository;
import com.elibrary.security.JwtService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.*;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/auth") @RequiredArgsConstructor
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final UserDetailsService userDetailsService;
    private final JwtService jwtService;
    private final AppUserRepository users;
    private final ReaderRepository readerRepository;
    private final PasswordEncoder passwordEncoder;
    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody AuthRequest request) {
        authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(request.username(), request.password()));
        var user = userDetailsService.loadUserByUsername(request.username());
        String role = user.getAuthorities().stream().findFirst().map(Object::toString).orElse("ROLE_LIBRARIAN").replace("ROLE_", "");
        return new AuthResponse(jwtService.generate(user), user.getUsername(), role);
    }

    @PostMapping("/register")
    @Transactional
    public AuthResponse register(@Valid @RequestBody RegistrationRequest request) {
        String username = request.username().trim();
        if (users.existsByUsernameIgnoreCase(username)) {
            throw new IllegalArgumentException("Username is already registered");
        }
        AppUser savedUser = users.save(AppUser.builder()
                .username(username)
                .password(passwordEncoder.encode(request.password()))
                .role(Role.MEMBER)
                .build());

        // Tự động tạo hồ sơ bạn đọc gắn với tài khoản mới để người dùng có thể tra cứu thẻ và mượn sách ngay
        String fullName = (request.fullName() != null && !request.fullName().isBlank())
                ? request.fullName().trim()
                : username;
        String readerCode = generateUniqueReaderCode(savedUser.getId());
        readerRepository.save(Reader.builder()
                .user(savedUser)
                .readerCode(readerCode)
                .fullName(fullName)
                .readerType(ReaderType.STUDENT)
                .cardStatus(CardStatus.ACTIVE)
                .build());

        var user = userDetailsService.loadUserByUsername(username);
        return new AuthResponse(jwtService.generate(user), username, Role.MEMBER.name());
    }

    private String generateUniqueReaderCode(Long userId) {
        String baseCode = String.format("BD-%05d", userId);
        if (!readerRepository.existsByReaderCode(baseCode)) {
            return baseCode;
        }
        int suffix = 1;
        while (readerRepository.existsByReaderCode(baseCode + "-" + suffix)) {
            suffix++;
        }
        return baseCode + "-" + suffix;
    }
}
