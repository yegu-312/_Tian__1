# YOLOv8n ONNX

- 模型：YOLOv8n，COCO 预训练权重
- 输入：`1 × 3 × 640 × 640`，RGB，0–1 归一化
- 输出：`1 × 84 × 8400`，前 4 个为边界框，后 80 个为 COCO 类别分数
- 当前只使用 `person` 类（class 0）做人员闯入识别
- 来源：Ultralytics YOLOv8 预训练模型导出的 ONNX 版本
- 许可证：AGPL-3.0，使用前请确认项目分发方式符合许可证要求

后端通过 ONNX Runtime 加载，推理入口为 `POST /api/vision/detect`。
