package com.example.fished.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/**
 * 登录成功后的用户信息，同时存入 HttpSession。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class LoginVO implements Serializable {

    private static final long serialVersionUID = 1L;

    private Long id;
    private String username;
    private String displayName;
    private String role;

    /** 是否已完成实名认证（管理员恒为 true，不参与校验） */
    private boolean verified;

    /** 兼容原有 4 参构造（实名标记默认 false，由业务层补齐） */
    public LoginVO(Long id, String username, String displayName, String role) {
        this.id = id;
        this.username = username;
        this.displayName = displayName;
        this.role = role;
    }
}
