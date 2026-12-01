package com.example.fished.vo;

import com.example.fished.common.enums.ApplyStatusEnum;
import com.example.fished.common.enums.ApplyTypeEnum;
import com.example.fished.entity.PondApply;
import com.example.fished.entity.PondConfig;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** 审批单据视图：既给管理端待审列表，也给用户端看驳回原因 */
@Data
public class PondApplyVO {

    private Long id;
    private Long pondId;
    private String pondName;
    private String ownerName;

    private String applyType;
    private String applyTypeDesc;
    private String status;
    private String statusDesc;
    private String reason;

    private String applyBy;
    private LocalDateTime applyTime;
    private String reviewBy;
    private LocalDateTime reviewTime;
    private String reviewNote;

    /* 塘口档案摘要，管理端审批时不用再点进去 */
    private String addressRegion;
    private String addressCity;
    private String addressCounty;
    private BigDecimal areaMu;
    private String species;
    private String cultureMode;
    private String lifecycle;

    public static PondApplyVO from(PondApply apply, PondConfig pond, String ownerName) {
        PondApplyVO vo = new PondApplyVO();
        vo.setId(apply.getId());
        vo.setPondId(apply.getPondId());
        vo.setApplyType(apply.getApplyType());
        vo.setApplyTypeDesc(ApplyTypeEnum.getByCode(apply.getApplyType())
                .map(ApplyTypeEnum::getDesc).orElse(apply.getApplyType()));
        vo.setStatus(apply.getStatus());
        vo.setStatusDesc(ApplyStatusEnum.getByCode(apply.getStatus())
                .map(ApplyStatusEnum::getDesc).orElse(apply.getStatus()));
        vo.setReason(apply.getReason());
        vo.setApplyBy(apply.getApplyBy());
        vo.setApplyTime(apply.getApplyTime());
        vo.setReviewBy(apply.getReviewBy());
        vo.setReviewTime(apply.getReviewTime());
        vo.setReviewNote(apply.getReviewNote());

        if (pond != null) {
            vo.setPondName(pond.getPondName());
            vo.setAddressRegion(pond.getAddressRegion());
            vo.setAddressCity(pond.getAddressCity());
            vo.setAddressCounty(pond.getAddressCounty());
            vo.setAreaMu(pond.getAreaMu());
            vo.setSpecies(pond.getSpecies());
            vo.setCultureMode(pond.getCultureMode());
            vo.setLifecycle(pond.getLifecycle());
        }
        vo.setOwnerName(ownerName);
        return vo;
    }
}
