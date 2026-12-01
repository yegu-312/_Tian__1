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
 * 未登录时对 /api/** 统一返回 HTTP 401 + JSON，前端拦截器据此清会话并跳登录页。
 * 页面请求不再经过这里（见 WebConfig），单页应用的壳是公开静态资源。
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
        HttpSession session = request.getSession(false);
        Object value = session == null ? null : session.getAttribute(AuthController.SESSION_USER);
        if (value instanceof LoginVO user) {
            UserContext.set(user);
            // 接口结果不允许缓存，退出后按浏览器“后退”不会看到上一个账号的数据
            response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
            response.setHeader("Pragma", "no-cache");

            // 实名门槛：未认证只能访问认证与档案相关接口
            if (!user.isVerified() && !isVerifyPath(request.getRequestURI())) {
                response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.setContentType("application/json;charset=UTF-8");
                objectMapper.writeValue(response.getWriter(),
                        Result.fail(ResultCodeEnum.FORBIDDEN.getCode(), "请先完成实名认证"));
                return false;
            }
            return true;
        }

        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json;charset=UTF-8");
        objectMapper.writeValue(response.getWriter(),
                Result.fail(ResultCodeEnum.UNAUTHORIZED.getCode(), "未登录或登录已过期，请重新登录"));
        return false;
    }

    /** 未认证时仍然放行的接口：认证、档案、退出、会话信息 */
    private boolean isVerifyPath(String uri) {
        return uri.startsWith("/api/auth/");
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        // 线程复用，必须清理，避免下一个请求串到上一个用户
        UserContext.clear();
    }
}
