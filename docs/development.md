# 开发指南

[返回首页](../README.md) · [添加曲谱](adding-scores.md)

## 源码结构

| 目录 | 职责 |
| --- | --- |
| [core](../src/core/) | 解析 MusicXML，计算拍点、时间线、和弦与识谱信息。位置用四分音符计，播放时通过时间线转换为秒。 |
| [audio](../src/audio/) | 按时间排序，跳转时用二分查找定位可能仍在发声的音符。用 Web Audio 时钟调度，预取接下来要用的钢琴采样。 |
| [renderer](../src/renderer/) | 为每次排版创建独立的布局对象，保存 VexFlow 对象、SVG 元素和坐标。缓存小节最小宽度，优先排当前行，分批绘制后一次替换旧谱面。 |
| [ui](../src/ui/) | 管理曲谱库、练习控件、播放线、键盘、节奏图、备份与离线下载。 |
| [storage](../src/storage/) | 读取旧版 `lens.v1.*` 记录，校验字段并恢复默认值。导入和重置仅处理播放器自己的键。 |

[入口](../src/main.ts) 负责连接模块、切换曲目和处理交互。保持播放器与界面分离，避免在解析结果上挂 DOM 节点。

## 本地验证

安装依赖后，运行 `npm run format` 统一代码格式，再执行 `npm run validate` 和 `npm test`。单独排查时可使用以下命令。

| 命令 | 检查内容 |
| --- | --- |
| `npm run lint`、`npm run typecheck` | ESLint 和 TypeScript 严格检查 |
| `npm run test:core` | 曲谱、时间线、缓存、存储和布局隔离 |
| `npm run test:browser` | 用 Chrome 测试已构建的播放器，并为曲谱库创建临时测试站点 |
| `npm run test:webkit` | 对已构建的播放器运行 WebKit 回归测试，首次使用先运行 `npx playwright install webkit` |
| `npm run test:offline` | 在构建版的 `/PianoLens/` 子路径测试导入、重置与离线播放 |
| `npm run benchmark` | 构建后测量首次采样调度、启动期间解码量，以及 CPU 降速 3 倍时的长谱缩放与调度延迟 |

性能测试使用本机 Chrome。解码量按采样帧数、声道数和每个浮点数 4 字节估算。64 MiB 上限只约束保留的解码缓存，解码中的数据和正在发声的音符会额外占用内存。调度延迟比较音频时钟与计划触发时间，不含扬声器延迟。

## 发布与离线更新

推送到 main 或提交针对 main 的合并请求时，工作流执行检查和浏览器测试。只有公开仓库的 main 分支能发布。CI 使用 Playwright 安装的 Chromium 与 WebKit。

构建插件按实际产物生成 `sw.js`，资源内容或离线逻辑变化时更换缓存版本。用户主动下载后，浏览器才注册服务工作线程。新版资源全部下载成功并且旧页面关闭后，新版本才会接管。部署时请保留整个 `dist/` 目录的结构。
