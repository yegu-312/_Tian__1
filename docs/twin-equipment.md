# 数字孪生设备与鱼群资产

## 浏览器加载约定

三个模型均位于 `frontend/public/twin/`。GLB 已包含顶点颜色、法线、PBR 材质与所需纹理。页面使用 Three.js 的 GLTFLoader 加载本地资源，演示电脑无需安装 Blender。三个文件共约 1.01 MiB。

| 文件 | 节点与用途 | 模型尺寸和三角形数 |
| --- | --- | --- |
| `aerator.glb` | `Frame` 支架与传动轴、`Pontoons` 浮筒与电机外壳、`RotorLeft` 和 `RotorRight` 两组独立叶轮 | 宽 3.62 m，长 2.20 m，13,076 个三角形 |
| `probe.glb` | `Buoy` 浮体、`Mast` 立杆与浸入式探杆、`Beacon` 顶灯 | 直径 1.11 m，水上 1.71 m、水下 0.815 m，5,188 个三角形 |
| `carp.glb` | `Carp` 单网格，鳞片使用内嵌 512 × 256 PNG，鱼须、鳃盖、鳍条与眼睛使用几何体 | 长 0.811 m，4,344 个三角形 |

Three.js 场景以米为单位，Y 轴向上。两件设备的原点都在静水面，叶轮局部轴心为 `(±1.08, 0.34, 0)`，各自绕本地 X 轴旋转。转角递减时，叶轮下缘朝 +Z 拨水。灯心为 `(0, 1.45, 0)`，可单独改变其材质的 `emissive`。鱼的原点在身体中部，鼻朝 +X，尾尖指向 −X，摆尾沿 Z 轴。更换模型时请保留节点名称、轴心和方向。

## 动画与数据边界

- [shoal.ts](../frontend/src/components/twin/shoal.ts) 通过一次实例化绘制复用 40 条鱼，分三条按弧长采样的闭合游线。摆尾使用沿鱼身传播的位移波，顶点法线同步修正。鱼群深度按 [fishDepth](../frontend/src/utils/pondTwin.ts) 随溶氧压力调整，同时给背鳍留出净空。更改设备位置时请同步检查游线与探杆、叶轮及水下相机的间距。
- [spray.ts](../frontend/src/components/twin/spray.ts) 将 2,400 个表面粒子和 800 个水下气泡合并绘制。其局部原点与增氧机原点重合，水花按抛物线飞行，泡沫由 [water.ts](../frontend/src/components/twin/water.ts) 绘制。转速比例控制水花高度、射程与透明度，降至 2% 以下时停绘。
- 模型为程序化制作的通用样本。设备尺寸、叶轮转速、鱼的品种与数量、游动轨迹、气泡和水花均用于示意。页面展示的监测值与增氧机开关以上层业务数据为准。不能据此推算真实鱼群密度、单机流量、氧扩散或设备安装位置。

## 重新生成与编辑

[建模脚本](../tools/twin/equipment.py) 使用 Blender 5.2.2 LTS 自带的 Python、NumPy 和 glTF 导出器。在项目根目录执行以下命令。脚本会覆盖上述三个 GLB 和 [equipment.blend](../tools/twin/equipment.blend)。需要保留手工编辑时，请先另存。

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/twin/equipment.py
```

打开 `equipment.blend`，使用右上角场景选择器切换 `aerator`、`probe`、`carp`。进入编辑模式后，将鼠标移到部件上按 L 选择相连网格。材质预览可查看鱼鳞贴图。手动导出时选 GLB、仅当前场景、Y 向上和活动顶点颜色，保留 `Paint` 颜色属性与 `Flank` UV。保存的模型里没有全场动画，设备动作和鱼群行为由页面按帧更新。
