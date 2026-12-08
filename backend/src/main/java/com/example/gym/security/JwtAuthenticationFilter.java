package com.example.gym.security;

import java.io.IOException;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    /** Request attribute set when the token comes from "Entrar como" (a sudo acting as someone else). */
    public static final String IMPERSONATED_ATTRIBUTE = "gym.impersonated";
    /** Id (Long) of the sudo behind an "Entrar como" token. */
    public static final String IMPERSONATOR_ID_ATTRIBUTE = "gym.impersonator-id";

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;

    public JwtAuthenticationFilter(JwtService jwtService, CustomUserDetailsService userDetailsService) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7);

        if (!jwtService.isTokenValid(token)) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Sesión expirada");
            return;
        }

        Long impersonatorId = jwtService.impersonatorId(token);
        if (impersonatorId != null) {
            request.setAttribute(IMPERSONATED_ATTRIBUTE, Boolean.TRUE);
            request.setAttribute(IMPERSONATOR_ID_ATTRIBUTE, impersonatorId);
        }

        if (SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                String subject = jwtService.extractUsername(token);
                UserDetails userDetails = loadUserDetails(subject);
                if (!userDetails.isEnabled()) {
                    SecurityContextHolder.clearContext();
                    response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Usuario desactivado");
                    return;
                }

                UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        userDetails,
                        null,
                        userDetails.getAuthorities());
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            } catch (UsernameNotFoundException ex) {
                SecurityContextHolder.clearContext();
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED, "Sesión expirada");
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private UserDetails loadUserDetails(String subject) {
        try {
            return userDetailsService.loadUserById(Long.parseLong(subject));
        } catch (NumberFormatException ex) {
            return userDetailsService.loadUserByUsername(subject);
        }
    }
}
