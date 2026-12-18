# PianoLens

[在线使用](https://summershower.github.io/PianoLens/) · [练习指南](docs/practice.md) · [曲目与校谱记录](docs/scores.md) · [添加曲谱](docs/adding-scores.md)

PianoLens 是为平板设计的钢琴谱播放器。播放时，五线谱上的音符和 88 键虚拟键盘同步高亮。你可以放慢速度、单独听一只手，或循环练习几个小节。播放器不连接电钢琴，也不识别实际弹奏。

## 开始练习

1. 点左上角「曲谱库」，选择想练的曲子。新曲默认半速，点播放即可试听。
2. 想反复练习某一段，点「循环」，选好起点和终点，再点「设为循环区间」。
3. 点「左手」或「右手」将该声部静音，单听另一只手。暂停后可以点音符试听，或用播放键两侧的箭头逐音核对。

再次打开曲目时，播放器会恢复上次的练习进度。收藏和进度保存在当前浏览器里，在线站点和局域网地址各自保存。换设备时可以用「练习设置」里的导出和导入迁移记录。

出门前可在在线站点打开「练习设置」，点「下载离线曲库」。等页面显示已下载，再断网使用。详见[离线练习与备份](docs/practice.md#离线练习与备份)。

## 在电脑上启动

推荐 Node.js 24，也支持 22.13 及以上的 22.x 版本。在项目根目录执行一次 `npm ci` 安装依赖，然后按使用场景选择一条命令。

| 使用场景 | 命令 |
| --- | --- |
| 只在本机使用 | `npm run dev` |
| 让同一局域网的平板访问 | `npm run dev -- --host 0.0.0.0` |

在可信局域网中启动后，保持电脑和终端运行，用平板浏览器打开终端显示的 **Network** 地址，例如 `http://192.168.1.10:5173/`。如果连不上，检查两台设备能否互访，以及电脑防火墙是否允许该端口。按 Ctrl+C 停止服务。

## 检查与发布

- `npm run validate` 检查格式、代码、类型、曲谱与文档索引。新增曲谱请看[录入指南](docs/adding-scores.md)。
- `npm test` 构建项目，检查播放逻辑，并用本机 Chrome 测试触控、曲谱库和离线练习。安装 Playwright WebKit 后可运行 `npm run test:webkit` 补测。
- `npm run build` 生成可静态托管的 `dist/` 目录。构建后运行 `npm run preview` 在本机预览。更多命令见[开发指南](docs/development.md)。

本仓库使用 [PianoLens Pages 工作流](.github/workflows/pages.yml) 发布到 GitHub Pages。首次部署时，在仓库 Settings → Pages 中选择 GitHub Actions，手动运行一次工作流。此后，公开仓库的 `main` 分支收到推送时会自动检查、构建并发布。访客可以下载公开站点上的曲谱。

## 音源与组件

Salamander Grand Piano V3 由 Alexander Holm 制作，使用 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)，采样来自 Tone.js。乐谱渲染使用 VexFlow，图标使用 Lucide。详见 [鸣谢和许可](public/credits.txt)。
