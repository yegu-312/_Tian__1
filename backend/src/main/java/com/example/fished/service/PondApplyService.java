package com.example.fished.service;

import com.example.fished.common.PageResult;
import com.example.fished.dto.PondApplyDTO;
import com.example.fished.vo.PondApplyVO;

import java.util.List;

/** 塘口审批：建塘申请、弃置申请、管理端审批 */
public interface PondApplyService {

    /** 养殖户提交建塘申请，返回新建的塘口 ID（此时为草稿，不跑采集） */
    Long applyCreate(PondApplyDTO dto, String operator);

    /** 养殖户提交弃置申请 */
    Long applyDispose(Long pondId, String reason, String operator);

    /** 提交删除申请（需管理员审批后真正删除） */
    Long applyDelete(Long pondId, String reason, String idCard, String operator);

    /** 某口塘最近一次申请，用于用户端显示驳回原因 */
    PondApplyVO latestOf(Long pondId);

    /** 指定申请人提交过的申请（管理端看用户详情用） */
    java.util.List<PondApplyVO> listByApplicant(String username);

    /** 我的申请列表 */
    List<PondApplyVO> myApplies();

    /** 管理端分页查询审批单，支持关键词 / 城市 / 县区筛选 */
    PageResult<PondApplyVO> pageQuery(String status, String applyType, String keyword,
                                      String city, String county, int page, int size);

    /** 待审数量（管理端角标） */
    long pendingCount();

    void approve(Long applyId, String operator);

    void reject(Long applyId, String note, String operator);
}
