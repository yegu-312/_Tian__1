package com.example.fished.vision;

/** 原图像素坐标下的人员检测框。 */
public record DetectionBox(
        double x,
        double y,
        double width,
        double height,
        double confidence,
        String label,
        boolean staff
) {
}
