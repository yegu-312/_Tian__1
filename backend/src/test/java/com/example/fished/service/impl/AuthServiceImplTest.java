package com.example.fished.service.impl;

import com.example.fished.common.BusinessException;
import com.example.fished.common.PasswordHasher;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.SysUserMapper;
import com.example.fished.service.PlatformService;
import com.example.fished.vo.LoginVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class AuthServiceImplTest {

    private SysUserMapper sysUserMapper;
    private PlatformService platformService;
    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        sysUserMapper = mock(SysUserMapper.class);
        platformService = mock(PlatformService.class);
        when(platformService.getBool(eq("registration.enabled"), eq(true))).thenReturn(true);
        authService = new AuthServiceImpl(sysUserMapper, platformService);
        ReflectionTestUtils.setField(authService, "registrationEnabled", true);
    }

    @Test
    @DisplayName("注册成功：创建 farmer 账号并只保存密码散列")
    void registerCreatesOperatorAccount() {
        when(sysUserMapper.selectCount(any())).thenReturn(0L);
        when(sysUserMapper.insert(any(SysUser.class))).thenAnswer(invocation -> {
            SysUser user = invocation.getArgument(0);
            user.setId(9L);
            return 1;
        });

        LoginVO vo = authService.register("new_user", "  新用户  ", "secret1", "secret1", "farmer");

        assertEquals(9L, vo.getId());
        assertEquals("new_user", vo.getUsername());
        assertEquals("新用户", vo.getDisplayName());
        assertEquals("farmer", vo.getRole());

        ArgumentCaptor<SysUser> captor = ArgumentCaptor.forClass(SysUser.class);
        verify(sysUserMapper).insert(captor.capture());
        SysUser saved = captor.getValue();
        assertEquals("new_user", saved.getUsername());
        assertEquals("farmer", saved.getRole());
        assertEquals(Integer.valueOf(1), saved.getEnabled());
        assertNotEquals("secret1", saved.getPasswordHash());
        assertTrue(PasswordHasher.matches("secret1", saved.getSalt(), saved.getPasswordHash()));
    }

    @Test
    @DisplayName("注册管理账号：保存 admin 角色")
    void registerCreatesAdminAccount() {
        when(sysUserMapper.selectCount(any())).thenReturn(0L);
        when(sysUserMapper.insert(any(SysUser.class))).thenReturn(1);

        LoginVO vo = authService.register("new_admin", "", "secret1", "secret1", "admin");

        assertEquals("admin", vo.getRole());
        ArgumentCaptor<SysUser> captor = ArgumentCaptor.forClass(SysUser.class);
        verify(sysUserMapper).insert(captor.capture());
        assertEquals("admin", captor.getValue().getRole());
    }

    @Test
    @DisplayName("显示名称为空时使用用户名")
    void registerFallsBackToUsernameAsDisplayName() {
        when(sysUserMapper.selectCount(any())).thenReturn(0L);
        when(sysUserMapper.insert(any(SysUser.class))).thenReturn(1);

        LoginVO vo = authService.register("pond_keeper", "   ", "secret1", "secret1", "farmer");

        assertEquals("pond_keeper", vo.getDisplayName());
    }

    @Test
    @DisplayName("用户名格式不合法时拒绝注册")
    void registerRejectsInvalidUsername() {
        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.register("1", "", "secret1", "secret1", "farmer"));
        assertTrue(e.getMessage().contains("3-32"));
        verify(sysUserMapper, never()).insert(any(SysUser.class));
    }

    @Test
    @DisplayName("两次密码不一致时拒绝注册")
    void registerRejectsPasswordMismatch() {
        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.register("new_user", "", "secret1", "secret2", "farmer"));
        assertTrue(e.getMessage().contains("不一致"));
        verify(sysUserMapper, never()).insert(any(SysUser.class));
    }

    @Test
    @DisplayName("用户名已存在时拒绝注册")
    void registerRejectsDuplicateUsername() {
        when(sysUserMapper.selectCount(any())).thenReturn(1L);

        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.register("admin", "", "secret1", "secret1", "farmer"));
        assertTrue(e.getMessage().contains("已被注册"));
        verify(sysUserMapper, never()).insert(any(SysUser.class));
    }

    @Test
    @DisplayName("并发注册触发唯一索引时返回友好提示")
    void registerTranslatesDuplicateKeyException() {
        when(sysUserMapper.selectCount(any())).thenReturn(0L);
        when(sysUserMapper.insert(any(SysUser.class))).thenThrow(new DuplicateKeyException("duplicate"));

        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.register("new_user", "", "secret1", "secret1", "farmer"));
        assertTrue(e.getMessage().contains("已被注册"));
    }

    @Test
    @DisplayName("关闭注册开关后拒绝新账号")
    void registerRejectsWhenDisabled() {
        ReflectionTestUtils.setField(authService, "registrationEnabled", false);

        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.register("new_user", "", "secret1", "secret1", "farmer"));
        assertTrue(e.getMessage().contains("未开放注册"));
        verify(sysUserMapper, never()).insert(any(SysUser.class));
    }

    @Test
    @DisplayName("删除账号：验证密码后物理删除")
    void deleteAccountPhysicallyRemovesUser() {
        SysUser user = existingUser(9L, "operator_a", "secret1");
        when(sysUserMapper.selectById(9L)).thenReturn(user);
        when(sysUserMapper.selectCount(any())).thenReturn(2L);
        when(sysUserMapper.physicalDeleteById(9L)).thenReturn(1);

        authService.deleteAccount(9L, "secret1");

        verify(sysUserMapper).physicalDeleteById(9L);
    }

    @Test
    @DisplayName("删除账号：当前密码错误时拒绝")
    void deleteAccountRejectsWrongPassword() {
        SysUser user = existingUser(9L, "operator_a", "secret1");
        when(sysUserMapper.selectById(9L)).thenReturn(user);

        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.deleteAccount(9L, "wrong-password"));
        assertTrue(e.getMessage().contains("当前密码不正确"));
        verify(sysUserMapper, never()).physicalDeleteById(any());
    }

    @Test
    @DisplayName("删除账号：至少保留一个可用账号")
    void deleteAccountRejectsLastAccount() {
        SysUser user = existingUser(9L, "operator_a", "secret1");
        when(sysUserMapper.selectById(9L)).thenReturn(user);
        when(sysUserMapper.selectCount(any())).thenReturn(1L);

        BusinessException e = assertThrows(BusinessException.class,
                () -> authService.deleteAccount(9L, "secret1"));
        assertTrue(e.getMessage().contains("至少保留一个"));
        verify(sysUserMapper, never()).physicalDeleteById(any());
    }

    private static SysUser existingUser(Long id, String username, String password) {
        String salt = PasswordHasher.newSalt();
        SysUser user = new SysUser();
        user.setId(id);
        user.setUsername(username);
        user.setSalt(salt);
        user.setPasswordHash(PasswordHasher.hash(password, salt));
        user.setDisplayName(username);
        user.setRole("operator");
        user.setEnabled(1);
        return user;
    }
}
