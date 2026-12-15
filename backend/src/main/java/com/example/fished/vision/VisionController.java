package com.example.fished.vision;

import com.example.fished.common.BusinessException;
import com.example.fished.common.Result;
import com.example.fished.service.PondAccessService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

@RestController
@RequestMapping("/api/vision")
public class VisionController {

    private final IntrusionDetector detector;
    private final VisionStreamService streamService;
    private final VisionAlertService alertService;
    private final PondAccessService pondAccessService;
    public VisionController(IntrusionDetector detector, VisionStreamService streamService,
                            VisionAlertService alertService, PondAccessService pondAccessService) {
        this.detector = detector;
        this.streamService = streamService;
        this.alertService = alertService;
        this.pondAccessService = pondAccessService;
    }

    /** 单张图片仅返回识别结果。摄像头连续抓拍需携带本次监测会话并参与站内告警判定。 */
    @PostMapping("/detect")
    public Result<IntrusionResult> detect(
            @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) Long pondId,
            @RequestParam(required = false) String cameraSessionId) throws IOException {
        if (pondId != null) {
            pondAccessService.requireVisible(pondId);
            if (cameraSessionId != null && !alertService.isActiveSession(pondId, cameraSessionId)) {
                throw new BusinessException("摄像头监测会话已失效，请重新连接摄像头");
            }
        }
        if (file == null || file.isEmpty()) {
            throw new BusinessException("请先选择一张抓拍图片");
        }
        BufferedImage image = ImageIO.read(file.getInputStream());
        if (image == null) {
            throw new BusinessException("无法读取图片，请上传 JPG/PNG 格式的抓拍图");
        }
        IntrusionResult result = detector.detect(image);
        String alertState = pondId == null
                ? "none"
                : cameraSessionId == null
                    ? "none"
                    : alertService.cameraPersonDetected(pondId, cameraSessionId, result.personCount());
        return Result.success(new IntrusionResult(
                result.intrusion(), result.personCount(), result.detections(),
                result.imageWidth(), result.imageHeight(), result.elapsedMs(), result.model(), alertState));
    }

    @PostMapping("/camera/session")
    public Result<String> startCameraSession(@RequestParam Long pondId) {
        pondAccessService.requireVisible(pondId);
        String sessionId = alertService.startCameraSession(pondId);
        return Result.success(sessionId);
    }

    @PostMapping("/camera/reset")
    public Result<Void> resetCameraDetections(@RequestParam Long pondId, @RequestParam String sessionId) {
        pondAccessService.requireVisible(pondId);
        alertService.resetCameraDetections(pondId, sessionId);
        return Result.success();
    }

    @PostMapping("/stream/start")
    public Result<VisionStreamStatus> startStream(
            @RequestParam Long pondId,
            @RequestParam String url,
            @RequestParam(defaultValue = "35") double waterPercent) {
        pondAccessService.requireVisible(pondId);
        return Result.success(streamService.start(pondId, url.trim(), waterPercent, null));
    }

    @PostMapping("/stream/start-file")
    public Result<VisionStreamStatus> startStreamFile(
            @RequestParam Long pondId,
            @RequestParam(defaultValue = "35") double waterPercent,
            @RequestPart("file") MultipartFile file) throws IOException {
        pondAccessService.requireVisible(pondId);
        if (file == null || file.isEmpty()) {
            throw new BusinessException("请选择视频文件");
        }
        String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        String suffix = name.lastIndexOf('.') >= 0 ? name.substring(name.lastIndexOf('.')) : ".mp4";
        Path temp = Files.createTempFile("pond-stream-", suffix);
        file.transferTo(temp.toFile());
        return Result.success(streamService.start(pondId, temp.toString(), waterPercent, temp));
    }

    @GetMapping("/stream/status")
    public Result<VisionStreamStatus> streamStatus(@RequestParam Long pondId) {
        pondAccessService.requireVisible(pondId);
        return Result.success(streamService.status(pondId));
    }

    @PostMapping("/stream/stop")
    public Result<Void> stopStream(@RequestParam Long pondId) {
        pondAccessService.requireVisible(pondId);
        streamService.stop(pondId);
        return Result.success(null);
    }
}
