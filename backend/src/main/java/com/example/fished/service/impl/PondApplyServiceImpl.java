package com.example.fished.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.example.fished.common.BusinessException;
import com.example.fished.common.PageResult;
import com.example.fished.common.RegionResolver;
import com.example.fished.common.ResultCodeEnum;
import com.example.fished.common.UserContext;
import com.example.fished.common.enums.ApplyStatusEnum;
import com.example.fished.common.enums.ApplyTypeEnum;
import com.example.fished.dto.PondApplyDTO;
import com.example.fished.entity.PondApply;
import com.example.fished.entity.PondConfig;
import com.example.fished.entity.SysUser;
import com.example.fished.mapper.PondApplyMapper;
import com.example.fished.mapper.PondConfigMapper;
import com.example.fished.mapper.SysUserMapper;
import com.example.fished.service.PondAccessService;
import com.example.fished.service.PondApplyService;
import com.example.fished.sim.PondManager;
import com.example.fished.vo.PondApplyVO;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 塘口审批实现：建塘进草稿，审批通过后才启动采集 */
@Slf4j
@Service
public class PondApplyServiceImpl implements PondApplyService {

    private final PondApplyMapper applyMapper;
    private final PondConfigMapper pondConfigMapper;
    private final SysUserMapper sysUserMapper;
    private final PondManager pondManager;
    private final PondAccessService accessService;

    public PondApplyServiceImpl(PondApplyMapper applyMapper,
                                PondConfigMapper pondConfigMapper,
                                SysUserMapper sysUserMapper,
                                PondManager pondManager,
                                PondAccessService accessService) {
        this.applyMapper = applyMapper;
        this.pondConfigMapper = pondConfigMapper;
        this.sysUserMapper = sysUserMapper;
        this.pondManager = pondManager;
        this.accessService = accessService;
    }

    @Override
    @Transactional
    public Long applyCreate(PondApplyDTO dto, String operator) {
        String name = dto.getPondName() == null ? "" : dto.getPondName().trim();
        if (name.isEmpty()) {
            throw new BusinessException("鱼塘名称不能为空");
        }
        if (!StringUtils.hasText(dto.getAddressRegion())) {
            throw new BusinessException("请选择完整的省、市、区县");
        }
        Long sameName = pondConfigMapper.selectCount(
                new LambdaQueryWrapper<PondConfig>().eq(PondConfig::getPondName, name));
        if (sameName != null && sameName > 0) {
            throw new BusinessException("鱼塘名称已存在：" + name);
        }

        PondConfig config = toEntity(dto);
        config.setPondName(name);
        config.setOwnerId(UserContext.requireUserId());
        PondConfig saved = pondManager.insertDraft(config);

        PondApply apply = newApply(saved.getId(), ApplyTypeEnum.CREATE, dto.getReason(), operator);
        applyMapper.insert(apply);

        log.info("建塘申请：塘口 #{}（{}），申请人 {}", saved.getId(), name, operator);
        return saved.getId();
    }

    @Override
    @Transactional
    public Long applyDispose(Long pondId, String reason, String operator) {
        if (reason == null || reason.trim().isEmpty()) {
            throw new BusinessException("请填写弃置原因");
        }
        PondConfig config = accessService.requireVisible(pondId);
        if (!"active".equals(config.getLifecycle())) {
            throw new BusinessException("只有正常在养的塘口才能申请弃置");
        }
        Long pending = applyMapper.selectCount(new LambdaQueryWrapper<PondApply>()
                .eq(PondApply::getPondId, pondId)
                .eq(PondApply::getStatus, ApplyStatusEnum.PENDING.getCode()));
        if (pending != null && pending > 0) {
            throw new BusinessException("该塘口已有待审核的申请，请等待处理");
        }

        pondManager.setLifecycle(pondId, "dispose_pending");
        PondApply apply = newApply(pondId, ApplyTypeEnum.DISPOSE, reason.trim(), operator);
        applyMapper.insert(apply);

        log.info("弃置申请：塘口 #{}，原因：{}，申请人 {}", pondId, reason.trim(), operator);
        return apply.getId();
    }

