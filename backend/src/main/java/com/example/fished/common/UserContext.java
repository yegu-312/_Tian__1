package com.example.fished.common;

import com.example.fished.vo.LoginVO;

/**
 * 当前请求的登录用户。
 * 由 AuthInterceptor 在请求开始时写入、结束时清理，避免在方法签名里层层传用户。
 */
public final class UserContext {

    private static final ThreadLocal<LoginVO> HOLDER = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(LoginVO user) {
        HOLDER.set(user);
    }

    public static LoginVO get() {
        return HOLDER.get();
    }

    public static void clear() {
        HOLDER.remove();
    }

    /** 管理员可以看全部塘口，其他人只能看自己的 */
    public static boolean isAdmin() {
        LoginVO user = HOLDER.get();
        return user != null && "admin".equalsIgnoreCase(user.getRole());
    }

    public static Long userId() {
        LoginVO user = HOLDER.get();
        return user == null ? null : user.getId();
    }

    public static String username() {
        LoginVO user = HOLDER.get();
        return user == null ? null : user.getUsername();
    }

    public static String requireUsername() {
        String username = username();
        if (username == null || username.isBlank()) {
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "未登录或登录已过期");
        }
        return username;
    }

    public static Long requireUserId() {
        Long id = userId();
        if (id == null) {
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "未登录或登录已过期");
        }
        return id;
    }
}
