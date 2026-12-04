package com.example.fished.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.common.BusinessException;
import com.example.fished.common.PasswordHasher;
import com.example.fished.common.ResultCodeEnum;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.SysUserMapper;
import com.example.fished.service.AuthService;
import com.example.fished.dto.VerifyDTO;
import com.example.fished.vo.LoginVO;
import com.example.fished.vo.ProfileVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.regex.Pattern;

@Service
@Slf4j
public class AuthServiceImpl implements AuthService {

    private static final Pattern USERNAME_PATTERN =
            Pattern.compile("^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$");
    private static final int PASSWORD_MIN = 6;
    private static final int PASSWORD_MAX = 64;

    private final SysUserMapper sysUserMapper;
    private final com.example.fished.service.PlatformService platformService;

    @Value("${app.auth.registration-enabled:true}")
    private boolean registrationEnabled;

    public AuthServiceImpl(SysUserMapper sysUserMapper,
                           com.example.fished.service.PlatformService platformService) {
        this.platformService = platformService;
        this.sysUserMapper = sysUserMapper;
    }

    /** 去掉首尾空白，包括全角空格与不换行空格 */
    private static String cleanInput(String raw) {
        String value = raw.replace("\u3000", " ").replace("\u00A0", " ");
        return value.strip();
    }

    @Override
    public LoginVO login(String username, String password, String portal) {
        // 中文输入法容易带出全角空格(U+3000)和不换行空格(U+00A0)，trim() 去不掉，
        // 会让"看起来没问题的账号"查不到人，这里统一清掉
        String name = username == null ? "" : cleanInput(username);
        if (!StringUtils.hasText(name) || password == null) {
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "用户名或密码错误");
        }