    @Override
    public Long applyDelete(Long pondId, String reason, String idCard, String operator) {
        if (reason == null || reason.trim().isEmpty()) {
            throw new BusinessException("请填写删除原因");
        }
        // 删除不可逆，先做一次身份核验：与账号实名信息比对
        verifyIdentity(idCard);
        PondConfig config = accessService.requireVisible(pondId);
        if (!"active".equals(config.getLifecycle())) {
            throw new BusinessException("只有正常在养的塘口才能申请删除");
        }
        Long pending = applyMapper.selectCount(new LambdaQueryWrapper<PondApply>()
                .eq(PondApply::getPondId, pondId)
                .eq(PondApply::getStatus, ApplyStatusEnum.PENDING.getCode()));
        if (pending != null && pending > 0) {
            throw new BusinessException("该塘口已有待审核的申请，请等待处理");
        }

        pondManager.setLifecycle(pondId, "dispose_pending");
        PondApply apply = newApply(pondId, ApplyTypeEnum.DELETE, reason.trim(), operator);
        applyMapper.insert(apply);

        log.info("删除申请：塘口 #{}，原因：{}，申请人 {}", pondId, reason.trim(), operator);
        return apply.getId();
    }

    @Override
    public PondApplyVO latestOf(Long pondId) {
        if (pondId == null) return null;
        PondApply apply = applyMapper.selectOne(new LambdaQueryWrapper<PondApply>()
                .eq(PondApply::getPondId, pondId)
                .orderByDesc(PondApply::getId)
                .last("LIMIT 1"));
        if (apply == null) return null;
        PondConfig pond = pondConfigMapper.selectById(pondId);
        return PondApplyVO.from(apply, pond, null);
    }

    @Override
    public List<PondApplyVO> listByApplicant(String username) {
        if (username == null || username.isBlank()) {
            return List.of();
        }
        return applyMapper.selectList(new LambdaQueryWrapper<PondApply>()
                        .eq(PondApply::getApplyBy, username)
                        .orderByDesc(PondApply::getId)
                        .last("LIMIT 20"))
                .stream()
                .map(a -> PondApplyVO.from(a, pondConfigMapper.selectById(a.getPondId()), username))
                .toList();
    }

    @Override
    public List<PondApplyVO> myApplies() {
        String me = UserContext.username();
        List<PondApply> list = applyMapper.selectList(new LambdaQueryWrapper<PondApply>()
                .eq(PondApply::getApplyBy, me)
                .orderByDesc(PondApply::getId)
                .last("LIMIT 50"));
        return list.stream()
                .map(a -> PondApplyVO.from(a, pondConfigMapper.selectById(a.getPondId()), null))
                .toList();
    }

