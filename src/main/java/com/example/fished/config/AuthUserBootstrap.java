package com.example.fished.config;

import com.example.fished.common.PasswordHasher;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.SysUserMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * 用户表为空时创建默认管理员，账号密码可在 application.properties 中调整。
 * 只判断整张表是否为空，避免管理员改名后重启又被重新创建。
 */
@Component
@Slf4j
public class AuthUserBootstrap implements ApplicationRunner {

    private final SysUserMapper sysUserMapper;

    @Value("${app.auth.default-username:admin}")
    private String defaultUsername;

    @Value("${app.auth.default-password:123456}")
    private String defaultPassword;

    @Value("${app.auth.default-display-name:系统管理员}")
    private String defaultDisplayName;

    /** 启动时强制把管理员密码重置成这个值，留空则不动（运维兜底用） */
    @Value("${app.auth.force-admin-password:}")
    private String forceAdminPassword;

    public AuthUserBootstrap(SysUserMapper sysUserMapper) {
        this.sysUserMapper = sysUserMapper;
    }

    @Override
    public void run(ApplicationArguments args) {
        String username = StringUtils.hasText(defaultUsername) ? defaultUsername.trim() : "admin";
        resetAdminIfAsked();

        Long count = sysUserMapper.selectCount(null);
        if (count != null && count > 0) {
            // 已有用户：只补演示养殖户，不动管理员
            ensureDemoFarmer();
            return;
        }

        String salt = PasswordHasher.newSalt();
        SysUser user = new SysUser();
        user.setUsername(username);
        user.setSalt(salt);
        user.setPasswordHash(PasswordHasher.hash(
                StringUtils.hasText(defaultPassword) ? defaultPassword : "123456", salt));
        user.setDisplayName(StringUtils.hasText(defaultDisplayName) ? defaultDisplayName : "系统管理员");
        user.setRole("admin");
        user.setEnabled(1);
        sysUserMapper.insert(user);

        log.info("用户表为空，已创建默认登录账号：{}（初始密码见 app.auth.default-password）", username);

        ensureDemoFarmer();
    }

    /** 配了 app.auth.force-admin-password 就把管理员密码重置成它 */
    private void resetAdminIfAsked() {
        if (!StringUtils.hasText(forceAdminPassword)) {
            return;
        }
        SysUser admin = sysUserMapper.selectOne(
                new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<SysUser>()
                        .eq(SysUser::getUsername, defaultUsername));
        if (admin == null) {
            log.warn("想重置管理员密码，但账号 {} 不存在", defaultUsername);
            return;
        }
        String salt = PasswordHasher.newSalt();
        admin.setSalt(salt);
        admin.setPasswordHash(PasswordHasher.hash(forceAdminPassword, salt));
        admin.setEnabled(1);
        sysUserMapper.updateById(admin);
        log.warn("已按 app.auth.force-admin-password 重置管理员 {} 的密码，并确保账号启用", defaultUsername);
    }

    /**
     * 演示用养殖户账号：只在没有任何养殖户时创建一次，
     * 用于演示“用户端提交申请 → 管理端审批”的完整链路。
     */
    private void ensureDemoFarmer() {
        Long farmers = sysUserMapper.selectCount(
                new com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper<SysUser>()
                        .eq(SysUser::getRole, "farmer"));
        if (farmers != null && farmers > 0) {
            return;
        }
        String salt = PasswordHasher.newSalt();
        SysUser farmer = new SysUser();
        farmer.setUsername("farmer");
        farmer.setSalt(salt);
        farmer.setPasswordHash(PasswordHasher.hash("123456", salt));
        farmer.setDisplayName("养殖户·张建国");
        farmer.setRole("farmer");
        farmer.setEnabled(1);
        sysUserMapper.insert(farmer);
        log.info("已创建演示养殖户账号：farmer / 123456");
    }
}
