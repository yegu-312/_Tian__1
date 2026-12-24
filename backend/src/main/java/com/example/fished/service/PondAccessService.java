package com.example.fished.service;

import com.example.fished.common.BusinessException;
import com.example.fished.common.ResultCodeEnum;
import com.example.fished.common.UserContext;
import com.example.fished.entity.PondConfig;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.mapper.PondConfigMapper;

import java.util.List;
import org.springframework.stereotype.Service;

/**
 * 塘口访问控制。
 * 管理员可以访问全部塘口，其他用户只能访问 owner_id 是自己的塘口。
 */
@Service
public class PondAccessService {

    private final PondConfigMapper pondConfigMapper;

    public PondAccessService(PondConfigMapper pondConfigMapper) {
        this.pondConfigMapper = pondConfigMapper;
    }

    /** 当前用户可见的塘口 ID 列表：管理员是全部，养殖户只有自己的 */
    public List<Long> visiblePondIds() {
        LambdaQueryWrapper<PondConfig> wrapper = new LambdaQueryWrapper<PondConfig>()
                .select(PondConfig::getId);
        if (!UserContext.isAdmin()) {
            wrapper.eq(PondConfig::getOwnerId, UserContext.requireUserId())
                    .eq(PondConfig::getLifecycle, "active")
                    .ne(PondConfig::getStatus, "停养");
        }
        return pondConfigMapper.selectList(wrapper).stream().map(PondConfig::getId).toList();
    }

    /** 校验当前用户能看到这口塘，并返回配置 */
    public PondConfig requireVisible(Long pondId) {
        PondConfig config = pondId == null ? null : pondConfigMapper.selectById(pondId);
        if (config == null) {
            throw new BusinessException("鱼塘不存在：#" + pondId);
        }
        if (UserContext.isAdmin()) {
            return config;
        }
        Long userId = UserContext.requireUserId();
        if (config.getOwnerId() != null && config.getOwnerId().equals(userId)) {
            return config;
        }
        // 不暴露“这口塘存在但不属于你”，避免探测
        throw new BusinessException(ResultCodeEnum.FORBIDDEN.getCode(), "无权访问该鱼塘");
    }

    /** 写操作校验：管理员可以看别人的塘，但只有塘主能改 */
    public PondConfig requireOwner(Long pondId) {
        PondConfig config = requireVisible(pondId);
        Long userId = UserContext.userId();
        if (config.getOwnerId() != null && !config.getOwnerId().equals(userId)) {
            throw new BusinessException(ResultCodeEnum.FORBIDDEN.getCode(),
                    "只读模式：只能查看，不能修改他人塘口");
        }
        return config;
    }

    public void requireAdmin() {
        if (!UserContext.isAdmin()) {
            throw new BusinessException(ResultCodeEnum.FORBIDDEN.getCode(), "仅管理员可以操作");
        }
    }

    /** 当前用户能否看到这口塘（列表过滤用） */
    public boolean canSee(PondConfig config) {
        if (UserContext.isAdmin()) return true;
        Long userId = UserContext.userId();
        return config != null && userId != null && userId.equals(config.getOwnerId());
    }
}