    @Override
    public PageResult<PondApplyVO> pageQuery(String status, String applyType, String keyword,
                                             String city, String county, int page, int size) {
        accessService.requireAdmin();

        LambdaQueryWrapper<PondApply> wrapper = new LambdaQueryWrapper<PondApply>()
                .eq(StringUtils.hasText(status), PondApply::getStatus, status)
                .eq(StringUtils.hasText(applyType), PondApply::getApplyType, applyType);

        if (StringUtils.hasText(city) || StringUtils.hasText(county)) {
            List<Long> locationPondIds = pondIdsByLocation(city, county, null);
            if (locationPondIds.isEmpty()) {
                return new PageResult<>(0, 0, page, size, List.of());
            }
            wrapper.in(PondApply::getPondId, locationPondIds);
        }

        if (StringUtils.hasText(keyword)) {
            List<Long> keywordPondIds = pondIdsByLocation(null, null, keyword);
            wrapper.and(w -> {
                w.like(PondApply::getApplyBy, keyword)
                        .or()
                        .like(PondApply::getReason, keyword);
                if (!keywordPondIds.isEmpty()) {
                    w.or().in(PondApply::getPondId, keywordPondIds);
                }
            });
        }

        wrapper.orderByAsc(PondApply::getStatus).orderByDesc(PondApply::getId);
        Page<PondApply> p = applyMapper.selectPage(new Page<>(page, size), wrapper);

        Map<Long, PondConfig> ponds = new HashMap<>();
        Map<Long, String> owners = new HashMap<>();
        for (PondApply apply : p.getRecords()) {
            PondConfig pond = pondConfigMapper.selectById(apply.getPondId());
            if (pond != null) {
                ponds.put(pond.getId(), pond);
                if (pond.getOwnerId() != null && !owners.containsKey(pond.getOwnerId())) {
                    SysUser owner = sysUserMapper.selectById(pond.getOwnerId());
                    owners.put(pond.getOwnerId(), owner == null ? null : owner.getUsername());
                }
            }
        }
        List<PondApplyVO> vos = p.getRecords().stream()
                .map(a -> {
                    PondConfig pond = ponds.get(a.getPondId());
                    String ownerName = pond == null || pond.getOwnerId() == null ? null : owners.get(pond.getOwnerId());
                    return PondApplyVO.from(a, pond, ownerName);
                })
                .toList();
        return PageResult.of(p, vos);
    }

    private List<Long> pondIdsByLocation(String city, String county, String keyword) {
        LambdaQueryWrapper<PondConfig> wrapper = new LambdaQueryWrapper<PondConfig>()
                .select(PondConfig::getId)
                .eq(StringUtils.hasText(city), PondConfig::getAddressCity, city)
                .eq(StringUtils.hasText(county), PondConfig::getAddressCounty, county)
                .and(StringUtils.hasText(keyword), w -> w
                        .like(PondConfig::getPondName, keyword)
                        .or()
                        .like(PondConfig::getAddressRegion, keyword)
                        .or()
                        .like(PondConfig::getAddressDetail, keyword)
                        .or()
                        .like(PondConfig::getSpecies, keyword));
        return pondConfigMapper.selectList(wrapper).stream()
                .map(PondConfig::getId)
                .toList();
    }

    @Override
    public long pendingCount() {
        accessService.requireAdmin();
        Long count = applyMapper.selectCount(new LambdaQueryWrapper<PondApply>()
                .eq(PondApply::getStatus, ApplyStatusEnum.PENDING.getCode()));
        return count == null ? 0 : count;
    }

    @Override
    @Transactional
    public void approve(Long applyId, String operator) {
        accessService.requireAdmin();
        PondApply apply = requirePending(applyId);

        if (ApplyTypeEnum.CREATE.getCode().equals(apply.getApplyType())) {
            pondManager.activate(apply.getPondId());
        } else if (ApplyTypeEnum.DELETE.getCode().equals(apply.getApplyType())) {
            pondManager.deletePond(apply.getPondId());
        } else {
            pondManager.deactivate(apply.getPondId());
        }

        apply.setStatus(ApplyStatusEnum.APPROVED.getCode());
        apply.setReviewBy(operator);
        apply.setReviewTime(LocalDateTime.now());
        applyMapper.updateById(apply);
        log.info("审批通过 #{}（{}）", applyId, apply.getApplyType());
    }

    @Override
    @Transactional
    public void reject(Long applyId, String note, String operator) {
        accessService.requireAdmin();
        if (note == null || note.trim().isEmpty()) {
            throw new BusinessException("驳回时请填写意见");
        }
        PondApply apply = requirePending(applyId);

        if (ApplyTypeEnum.CREATE.getCode().equals(apply.getApplyType())) {
            pondManager.setLifecycle(apply.getPondId(), "rejected");
        } else {
            // 弃置、删除被驳回都恢复在养
            pondManager.setLifecycle(apply.getPondId(), "active");
        }

        apply.setStatus(ApplyStatusEnum.REJECTED.getCode());
        apply.setReviewBy(operator);
        apply.setReviewTime(LocalDateTime.now());
        apply.setReviewNote(note.trim());
        applyMapper.updateById(apply);
        log.info("审批驳回 #{}（{}）：{}", applyId, apply.getApplyType(), note.trim());
    }

