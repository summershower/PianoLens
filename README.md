# PianoLens

[在线使用](https://summershower.github.io/PianoLens/) · [练习指南](docs/practice.md) · [曲目与校谱记录](docs/scores.md) · [添加曲谱](docs/adding-scores.md)

PianoLens 是为平板设计的钢琴谱播放器。播放时，五线谱上的音符和 88 键虚拟键盘同步高亮。你可以放慢速度、单独听一只手，或循环练习几个小节。播放器不连接电钢琴，也不识别实际弹奏。

## 第一次练习

打开 [《空之光》](https://summershower.github.io/PianoLens/#score=sky)，试着用半速练习第 9–12 小节。

1. 点底部的小节数，跳到第 9 小节。点「循环」，把终点设为第 12 小节。
2. 选择 50% 速度，打开「节拍器」，点播放。这一段的半速是 68 BPM。
3. 点「左手」将它静音，单听右手。暂停后点音符试听，或用播放键两侧的箭头逐音核对。

从左上角「曲谱库」换曲。新曲默认半速，再次打开时会恢复上次的练习进度。收藏和进度保存在当前浏览器里，在线站点和局域网地址各自保存。

## 在电脑上启动

使用 Node.js 22.12+ 或 24。在项目根目录执行一次 `npm ci` 安装依赖，然后按使用场景选择一条命令。

| 使用场景 | 命令 |
| --- | --- |
| 只在本机使用 | `npm run dev` |
| 让同一局域网的平板访问 | `npm run dev -- --host 0.0.0.0` |

在可信局域网中启动后，保持电脑和终端运行，用平板浏览器打开终端显示的 **Network** 地址，例如 `http://192.168.1.10:5173/`。如果连不上，检查两台设备能否互访，以及电脑防火墙是否允许该端口。按 Ctrl+C 停止服务。

## 检查与发布

- `npm run check` 检查曲谱结构、时值和校准标记。新增曲谱前请看 [MusicXML 录入要求](docs/adding-scores.md)。
- `npm test` 构建项目，检查曲谱，并用本机 Chrome 测试触控、播放和曲谱库。只测曲谱库可运行 `npm run test:library`。安装 Playwright WebKit 后可运行 `WK=1 npm test`。
- `npm run build` 生成可静态托管的 `dist/` 目录。构建后运行 `npm run preview` 在本机预览。

本仓库使用 [PianoLens Pages 工作流](.github/workflows/pages.yml) 发布到 GitHub Pages。首次部署时，在仓库 Settings → Pages 中选择 GitHub Actions，手动运行一次工作流。此后，公开仓库的 `main` 分支收到推送时会自动检查、构建并发布。访客可以下载公开站点上的曲谱。

## 音源与组件

Salamander Grand Piano V3 由 Alexander Holm 制作，使用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)，采样来自 Tone.js。乐谱渲染使用 VexFlow，图标使用 Lucide。详见 [鸣谢和许可](public/credits.txt)。
