package com.example.fished.vision;

import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.entity.Alert;
import com.example.fished.mapper.AlertMapper;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** 视觉告警落库，同一口塘同一类型做 60 秒冷却，避免视频逐帧刷屏。 */
@Component
public class VisionAlertService {

    private static final long COOLDOWN_MILLIS = 60_000;

    private final AlertMapper alertMapper;
    private final Map<String, Long> lastRaisedAt = new ConcurrentHashMap<>();

    public VisionAlertService(AlertMapper alertMapper) {
        this.alertMapper = alertMapper;
    }

    public boolean raise(Long pondId, AlertTypeEnum type, String level, String message) {
        String key = pondId + ":" + type.getCode();
        long now = System.currentTimeMillis();
        Long last = lastRaisedAt.get(key);
        if (last != null && now - last < COOLDOWN_MILLIS) {
            return false;
        }
        lastRaisedAt.put(key, now);

        Alert alert = new Alert();
        alert.setPondId(pondId);
        alert.setAlertType(type.getCode());
        alert.setLevel(level);
        alert.setStatus("pending");
        alert.setMessage(message);
        alert.setPondTime(LocalDateTime.now());
        alertMapper.insert(alert);
        return true;
    }
}
