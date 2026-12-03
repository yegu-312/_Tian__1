package com.example.fished.vision;

import java.util.List;

public record VisionStreamStatus(
        boolean running,
        String message,
        String image,
        int imageWidth,
        int imageHeight,
        List<DetectionBox> detections,
        int personCount,
        int staffCount,
        int intruderCount,
        boolean drowningRisk,
        boolean intrusionAlert,
        boolean drowningAlert,
        long updatedAt,
        String model,
        long elapsedMs
) {
    public static VisionStreamStatus idle() {
        return new VisionStreamStatus(false, "未启动视频流", null, 0, 0,
                List.of(), 0, 0, 0, false, false, false, 0, "YOLOv8n · COCO", 0);
    }
}
