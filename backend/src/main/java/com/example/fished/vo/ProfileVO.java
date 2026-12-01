package com.example.fished.vo;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * 个人信息面板：身份证与手机号脱敏后再返回，避免截图泄露。
 */
@Data
public class ProfileVO {

    private Long id;
    private String username;
    private String displayName;
    private String role;
    private String realName;
    /** 例：3601**********1234 */
    private String idCardMasked;
    /** 例：138****8888 */
    private String phoneMasked;
    private LocalDateTime verifiedAt;
    private boolean verified;
    private boolean demo;
}