        SysUser user = sysUserMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, name)
                .eq(SysUser::getEnabled, 1));

        // 不区分“用户不存在”和“密码错误”，避免账号枚举
        if (user == null || !PasswordHasher.matches(password, user.getSalt(), user.getPasswordHash())) {
            log.warn("登录失败：用户名或密码错误（username={}）", name);
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "用户名或密码错误");
        }

        // 登录入口与账号角色必须匹配：管理员不能从用户端进，养殖户也不能从管理端进
        if ("admin".equalsIgnoreCase(portal) && !"admin".equalsIgnoreCase(user.getRole())) {
            log.warn("登录被拒：{} 不是管理员，却从管理端登录", user.getUsername());
            throw new BusinessException(ResultCodeEnum.FORBIDDEN.getCode(), "该账号是养殖户，请从「养殖端」登录");
        }
        if ("user".equalsIgnoreCase(portal) && "admin".equalsIgnoreCase(user.getRole())) {
            log.warn("登录被拒：{} 是管理员，却从用户端登录", user.getUsername());
            throw new BusinessException(ResultCodeEnum.FORBIDDEN.getCode(), "管理员账号请从「管理端」登录");
        }

        log.info("用户登录成功：{}（{}）", user.getUsername(), user.getRole());
        return toLoginVO(user);
    }

    @Override
    public void verify(Long userId, VerifyDTO dto) {
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        // 出生日期段必须是合法日期，挡住随手乱敲的数字
        String birth = dto.getIdCard().substring(6, 14);
        try {
            java.time.LocalDate.parse(birth, java.time.format.DateTimeFormatter.BASIC_ISO_DATE);
        } catch (java.time.format.DateTimeParseException e) {
            throw new BusinessException("身份证号中的出生日期不合法");
        }

        user.setRealName(dto.getRealName().trim());
        user.setIdCard(dto.getIdCard().toUpperCase());
        user.setPhone(dto.getPhone());
        user.setVerifiedAt(java.time.LocalDateTime.now());
        sysUserMapper.updateById(user);
    }

    @Override
    public ProfileVO profile(Long userId) {
        SysUser user = sysUserMapper.selectById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        ProfileVO vo = new ProfileVO();
        vo.setId(user.getId());
        vo.setUsername(user.getUsername());
        vo.setDisplayName(user.getDisplayName());
        vo.setRole(user.getRole());
        vo.setRealName(user.getRealName());
        vo.setIdCardMasked(mask(user.getIdCard(), 4, 4));
        vo.setPhoneMasked(mask(user.getPhone(), 3, 4));
        vo.setVerifiedAt(user.getVerifiedAt());
        vo.setVerified("admin".equalsIgnoreCase(user.getRole()) || user.getVerifiedAt() != null);
        vo.setDemo(user.getIsDemo() != null && user.getIsDemo() == 1);
        return vo;
    }

    /** 保留前 head 位与后 tail 位，中间以 * 填充 */
    private String mask(String raw, int head, int tail) {
        if (raw == null || raw.length() <= head + tail) {
            return raw;
        }
        return raw.substring(0, head) + "*".repeat(raw.length() - head - tail)
                + raw.substring(raw.length() - tail);
    }

    /** 统一转换：附带是否已实名（管理员不参与实名校验，恒为 true） */
    private LoginVO toLoginVO(SysUser user) {
        LoginVO vo = new LoginVO(user.getId(), user.getUsername(), user.getDisplayName(), user.getRole());
        vo.setVerified("admin".equalsIgnoreCase(user.getRole()) || user.getVerifiedAt() != null);
        return vo;
    }

    @Override
    public LoginVO register(String username, String displayName, String password,
                            String confirmPassword, String role) {
        // 以管理端「系统设置」里的开关为准，配置项作为兜底
        if (!registrationEnabled || !platformService.getBool("registration.enabled", true)) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "当前未开放注册，请联系管理员");
        }

        String name = username == null ? "" : username.trim();
        if (!USERNAME_PATTERN.matcher(name).matches()) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(),
                    "用户名需为 3-32 位，以字母或数字开头，可包含字母、数字、下划线、点或中划线");
        }
        if (password == null || password.length() < PASSWORD_MIN || password.length() > PASSWORD_MAX) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "密码长度需为 6-64 位");
        }
        if (!password.equals(confirmPassword)) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "两次输入的密码不一致");
        }

        Long exists = sysUserMapper.selectCount(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, name));
        if (exists != null && exists > 0) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "该用户名已被注册");
        }

        String display = displayName == null ? "" : displayName.trim();
        if (display.length() > 32) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "显示名称最多 32 个字符");
        }
        if (!StringUtils.hasText(display)) {
            display = name;
        }

        String accountRole = StringUtils.hasText(role) ? role.trim().toLowerCase() : "farmer";
        if (!"farmer".equals(accountRole) && !"admin".equals(accountRole)) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "账号角色不合法");
        }

        String salt = PasswordHasher.newSalt();
        SysUser user = new SysUser();
        user.setUsername(name);
        user.setSalt(salt);
        user.setPasswordHash(PasswordHasher.hash(password, salt));
        user.setDisplayName(display);
        user.setRole(accountRole);
        user.setEnabled(1);

        try {
            sysUserMapper.insert(user);
        } catch (DuplicateKeyException e) {
            // 并发注册时数据库唯一索引兜底
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "该用户名已被注册");
        }

        log.info("新用户注册成功：id={}，username={}", user.getId(), user.getUsername());
        return toLoginVO(user);
    }

    @Override
    public LoginVO updateAccount(Long userId, String currentPassword, String newUsername, String newPassword) {
        SysUser user = userId == null ? null : sysUserMapper.selectById(userId);
        if (user == null || !Integer.valueOf(1).equals(user.getEnabled())) {
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "登录状态已失效，请重新登录");
        }
        if (!PasswordHasher.matches(currentPassword, user.getSalt(), user.getPasswordHash())) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "当前密码不正确");
        }

        String name = newUsername == null ? "" : newUsername.trim();
        boolean usernameChanged = StringUtils.hasText(name) && !name.equals(user.getUsername());
        boolean passwordChanged = StringUtils.hasText(newPassword);

        if (!usernameChanged && !passwordChanged) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "账号名和新密码至少修改一项");
        }

        if (usernameChanged) {
            if (!USERNAME_PATTERN.matcher(name).matches()) {
                throw new BusinessException(ResultCodeEnum.FAIL.getCode(),
                        "账号名需为 3-32 位，以字母或数字开头，可包含字母、数字、下划线、点或中划线");
            }
            Long exists = sysUserMapper.selectCount(new LambdaQueryWrapper<SysUser>()
                    .eq(SysUser::getUsername, name)
                    .ne(SysUser::getId, user.getId()));
            if (exists != null && exists > 0) {
                throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "该账号名已被使用");
            }
            user.setUsername(name);
        }

        if (passwordChanged) {
            if (newPassword.length() < PASSWORD_MIN || newPassword.length() > PASSWORD_MAX) {
                throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "新密码长度需为 6-64 位");
            }
            if (PasswordHasher.matches(newPassword, user.getSalt(), user.getPasswordHash())) {
                throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "新密码不能与当前密码相同");
            }
            String salt = PasswordHasher.newSalt();
            user.setSalt(salt);
            user.setPasswordHash(PasswordHasher.hash(newPassword, salt));
        }

        sysUserMapper.updateById(user);
        log.info("账号信息已更新：id={}，用户名={}，修改用户名={}，修改密码={}",
                user.getId(), user.getUsername(), usernameChanged, passwordChanged);

        return toLoginVO(user);
    }

    @Override
    public void deleteAccount(Long userId, String currentPassword) {
        SysUser user = userId == null ? null : sysUserMapper.selectById(userId);
        if (user == null || !Integer.valueOf(1).equals(user.getEnabled())) {
            throw new BusinessException(ResultCodeEnum.UNAUTHORIZED.getCode(), "登录状态已失效，请重新登录");
        }
        if (!PasswordHasher.matches(currentPassword, user.getSalt(), user.getPasswordHash())) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "当前密码不正确");
        }
        Long enabledCount = sysUserMapper.selectCount(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getEnabled, 1));
        if (enabledCount == null || enabledCount <= 1) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(),
                    "系统至少保留一个可用账号，无法删除当前账号");
        }

        int removed = sysUserMapper.physicalDeleteById(userId);
        if (removed == 0) {
            throw new BusinessException(ResultCodeEnum.FAIL.getCode(), "账号删除失败，请稍后重试");
        }
        log.info("账号已删除：id={}，username={}", user.getId(), user.getUsername());
    }
}