    private PondApply requirePending(Long applyId) {
        PondApply apply = applyId == null ? null : applyMapper.selectById(applyId);
        if (apply == null) {
            throw new BusinessException("审批单不存在：" + applyId);
        }
        if (!ApplyStatusEnum.PENDING.getCode().equals(apply.getStatus())) {
            throw new BusinessException("该申请已处理过，无需重复操作");
        }
        return apply;
    }

    /**
     * 身份核验：删除申请前必须确认是本人操作。
     * 支持完整 18 位身份证号，或后 6 位（便于输入），与 sys_user 里实名信息比对。
     */
    private void verifyIdentity(String idCard) {
        if (idCard == null || idCard.trim().isEmpty()) {
            throw new BusinessException("请输入身份证号进行身份核验");
        }
        SysUser user = sysUserMapper.selectOne(new LambdaQueryWrapper<SysUser>()
                .eq(SysUser::getUsername, UserContext.username())
                .last("limit 1"));
        if (user == null) {
            throw new BusinessException("账号状态异常，请重新登录");
        }
        String stored = user.getIdCard();
        if (stored == null || stored.trim().isEmpty()) {
            throw new BusinessException("账号未完成实名认证，无法申请删除");
        }
        String input = idCard.trim().toUpperCase();
        String target = stored.trim().toUpperCase();
        boolean matched = input.equals(target)
                || (input.length() == 6 && target.endsWith(input));
        if (!matched) {
            throw new BusinessException("身份信息不匹配，请填写与实名认证一致的身份证号");
        }
    }

    private PondApply newApply(Long pondId, ApplyTypeEnum type, String reason, String operator) {
        PondApply apply = new PondApply();
        apply.setPondId(pondId);
        apply.setApplyType(type.getCode());
        apply.setStatus(ApplyStatusEnum.PENDING.getCode());
        apply.setReason(reason);
        apply.setApplyBy(operator);
        apply.setApplyTime(LocalDateTime.now());
        return apply;
    }

    /** DTO -> 实体，字段与水体参数页保持一致 */
    private PondConfig toEntity(PondApplyDTO dto) {
        PondConfig config = new PondConfig();
        config.setTemperatureMode(dto.getTemperatureMode());
        config.setBaseTemperature(dto.getBaseTemperature());
        config.setDailyAmplitude(dto.getDailyAmplitude());
        config.setDoMin(dto.getDoMin());
        config.setDoMax(dto.getDoMax());
        config.setProduceCoefficient(dto.getProduceCoefficient());
        config.setConsumeCoefficient(dto.getConsumeCoefficient());
        config.setAeratorRate(dto.getAeratorRate());
        config.setAeratorPowerKw(dto.getAeratorPowerKw());

        config.setAddressRegion(dto.getAddressRegion());
        config.setAddressCity(RegionResolver.resolveCity(dto.getAddressCity(), dto.getAddressRegion()));
        config.setAddressCounty(RegionResolver.resolveCounty(dto.getAddressCounty(), dto.getAddressRegion()));
        config.setAddressDetail(dto.getAddressDetail());
        config.setAreaMu(dto.getAreaMu());
        config.setAvgDepth(dto.getAvgDepth());
        config.setCultureMode(dto.getCultureMode());
        config.setWaterSource(dto.getWaterSource());
        config.setManager(dto.getManager());
        config.setSpecies(dto.getSpecies());
        config.setFrySource(dto.getFrySource());
        config.setFryCount(dto.getFryCount());
        config.setStockingDate(dto.getStockingDate());
        return config;
    }
}
