package com.example.fished.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AuthInterceptor authInterceptor;

    public WebConfig(AuthInterceptor authInterceptor) {
        this.authInterceptor = authInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor)
                // 所有页面都要登录：直接输 admin.html / screen.html 也会被挡回登录页
                .addPathPatterns("/", "/*.html", "/api/**")
                .excludePathPatterns(
                        "/login.html",
                        "/api/auth/login",
                        "/api/auth/register",
                        "/api/ping",
                        "/error");
    }
}
