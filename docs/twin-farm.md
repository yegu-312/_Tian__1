# 数字孪生的塘岸、建筑和植被

场景采用统一的养殖场示范布局。塘口轮廓、设备位置、植被和远山均为原创示意，不能作为某个实际塘口的测绘数据。浏览器直接加载本地 GLB，运行环境无需安装 Blender。

## 修改和导出

开发用 Blender 5.2.2 LTS，使用随 Blender 提供的 Python、NumPy 和 glTF 导出器。要调整地形或植被，在项目根目录执行对应命令。

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/twin/farm.py
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/twin/oak.py
```

这两条命令各自在后台启动空场景，使用固定随机种子重建对应资源。脚本会覆盖下表所列的输出文件。若手工编辑了 Blender 场景，重新运行前应把调整同步到脚本，或另存手工版本。

| 生成脚本 | 可编辑资源 | 网页资源 | 单模型规模 |
| --- | --- | --- | --- |
| [farm.py](../tools/twin/farm.py) | [farm.blend](../tools/twin/farm.blend)，贴图已打包 | [farm.glb](../frontend/public/twin/farm.glb) | 32,354 个三角面，18 个材质批次，约 1.80 MiB |
| [oak.py](../tools/twin/oak.py) | 可重新生成或在 Blender 中导入 GLB | [oak.glb](../frontend/public/twin/oak.glb) | 2,730 个三角面，2 个材质批次，约 0.43 MiB |

脚本按材质将静态物件合并为网格。在 Blender 的编辑模式里，可将鼠标悬停在某个零件上按 L 选中相连的网格。草地、混凝土、潮湿护坡、树皮与叶簇贴图均由脚本生成，随 GLB 内嵌。叶片颜色和裁剪共用一张带透明通道的 PNG，导出器可能提示共用采样器。回读 GLB 时应能看到 OakLeaves 的 alphaMode 为 MASK，裁剪阈值约 0.37。

## 场景坐标与接缝

长度单位为米。Blender 的 (X, Y, Z) 导出为 Three.js 的 (X, Z, -Y)。以下位置使用 Three.js 坐标。

- 水面中心为原点，Y 向上。水边为宽 32、长 20、圆角半径 4 的圆角矩形。护坡上缘向外 1.30，高度 0.80。护坡下缘内缩 0.975，高度 -0.60。若修改轮廓，需同步调整 [水面着色器](../frontend/src/components/twin/water.ts)、塘底和岸边植被。
- 后岸为 Z 负方向。光伏管理房中心约在 X=-8.5、Z=-15.5，木栈桥沿 X=-4 向水中伸出，双泵站在 X=8、Z=-14 附近。门窗和照明罩的材质名分别为 Windows、LampGlass。
- 树根位于本地原点，冠顶约高 7.76。整株网格按 OakBark 和 OakLeaves 拆分。替换模型时应先应用对象旋转、位移及缩放，保证两个网格使用同一树根原点。
- [landscape.ts](../frontend/src/components/twin/landscape.ts) 在初始化时放置 70 株树、岸边草丛和三层环形山脊。树干和树冠分别使用一组实例，草丛再用一组。树木复用原模型的几何体和材质，应随场景一起释放，避免提前释放仍在使用的纹理。

## 修改后的检查

1. 在 Blender 中导入两个 GLB 并查看材质，确认树叶无矩形底色，地面和护坡贴图完整。
2. 打开数字孪生的全景视角，绕塘检查四个圆角的水边接缝、栈桥下水梯和泵管，并确认前景树木没有挡住池塘。
3. 切到设备视角与水下视角，检查树影、倒影和侧壁是否连续。最终画面以浏览器的实时光照与雾效为准。

## 全景预览

![晴天的示范塘、管理房和运行中的增氧机](./twin-preview.jpg)

这张 1920 × 1080 图片由 Blender Cycles 离线渲染。管理房、养殖设备和树木使用网页同一批 GLB 资源。林带位置、水面波纹、水花及晴昼光照由预览脚本独立布置。图中增氧机运行状态仅用于演示，不读取后台设备状态。

在项目根目录运行以下命令，重新生成 [twin-preview.jpg](./twin-preview.jpg)。

```powershell
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/twin/preview.py
```
