package com.example.fished.vision;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import ai.onnxruntime.TensorInfo;
import com.example.fished.common.BusinessException;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

/**
 * YOLOv8n COCO 预训练模型的人员检测。
 * 只保留 person 类，作为鱼塘周边非法闯入的视觉告警依据。
 */
@Slf4j
@Component
public class IntrusionDetector {

    private static final String MODEL_NAME = "YOLOv8n · COCO";
    private static final int PERSON_CLASS_ID = 0;
    private static final int LETTERBOX_GRAY = 114;

    private final String modelPath;
    private final float confidenceThreshold;
    private final float iouThreshold;

    private OrtEnvironment environment;
    private OrtSession session;
    private String inputName;
    private int inputSize;

    public IntrusionDetector(
            @Value("${app.vision.model:classpath:models/yolov8n.onnx}") String modelPath,
            @Value("${app.vision.confidence:0.35}") float confidenceThreshold,
            @Value("${app.vision.iou:0.45}") float iouThreshold) {
        this.modelPath = modelPath;
        this.confidenceThreshold = confidenceThreshold;
        this.iouThreshold = iouThreshold;
    }

    @PostConstruct
    public void load() {
        try {
            environment = OrtEnvironment.getEnvironment();
            byte[] model = readModel();
            OrtSession.SessionOptions options = new OrtSession.SessionOptions();
            options.setIntraOpNumThreads(2);
            session = environment.createSession(model, options);
            inputName = session.getInputNames().iterator().next();
            inputSize = resolveInputSize(session.getInputInfo().get(inputName).getInfo());
            log.info("人员闯入识别模型已加载：{}，输入 {}×{}", MODEL_NAME, inputSize, inputSize);
        } catch (Exception e) {
            log.error("人员闯入识别模型加载失败：{}", e.getMessage());
        }
    }

    public IntrusionResult detect(BufferedImage image) {
        if (session == null) {
            throw new BusinessException("识别模型未加载，请检查 models/yolov8n.onnx");
        }
        long started = System.nanoTime();
        try {
            Letterboxed letterboxed = letterbox(image, inputSize);
            float[] input = toNchw(letterboxed.image);
            try (OnnxTensor tensor = OnnxTensor.createTensor(
                    environment, FloatBuffer.wrap(input), new long[]{1, 3, inputSize, inputSize});
                 OrtSession.Result output = session.run(Map.of(inputName, tensor))) {
                OnnxTensor result = (OnnxTensor) output.get(0);
                List<DetectionBox> detections = parse(result, image, letterboxed);
                List<DetectionBox> kept = nms(detections);
                long elapsed = (System.nanoTime() - started) / 1_000_000;
                return new IntrusionResult(!kept.isEmpty(), kept.size(), kept,
                        image.getWidth(), image.getHeight(), elapsed, MODEL_NAME, "none");
            }
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException("图片识别失败：" + e.getMessage());
        }
    }

    private byte[] readModel() throws IOException {
        if (modelPath.startsWith("classpath:")) {
            try (InputStream input = new ClassPathResource(modelPath.substring("classpath:".length())).getInputStream()) {
                return input.readAllBytes();
            }
        }
        return java.nio.file.Files.readAllBytes(java.nio.file.Path.of(modelPath));
    }

    private int resolveInputSize(ai.onnxruntime.ValueInfo valueInfo) {
        if (valueInfo instanceof TensorInfo tensorInfo) {
            long[] shape = tensorInfo.getShape();
            if (shape.length == 4 && shape[2] > 0 && shape[3] > 0) {
                return (int) Math.min(shape[2], shape[3]);
            }
        }
        return 640;
    }

    private Letterboxed letterbox(BufferedImage source, int size) {
        double scale = Math.min((double) size / source.getWidth(), (double) size / source.getHeight());
        int width = Math.max(1, (int) Math.round(source.getWidth() * scale));
        int height = Math.max(1, (int) Math.round(source.getHeight() * scale));
        int padX = (size - width) / 2;
        int padY = (size - height) / 2;

        BufferedImage canvas = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = canvas.createGraphics();
        graphics.setColor(new Color(LETTERBOX_GRAY, LETTERBOX_GRAY, LETTERBOX_GRAY));
        graphics.fillRect(0, 0, size, size);
        graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        graphics.drawImage(source, padX, padY, width, height, null);
        graphics.dispose();
        return new Letterboxed(canvas, scale, padX, padY);
    }

