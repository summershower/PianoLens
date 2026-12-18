# 添加曲谱

[返回首页](../README.md) · [曲目与校谱记录](scores.md)

曲谱库从 `scores/` 目录自动生成。可以参考 [《空之光》的 MusicXML](../scores/sky.musicxml)。如果手头只有 PDF 或图片，可以先用 Codex 转换，再逐小节对照原谱校正。

## 文件名与曲目信息

1. 将一份 UTF-8 MusicXML 保存为 `scores/曲目代号.musicxml`。文件名是进度和收藏的标识。校正原谱请保留文件名，同曲不同版本请使用独立文件名，例如 `study-easy.musicxml`、`study-full.musicxml`。曲名相同也可以独立练习。
2. 在 `work/work-title` 填写曲名。可用 `movement-title` 区分版本，`identification/creator` 的 `type="composer"` 和 `type="arranger"` 分别标注作曲和编曲。缺少署名时留空。
3. 在 `identification/miscellaneous` 下按实际校对记录填写字段，例如 `<miscellaneous-field name="pianolens-review:sample">第 1–16 小节</miscellaneous-field>`。每项依据写一个字段，省略时显示「未标注」。类型见 [src/core/reviews.ts](../src/core/reviews.ts)。`sample` 须注明范围，`score` 仅适用于只做过谱面校对的曲目。

## MusicXML 支持范围

### 谱表与声部

支持本项目示例所用的 MusicXML 子集，单个 piano part，按 staff 1、2 区分左右谱表，每个谱表允许一至两个声部。用 voice 区分声部，用 backup 返回小节开头。用实际音高填写 pitch，以 octave-shift 表示高八度或双高八度记谱。

### 音高、节奏与速度

- 调号用 key/fifths，调式可标记 major 或 minor，实际升降音须写入 pitch/alter。音符需标注 type，支持全音符至三十二分音符和单附点。核对每个声部每小节总时值、和弦、连音、谱号和小节起点的速度。
- 曲目含反复时先展开。支持三连音（3:2）、五连音（5:4）、连续前倚音和倚音和弦、重降号和小节内的高低音谱号切换。前倚音依次占用主音开头的一小段时间，每个按所写时值的四分之一播放。
- 弱起首小节可标记 `implicit="yes"`，保留全曲拍号，两手按实际时值填写，当前支持整数个四分音符的弱起小节。
- 文字提示的渐慢与延长记号保留在谱面上，小节起始速度由 direction 中的节拍器或 sound 标记指定。小节内可在音符前插入独立的 `<sound tempo="60"/>`，从该位置起按四分音符每分钟 60 拍播放，直至下一次变速。两手和节拍器共用时间线。

### 和弦、指法与震音

- 和弦用 MusicXML 的 `harmony` 标记，填写 `root` 和 `kind`，可指定 `bass` 或 `inversion`。支持大、小、减三和弦，挂二与挂四，大、小六和弦，常用七和弦和九和弦。加九音、挂留七和弦等使用 `degree` 的 `add`，支持的组合见 [chords.ts](../src/core/chords.ts)。需要按前后文补足组成音时用 `<harmony type="implied">`。进入新小节时重标延续的和弦，后续变化按实际拍点写入，`offset` 按 divisions 相对当前游标计算。例如 divisions 为 24 时，从 4/4 小节开头偏移 48 即第 3 拍。和弦不会改变原有音符或自动添加伴奏。
- 指法按音符写入 `notations/technical/fingering`，单指使用 1 至 5，轮指用短横线连接。写有指法的曲谱默认显示指号，开关状态按曲目保存在当前浏览器。
- 单音震音使用 `notations/ornaments` 中的 `<tremolo type="single">3</tremolo>`。支持不带延音线的二分、四分或附点四分单音，1、2、3 道斜线分别按八分、十六分、三十二分音符重复触键。

## 更新曲目索引

需要补充校谱说明时，在 [曲目与校谱记录](scores.md) 的自动表格下方添加 `<a name="曲目代号"></a>` 和对应小节。代号与文件名一致，去掉 `.musicxml` 后缀。没有手写说明的曲目也会列入索引。

运行 `npm run docs:generate` 更新表格。不要手工编辑 `catalog:start` 到 `catalog:end` 之间的内容。提交前运行 `npm run docs:check` 检查索引与曲库是否一致。

## 提交前检查

1. 执行 `npm run check`。它会列出曲谱并检查校准标记、MusicXML 结构、双手时值、谱表起拍、音域和延音线。错误会阻止部署，并指出文件名及适用的小节号。自动检查无法判断音符是否忠实于原谱。
2. 执行 `npm test`，再用 `npm run preview` 打开构建结果。核听左右手、逐音、循环与跨行连音，检查横屏和竖屏。
3. 只提交允许公开的转换谱和必要的代码。原 PDF、照片、录音和本地路径留在工作目录以外。
