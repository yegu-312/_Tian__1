package com.example.fished.service;

import com.example.fished.dto.VerifyDTO;
import com.example.fished.vo.LoginVO;
import com.example.fished.vo.ProfileVO;

public interface AuthService {

    /**
     * 校验用户名和密码，成功返回脱敏后的用户信息。
     */
    LoginVO login(String username, String password, String portal);

    /**
     * 注册新账号。role 为空时按养殖户处理，支持 farmer / admin。
     */
    LoginVO register(String username, String displayName, String password, String confirmPassword, String role);

    /** 提交实名认证 */
    void verify(Long userId, VerifyDTO dto);

    /** 查看个人信息（身份证/手机脱敏） */
    ProfileVO profile(Long userId);

    /**
     * 修改当前登录用户的账号名和 / 或密码，成功返回更新后的用户信息。
     */
    LoginVO updateAccount(Long userId, String currentPassword, String newUsername, String newPassword);

    /**
     * 删除当前登录账号。必须验证当前密码，且系统至少保留一个可用账号。
     */
    void deleteAccount(Long userId, String currentPassword);
}