    private float[] toNchw(BufferedImage image) {
        int size = image.getWidth();
        int area = size * size;
        float[] data = new float[3 * area];
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                int rgb = image.getRGB(x, y);
                int index = y * size + x;
                data[index] = ((rgb >> 16) & 0xff) / 255f;
                data[area + index] = ((rgb >> 8) & 0xff) / 255f;
                data[area * 2 + index] = (rgb & 0xff) / 255f;
            }
        }
        return data;
    }

    private List<DetectionBox> parse(OnnxTensor output, BufferedImage image, Letterboxed letterboxed) {
        try {
            long[] shape = output.getInfo().getShape();
            if (shape.length != 3) {
                throw new BusinessException("模型输出维度不正确");
            }
            int attributes;
            int anchors;
            boolean channelsFirst;
            if (shape[1] == 84) {
                attributes = 84;
                anchors = (int) shape[2];
                channelsFirst = true;
            } else if (shape[2] == 84) {
                attributes = 84;
                anchors = (int) shape[1];
                channelsFirst = false;
            } else {
                throw new BusinessException("模型输出不是 YOLOv8 检测格式");
            }

            float[] values = new float[attributes * anchors];
            FloatBuffer buffer = output.getFloatBuffer();
            buffer.get(values);

            List<DetectionBox> candidates = new ArrayList<>();
            for (int anchor = 0; anchor < anchors; anchor++) {
                int base = channelsFirst ? anchor : anchor * attributes;
                float bestScore = 0;
                int bestClass = -1;
                for (int classId = 4; classId < attributes; classId++) {
                    float score = channelsFirst ? values[classId * anchors + anchor] : values[base + classId];
                    if (score > bestScore) {
                        bestScore = score;
                        bestClass = classId - 4;
                    }
                }
                if (bestClass != PERSON_CLASS_ID || bestScore < confidenceThreshold) {
                    continue;
                }

                float cx = channelsFirst ? values[anchor] : values[base];
                float cy = channelsFirst ? values[anchors + anchor] : values[base + 1];
                float width = channelsFirst ? values[2 * anchors + anchor] : values[base + 2];
                float height = channelsFirst ? values[3 * anchors + anchor] : values[base + 3];
                double x = (cx - width / 2.0 - letterboxed.padX) / letterboxed.scale;
                double y = (cy - height / 2.0 - letterboxed.padY) / letterboxed.scale;
                double w = width / letterboxed.scale;
                double h = height / letterboxed.scale;
                double left = Math.max(0, x);
                double top = Math.max(0, y);
                double right = Math.min(image.getWidth(), x + w);
                double bottom = Math.min(image.getHeight(), y + h);
                if (right - left < 2 || bottom - top < 2) {
                    continue;
                }
                candidates.add(new DetectionBox(
                        round2(left), round2(top), round2(right - left), round2(bottom - top),
                        round3(bestScore), "人员", false));
            }
            return candidates;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            throw new BusinessException("解析识别结果失败：" + e.getMessage());
        }
    }

    private List<DetectionBox> nms(List<DetectionBox> candidates) {
        candidates.sort(Comparator.comparingDouble(DetectionBox::confidence).reversed());
        List<DetectionBox> kept = new ArrayList<>();
        for (DetectionBox candidate : candidates) {
            boolean duplicate = kept.stream().anyMatch(existing -> iou(existing, candidate) > iouThreshold);
            if (!duplicate) {
                kept.add(candidate);
            }
        }
        return kept;
    }

    private double iou(DetectionBox a, DetectionBox b) {
        double left = Math.max(a.x(), b.x());
        double top = Math.max(a.y(), b.y());
        double right = Math.min(a.x() + a.width(), b.x() + b.width());
        double bottom = Math.min(a.y() + a.height(), b.y() + b.height());
        double intersection = Math.max(0, right - left) * Math.max(0, bottom - top);
        double union = a.width() * a.height() + b.width() * b.height() - intersection;
        return union <= 0 ? 0 : intersection / union;
    }

    private static double round2(double value) {
        return Math.round(value * 100.0) / 100.0;
    }

    private static double round3(double value) {
        return Math.round(value * 1000.0) / 1000.0;
    }

    private record Letterboxed(BufferedImage image, double scale, int padX, int padY) {
    }
}
