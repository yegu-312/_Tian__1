package com.example.fished.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.example.fished.common.BaseEntity;
import lombok.Data;
import lombok.EqualsAndHashCode;

import java.time.LocalDateTime;

/** 平台公告，对应表 sys_notice */
@Data
@EqualsAndHashCode(callSuper = true)
@TableName("sys_notice")
public class SysNotice extends BaseEntity {

    private String title;

    private String content;

    /** info / warn */
    private String level;

    /** 1 发布，0 下架 */
    private Integer published;

    private String publishBy;

    private LocalDateTime publishTime;
}
