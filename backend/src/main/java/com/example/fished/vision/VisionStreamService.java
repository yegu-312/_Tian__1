package com.example.fished.vision;

import com.example.fished.common.BusinessException;
import com.example.fished.common.enums.AlertTypeEnum;
import com.example.fished.sim.PondManager;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 视频流分析：用 FFmpeg 抽 1fps 画面，交给 YOLOv8n 做人员检测。
 * 支持 RTSP / HTTP / 本地文件，前端只消费最新帧和状态。
 */
@Slf4j
@Component
public class VisionStreamService {

    private static final int PERSON_IN_WATER_FRAMES = 4;
    private static final int FRAME_WIDTH = 960;

    private final IntrusionDetector detector;
    private final VisionAlertService alertService;
    private final PondManager pondManager;
    private final String ffmpeg;

    private final Map<Long, Session> sessions = new ConcurrentHashMap<>();

    public VisionStreamService(
            IntrusionDetector detector,
            VisionAlertService alertService,
            PondManager pondManager,
            @Value("${app.vision.ffmpeg:ffmpeg}") String ffmpeg) {
        this.detector = detector;
        this.alertService = alertService;
        this.pondManager = pondManager;
        this.ffmpeg = ffmpeg;
    }

    public synchronized VisionStreamStatus start(Long pondId, String source, double waterPercent, Path cleanupFile) {
        if (pondId == null) {
            throw new BusinessException("缺少鱼塘编号");
        }
        if (source == null || source.isBlank()) {
            throw new BusinessException("视频地址不能为空");
        }
        stop(pondId);

        double water = Math.max(0.15, Math.min(0.75, waterPercent / 100.0));
        Session session = new Session(pondId, source, water, cleanupFile);
        List<String> command = new ArrayList<>();
        command.add(ffmpeg);
        command.add("-hide_banner");
        command.add("-loglevel");
        command.add("error");
        command.add("-nostdin");
        if (source.startsWith("rtsp://")) {
            command.add("-rtsp_transport");
            command.add("tcp");
        }
        command.add("-i");
        command.add(source);
        command.add("-an");
        command.add("-vf");
        command.add("fps=1,scale=" + FRAME_WIDTH + ":-2");
        command.add("-q:v");
        command.add("4");
        command.add("-f");
        command.add("image2pipe");
        command.add("-vcodec");
        command.add("mjpeg");
        command.add("pipe:1");

        try {
            Process process = new ProcessBuilder(command).start();
            session.process = process;
            sessions.put(pondId, session);
            session.reader = new Thread(() -> readFrames(session), "vision-stream-" + pondId);
            session.reader.setDaemon(true);
            session.reader.start();
            new Thread(() -> drainErrors(session), "vision-stream-errors-" + pondId).start();
            session.latest = new VisionStreamStatus(true, "视频流连接中…", null, 0, 0,
                    List.of(), 0, 0, 0, false, false, false,
                    System.currentTimeMillis(), "YOLOv8n · COCO", 0);
            log.info("鱼塘 #{} 视频分析已启动：{}", pondId, source);
            return session.latest;
        } catch (IOException e) {
            cleanup(cleanupFile);
            throw new BusinessException("视频流启动失败，请检查 FFmpeg 或视频地址");
        }
    }

    public VisionStreamStatus status(Long pondId) {
        Session session = pondId == null ? null : sessions.get(pondId);
        return session == null ? VisionStreamStatus.idle() : session.latest;
    }

    public synchronized void stop(Long pondId) {
        Session session = pondId == null ? null : sessions.remove(pondId);
        if (session != null) {
            session.stop();
            log.info("鱼塘 #{} 视频分析已停止", pondId);
        }
    }

    @PreDestroy
    public void stopAll() {
        new ArrayList<>(sessions.keySet()).forEach(this::stop);
    }

    private void readFrames(Session session) {
        Process process = session.process;
        try (InputStream input = new BufferedInputStream(process.getInputStream())) {
            ByteArrayOutputStream frame = new ByteArrayOutputStream(256 * 1024);
            boolean inFrame = false;
            int previous = -1;
            int current;
            while ((current = input.read()) != -1) {
                if (previous == 0xFF && current == 0xD8) {
                    frame.reset();
                    frame.write(0xFF);
                    frame.write(0xD8);
                    inFrame = true;
                } else if (inFrame) {
                    frame.write(current);
                    if (previous == 0xFF && current == 0xD9) {
                        analyze(session, frame.toByteArray());
                        inFrame = false;
                    }
                }
                previous = current;
            }
        } catch (IOException e) {
            if (session.running) {
                session.latest = withMessage(session.latest, "视频流已断开：" + e.getMessage());
            }
        } finally {
            session.running = false;
            if (sessions.get(session.pondId) == session) {
                session.latest = withMessage(session.latest, "视频流已停止");
                cleanup(session.cleanupFile);
            }
        }
    }

