package com.example.fished.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.fished.common.BusinessException;
import com.example.fished.entity.SysConfig;
import com.example.fished.entity.SysNotice;
import com.example.fished.mapper.SysConfigMapper;
import com.example.fished.mapper.SysNoticeMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

/** 平台级配置与公告 */
@Service
public class PlatformService {

    private final SysConfigMapper configMapper;
    private final SysNoticeMapper noticeMapper;

    public PlatformService(SysConfigMapper configMapper, SysNoticeMapper noticeMapper) {
        this.configMapper = configMapper;
        this.noticeMapper = noticeMapper;
    }

    public String getConfig(String key, String fallback) {
        SysConfig config = configMapper.selectOne(
                new LambdaQueryWrapper<SysConfig>().eq(SysConfig::getConfigKey, key));
        if (config == null || config.getConfigValue() == null || config.getConfigValue().isBlank()) {
            return fallback;
        }
        return config.getConfigValue();
    }

    public boolean getBool(String key, boolean fallback) {
        return Boolean.parseBoolean(getConfig(key, String.valueOf(fallback)));
    }

    public void setConfig(String key, String value) {
        SysConfig config = configMapper.selectOne(
                new LambdaQueryWrapper<SysConfig>().eq(SysConfig::getConfigKey, key));
        if (config == null) {
            config = new SysConfig();
            config.setConfigKey(key);
            config.setConfigValue(value);
            configMapper.insert(config);
            return;
        }
        config.setConfigValue(value);
        configMapper.updateById(config);
    }

    public List<SysNotice> listNotices(boolean onlyPublished) {
        return noticeMapper.selectList(new LambdaQueryWrapper<SysNotice>()
                .eq(onlyPublished, SysNotice::getPublished, 1)
                .orderByDesc(SysNotice::getPublishTime)
                .orderByDesc(SysNotice::getId)
                .last(onlyPublished ? "LIMIT 3" : "LIMIT 50"));
    }

    public SysNotice publish(String title, String content, String level, String operator) {
        if (title == null || title.trim().isEmpty()) {
            throw new BusinessException("公告标题不能为空");
        }
        SysNotice notice = new SysNotice();
        notice.setTitle(title.trim());
        notice.setContent(content == null ? "" : content.trim());
        notice.setLevel("warn".equalsIgnoreCase(level) ? "warn" : "info");
        notice.setPublished(1);
        notice.setPublishBy(operator);
        notice.setPublishTime(LocalDateTime.now());
        noticeMapper.insert(notice);
        return notice;
    }

    public void toggleNotice(Long id) {
        SysNotice notice = id == null ? null : noticeMapper.selectById(id);
        if (notice == null) {
            throw new BusinessException("公告不存在：" + id);
        }
        notice.setPublished(notice.getPublished() != null && notice.getPublished() == 1 ? 0 : 1);
        noticeMapper.updateById(notice);
    }

    public SysNotice updateNotice(Long id, String title, String content, String level) {
        if (title == null || title.trim().isEmpty()) {
            throw new BusinessException("公告标题不能为空");
        }
        SysNotice notice = id == null ? null : noticeMapper.selectById(id);
        if (notice == null) {
            throw new BusinessException("公告不存在：" + id);
        }
        notice.setTitle(title.trim());
        notice.setContent(content == null ? "" : content.trim());
        notice.setLevel("warn".equalsIgnoreCase(level) ? "warn" : "info");
        noticeMapper.updateById(notice);
        return notice;
    }

    public void deleteNotice(Long id) {
        SysNotice notice = id == null ? null : noticeMapper.selectById(id);
        if (notice == null) {
            throw new BusinessException("公告不存在：" + id);
        }
        noticeMapper.deleteById(id);
    }
}
