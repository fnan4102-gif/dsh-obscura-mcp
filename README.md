# dsh-obscura-mcp

> **个人自用 · vibe coding 实验性插件，不保证维护。**
>
> 非官方社区插件，与 Obscura 作者及 DeepSeek、DSH Go 官方无关，未获其背书。

把 [Obscura](https://github.com/h4ckf0r0day/obscura) 无头浏览器接为 DeepSeek Harness 的 MCP 工具，
供所有会话的 agent 直接调用（`mcp__obscura__browser_*`）。零运行时依赖（仅 Node 内置模块）。

在 dsh-go 手机 App 内置的 DSH 引擎中同样可用；不依赖 dsh-go 原生插件接口。

## 特性

- 通用浏览器自动化：导航 / 快照 / 截图 / PDF / 点击 / 填表 / 执行 JS 等 30 多个工具。
- DSH 适配修复：PDF 落盘返回路径（DSH 不支持 embedded resource）；大 DOM 页 links/evaluate
  放宽到 30s 不再 5s 超时；press_key 补充 Tab/Enter/字符/Backspace 默认行为。
- 无硬编码路径：node 与包装层自动定位；CJK 字体自动探测；时区跟随主机。
- 启动失败不阻塞会话，自动重连。

## 安装

1. 安装 Obscura 官方二进制（二选一）：
   - **一键脚本**（推荐，dsh-go 专用）：在本插件目录运行 `node install-obscura.mjs`（或 `npm run install-obscura`）。
     脚本为 dsh-go（Android ARM64）下载官方 aarch64-linux 构建、强制 SHA256 校验、解压到 `/opt/obscura` 并自动接入 PATH，装完即用。
     国内网络可设代理前缀：`OBSCURA_GH_PROXY=https://ghproxy.net/ node install-obscura.mjs`。
   - **手动**：从 https://github.com/h4ckf0r0day/obscura/releases 下载 aarch64-linux 构建，校验 SHA256，放入 PATH。
2. 在 DSH 插件市场安装本插件，或本地导入 `npm pack` 生成的 `.tgz`。

## 配置（环境变量，可选）

- `OBSCURA_BIN`：二进制路径（默认 PATH 中的 `obscura`）
- `OBSCURA_FONT_DIR`：CJK 字体目录（默认自动探测）
- `OBSCURA_PDF_DIR`：PDF 输出目录（默认 `~/obscura-pdf`）
- `OBSCURA_TIMEZONE`：时区（默认跟随主机）

## 用法

`browser_navigate` 打开页面 → `browser_snapshot` 读内容与元素引用 → 按 ref `browser_click`/`browser_fill`
→ 需要视觉证据用 `browser_screenshot` → 用完 `browser_close`。

## 限制

默认禁止内网/回环（SSRF 防护）；无 WebGL/媒体播放；press_key 默认行为为 JS 模拟，复杂输入建议
fill/type/click；每会话独立状态不共享 cookie。

## 许可

MIT

---

如果这个插件帮到了你，欢迎为项目点亮一颗 ⭐ Star 支持一下！你的支持是持续更新的动力。
