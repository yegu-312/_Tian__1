package com.example.fished.config;

import com.example.fished.common.PasswordHasher;
import com.example.fished.entity.PondConfig;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.PondConfigMapper;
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
    private final PondConfigMapper pondConfigMapper;

    @Value("${app.auth.default-username:admin}")
    private String defaultUsername;

    @Value("${app.auth.default-password:123456}")
    private String defaultPassword;

    @Value("${app.auth.default-display-name:系统管理员}")
    private String defaultDisplayName;

    /** 启动时强制把管理员密码重置成这个值，留空则不动（运维兜底用） */
    @Value("${app.auth.force-admin-password:}")
    private String forceAdminPassword;

    public AuthUserBootstrap(SysUserMapper sysUserMapper, PondConfigMapper pondConfigMapper) {
        this.sysUserMapper = sysUserMapper;
        this.pondConfigMapper = pondConfigMapper;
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
     *
     * <p>新环境首次启动必须让这个账号“开箱可用”：</p>
     * <ul>
     *   <li>预置实名信息：否则实名门槛会把所有接口拦成 403，界面一片空白；</li>
     *   <li>把无主的默认塘口归到它名下：否则登录后看不到任何塘口。</li>
     * </ul>
     * 两种情况都只在“首次创建”时处理，不会动已有环境的数据。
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
        // 演示账号预置实名，避免新环境登录后处处 403「请先完成实名认证」
        farmer.setRealName("张建国");
        farmer.setIdCard("360121199001010001");
        farmer.setPhone("13900000001");
        farmer.setVerifiedAt(java.time.LocalDateTime.now());
        farmer.setIsDemo(0);
        sysUserMapper.insert(farmer);
        log.info("已创建演示养殖户账号：farmer / 123456（已预置实名）");

        claimOrphanPonds(farmer.getId());
    }

    /** 把 owner_id 为空的塘口（启动时自动建的“一号塘”等）归给演示账号，让新环境开箱即有数据 */
    private void claimOrphanPonds(Long farmerId) {
        if (farmerId == null) {
            return;
        }
        int claimed = pondConfigMapper.update(null,
                new com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper<PondConfig>()
                        .isNull(PondConfig::getOwnerId)
                        .set(PondConfig::getOwnerId, farmerId)
                        .set(PondConfig::getUpdateTime, java.time.LocalDateTime.now()));
        if (claimed > 0) {
            log.info("已把 {} 个无主塘口归到演示养殖户 farmer 名下", claimed);
        }
    }
}
