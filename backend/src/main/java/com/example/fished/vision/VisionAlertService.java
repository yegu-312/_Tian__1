package com.example.fished.vision;

import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.entity.Alert;
import com.example.fished.mapper.AlertMapper;
import com.example.fished.sim.PondManager;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** 视觉告警落库，同一口塘同一类型做 60 秒冷却，避免视频逐帧刷屏。 */
@Component
public class VisionAlertService {

    private static final long COOLDOWN_MILLIS = 60_000;

    private final AlertMapper alertMapper;
    private final PondManager pondManager;
    private final Map<String, Long> lastRaisedAt = new ConcurrentHashMap<>();
    private final Map<String, Integer> consecutiveCameraDetections = new ConcurrentHashMap<>();
    private final Map<Long, String> activeCameraSessions = new ConcurrentHashMap<>();

    public VisionAlertService(AlertMapper alertMapper, PondManager pondManager) {
        this.alertMapper = alertMapper;
        this.pondManager = pondManager;
    }

    public synchronized String startCameraSession(Long pondId) {
        String sessionId = UUID.randomUUID().toString();
        consecutiveCameraDetections.keySet().removeIf(key -> key.startsWith(pondId + ":"));
        activeCameraSessions.put(pondId, sessionId);
        return sessionId;
    }

    public String cameraPersonDetected(Long pondId, String sessionId, int personCount) {
        if (!isActiveSession(pondId, sessionId)) return "expired";
        String sessionKey = pondId + ":" + sessionId;
        synchronized (consecutiveCameraDetections) {
            if (personCount == 0) {
                consecutiveCameraDetections.remove(sessionKey);
                return "none";
            }
            consecutiveCameraDetections.merge(sessionKey, 1, (previous, next) -> 2);
            if (consecutiveCameraDetections.get(sessionKey) < 2) return "confirming";
            boolean raised = raise(pondId, AlertTypeEnum.CAMERA_PERSON_DETECTED, "warn",
                    pondManager.nameOf(pondId) + "摄像头检测到 " + personCount + " 名人员，请人工核实现场情况");
            if (raised) consecutiveCameraDetections.remove(sessionKey);
            return raised ? "raised" : "cooldown";
        }
    }

    public synchronized void resetCameraDetections(Long pondId, String sessionId) {
        if (!isActiveSession(pondId, sessionId)) return;
        synchronized (consecutiveCameraDetections) {
            consecutiveCameraDetections.remove(pondId + ":" + sessionId);
        }
        activeCameraSessions.remove(pondId, sessionId);
    }

    public boolean isActiveSession(Long pondId, String sessionId) {
        return sessionId != null && sessionId.equals(activeCameraSessions.get(pondId));
    }

    public boolean raise(Long pondId, AlertTypeEnum type, String level, String message) {
        String key = pondId + ":" + type.getCode();
        synchronized (lastRaisedAt) {
            long now = System.currentTimeMillis();
            Long last = lastRaisedAt.get(key);
            if (last != null && now - last < COOLDOWN_MILLIS) {
                return false;
            }

            Alert alert = new Alert();
            alert.setPondId(pondId);
            alert.setAlertType(type.getCode());
            alert.setLevel(level);
            alert.setStatus("pending");
            alert.setMessage(message);
            alert.setPondTime(LocalDateTime.now());
            alertMapper.insert(alert);
            lastRaisedAt.put(key, now);
            return true;
        }
    }
}