    private void drainErrors(Session session) {
        try (var reader = session.process.errorReader()) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.isBlank()) {
                    session.lastError = line.trim();
                }
            }
        } catch (IOException ignored) {
            // 进程关闭时读错误流会自然结束
        }
    }

    private void analyze(Session session, byte[] jpeg) {
        try {
            BufferedImage image = ImageIO.read(new ByteArrayInputStream(jpeg));
            if (image == null) return;

            IntrusionResult result = detector.detect(image);
            List<DetectionBox> boxes = result.detections().stream()
                    .map(box -> new DetectionBox(box.x(), box.y(), box.width(), box.height(),
                            box.confidence(), box.label(), looksLikeStaff(image, box)))
                    .toList();
            int staffCount = (int) boxes.stream().filter(DetectionBox::staff).count();
            int intruderCount = boxes.size() - staffCount;
            int waterTop = (int) Math.round(image.getHeight() * (1 - session.waterPercent));
            boolean inWater = boxes.stream()
                    .anyMatch(box -> box.y() + box.height() / 2 >= waterTop);
            session.waterFrames = inWater ? session.waterFrames + 1 : 0;
            boolean drowningRisk = session.waterFrames >= PERSON_IN_WATER_FRAMES;

            String pondName = pondManager.nameOf(session.pondId);
            boolean intrusionAlert = intruderCount > 0 && alertService.raise(
                    session.pondId, AlertTypeEnum.INTRUSION, "warn",
                    pondName + "画面检测到 " + intruderCount + " 名非工作人员进入监控区域");
            boolean drowningAlert = drowningRisk && alertService.raise(
                    session.pondId, AlertTypeEnum.DROWNING_RISK, "urgent",
                    pondName + "水域内人员持续停留，存在溺水风险");

            String imageData = "data:image/jpeg;base64," +
                    Base64.getEncoder().encodeToString(jpeg);
            session.latest = new VisionStreamStatus(
                    true,
                    intruderCount > 0
                            ? "发现非工作人员，已触发告警"
                            : "实时分析中 · 1 fps",
                    imageData,
                    image.getWidth(),
                    image.getHeight(),
                    boxes,
                    boxes.size(),
                    staffCount,
                    intruderCount,
                    drowningRisk,
                    intrusionAlert,
                    drowningAlert,
                    System.currentTimeMillis(),
                    result.model(),
                    result.elapsedMs());
        } catch (Exception e) {
            log.warn("鱼塘 #{} 视频帧分析失败：{}", session.pondId, e.getMessage());
        }
    }

    /** 高可视工作服（橙/黄色）作为工作人员过滤条件，避免把所有人员都当成闯入者。 */
    private boolean looksLikeStaff(BufferedImage image, DetectionBox box) {
        int x1 = Math.max(0, (int) box.x());
        int y1 = Math.max(0, (int) box.y());
        int x2 = Math.min(image.getWidth(), (int) (box.x() + box.width()));
        int y2 = Math.min(image.getHeight(), (int) (box.y() + box.height()));
        int startY = y1 + (int) ((y2 - y1) * 0.08);
        int endY = y1 + (int) ((y2 - y1) * 0.65);
        int step = Math.max(1, Math.min(x2 - x1, y2 - y1) / 24);
        int orange = 0;
        int total = 0;
        for (int y = startY; y < endY; y += step) {
            for (int x = x1; x < x2; x += step) {
                int rgb = image.getRGB(x, y);
                float[] hsb = Color.RGBtoHSB((rgb >> 16) & 0xff, (rgb >> 8) & 0xff, rgb & 0xff, null);
                total++;
                if (hsb[0] >= 0.03f && hsb[0] <= 0.13f && hsb[1] >= 0.45f && hsb[2] >= 0.35f) {
                    orange++;
                }
            }
        }
        return total > 20 && orange / (double) total >= 0.08;
    }

    private VisionStreamStatus withMessage(VisionStreamStatus status, String message) {
        return new VisionStreamStatus(false, message, status.image(), status.imageWidth(), status.imageHeight(),
                status.detections(), status.personCount(), status.staffCount(), status.intruderCount(),
                status.drowningRisk(), false, false, status.updatedAt(), status.model(), status.elapsedMs());
    }

    private void cleanup(Path file) {
        if (file == null) return;
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            log.debug("临时视频清理失败：{}", file);
        }
    }

    private static class Session {
        private final Long pondId;
        private final String source;
        private final double waterPercent;
        private final Path cleanupFile;
        private volatile Process process;
        private volatile Thread reader;
        private volatile boolean running = true;
        private volatile int waterFrames;
        private volatile String lastError = "";
        private volatile VisionStreamStatus latest = VisionStreamStatus.idle();

        private Session(Long pondId, String source, double waterPercent, Path cleanupFile) {
            this.pondId = pondId;
            this.source = source;
            this.waterPercent = waterPercent;
            this.cleanupFile = cleanupFile;
        }

        private void stop() {
            running = false;
            if (process != null) {
                process.destroyForcibly();
            }
        }
    }
}
