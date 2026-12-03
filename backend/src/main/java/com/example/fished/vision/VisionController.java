package com.example.fished.vision;

import com.example.fished.common.BusinessException;
import com.example.fished.common.Result;
import com.example.fished.service.PondAccessService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.IOException;

@RestController
@RequestMapping("/api/vision")
public class VisionController {

    private final IntrusionDetector detector;
    private final PondAccessService pondAccessService;

    public VisionController(IntrusionDetector detector, PondAccessService pondAccessService) {
        this.detector = detector;
        this.pondAccessService = pondAccessService;
    }

    /** 上传一张抓拍图，返回人员检测框；pondId 用于校验养殖户只能识别自己的塘。 */
    @PostMapping("/detect")
    public Result<IntrusionResult> detect(
            @RequestPart("file") MultipartFile file,
            @RequestParam(required = false) Long pondId) throws IOException {
        if (pondId != null) {
            pondAccessService.requireVisible(pondId);
        }
        if (file == null || file.isEmpty()) {
            throw new BusinessException("请先选择一张抓拍图片");
        }
        BufferedImage image = ImageIO.read(file.getInputStream());
        if (image == null) {
            throw new BusinessException("无法读取图片，请上传 JPG/PNG 格式的抓拍图");
        }
        return Result.success(detector.detect(image));
    }
}
