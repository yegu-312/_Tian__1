package com.example.fished.config;

import com.example.fished.common.Result;
import com.example.fished.common.ResultCodeEnum;
import com.example.fished.common.UserContext;
import com.example.fished.vo.LoginVO;
import com.example.fished.controller.AuthController;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;

/**
 * 未登录时：
 * - /api/** 返回 HTTP 401 + JSON，前端统一跳转登录页；
 * - 首页请求直接重定向到 /login.html。
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    private final ObjectMapper objectMapper;

    public AuthInterceptor(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        HttpSession session = request.getSession(false);
        Object value = session == null ? null : session.getAttribute(AuthController.SESSION_USER);
        if (value instanceof LoginVO user) {
            UserContext.set(user);
            // 页面禁止缓存，退出后按浏览器“后退”不会又看到已登录的界面
            if (!path.startsWith("/api/")) {
                response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
                response.setHeader("Pragma", "no-cache");
            }
            return true;
        }

        if (path.startsWith("/api/")) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.setContentType("application/json;charset=UTF-8");
            objectMapper.writeValue(response.getWriter(),
                    Result.fail(ResultCodeEnum.UNAUTHORIZED.getCode(), "未登录或登录已过期，请重新登录"));
        } else {
            // 带上来路，登录后能回到原来要看的页面
            String target = path.startsWith("/") ? path.substring(1) : path;
            if (target.isEmpty() || "index.html".equals(target)) {
                response.sendRedirect(request.getContextPath() + "/login.html");
            } else {
                response.sendRedirect(request.getContextPath() + "/login.html?redirect="
                        + java.net.URLEncoder.encode(target, StandardCharsets.UTF_8));
            }
        }
        return false;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        // 线程复用，必须清理，避免下一个请求串到上一个用户
        UserContext.clear();
    }
}
