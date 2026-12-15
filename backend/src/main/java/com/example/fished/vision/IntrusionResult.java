package com.example.fished.vision;

import java.util.List;

public record IntrusionResult(
        boolean intrusion,
        int personCount,
        List<DetectionBox> detections,
        int imageWidth,
        int imageHeight,
        long elapsedMs,
        String model,
        String alertState
) {
}
