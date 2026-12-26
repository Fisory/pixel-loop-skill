# Pixel Loop

用 JavaScript 逐层画一幅会动的像素画。这个 Codex Skill 把参考图重绘、局部动画、循环检查和无损导出放在同一个工作流程里。也可以脱离 Codex，直接编写和渲染场景。

![海岬余晖，灯塔的光束掠过海面，海鸟从夕阳前飞过](assets/lighthouse.gif)

**海岬余晖**　240 × 135 像素 · 64 色 · 60 帧 · 5 秒

[查看场景代码](examples/lighthouse.cjs) · [原尺寸静帧](assets/lighthouse.png) · [绘图 API](references/drawing.md)

## 作为 Codex Skill 使用

把仓库克隆至 Codex 的 skills 目录。已设置 CODEX_HOME 时，请使用它所指的目录。

```sh
git clone https://github.com/Fisory/pixel-loop-skill.git ~/.codex/skills/pixel-loop-skill
```

重新打开 Codex 后，附上参考图并试试这条请求。

> 用 $pixel-loop-skill 把这张图画成像素画。保留画面比例和远山，风吹草地时，前景草叶比远处动得更明显。做一个五秒无缝循环，给我动图、静帧和可编辑代码。

Skill 引导助手观察构图、分层描画并逐帧改进。渲染器的输入是画好的 JavaScript 场景。它不会自动把 JPG 变成示例里的画风。

## 在本地跑示例

在仓库目录执行。需要 Node.js 22.15 或更高版本，无需安装 npm 包。只有导出 MP4 需要含 libx264 的 FFmpeg。

```sh
node scripts/render.cjs examples/lighthouse.cjs --out out --scale 4
node scripts/review.cjs examples/lighthouse.cjs out/review.png
node scripts/render.cjs examples/lighthouse.cjs --out video --scale 2 --video-scale 8
```

第一行生成原尺寸 PNG 和 4 倍 GIF。第二行生成八帧检查图，输出帧间变化量并倒序重画，查找依赖播放顺序的错误。第三行额外输出 1920 × 1080 的无声 MP4。换一个输出目录就能保留之前的版本，确认要替换时可给渲染器加 `--force`。

## 写一个自己的场景

从[最小示例](references/drawing.md)开始，或修改[灯塔的完整源码](examples/lighthouse.cjs)。场景导出宽高、每秒帧数、总帧数、色表，以及返回像素索引的 `render(i)`。每次绘制都由帧号决定，所以能随意跳帧。输入的 .cjs 是可执行代码，只运行可信文件。

- `scripts/pixels.cjs` 支持逐像素画笔、路径、遮色、抖色、局部坐标变换和可重复的噪声。
- `scripts/render.cjs` 验证色表与循环边界，用整数倍率放大，按累计时间分配 GIF 帧延时。
- `scripts/review.cjs` 对比最后一帧跳回第一帧的变化量，帮助判断是否有突跳或多停了一帧。
- 运行 `node tests/smoke.cjs` 检查导出器。加 `--video` 可测试视频编码。运行 `node tests/pixels.cjs` 检查绘图工具。

## English

Pixel Loop is a Codex skill and a small dependency-free Node.js toolkit for drawing animated pixel art. It includes an editable lighthouse scene, an indexed rasterizer, a loop inspector, PNG and GIF encoders, and optional FFmpeg video export. Start with the [skill](SKILL.md) or the [drawing guide](references/drawing.md). The commands above work from the repository root.

## License

[MIT](LICENSE) · Fisory
