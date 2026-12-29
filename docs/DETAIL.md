# Obscura 浏览器 MCP 连接

> **个人自用 · vibe coding 实验性插件，不保证维护。**
>
> 非官方社区插件，与 Obscura 作者及 DeepSeek、DSH Go 官方无关，未获其背书。

![agent 通过 MCP 驱动本机 Obscura 引擎](preview.svg)

把本机安装的 **Obscura**（Rust 无头浏览器，官方 `h4ckf0r0day/obscura`）接为 MCP 工具。
安装后本 profile 的**所有会话 / 子代理**都能直接调用 `mcp__obscura__browser_*` 工具，无需各自启动进程。
在 dsh-go 手机 App 内置的 DSH 引擎中同样可用；不依赖 dsh-go 原生插件接口。

## 前置要求

需安装 Obscura 官方二进制（Apache-2.0）。最省事：在本插件目录运行 `node install-obscura.mjs`
（或 `npm run install-obscura`）。脚本为 dsh-go（Android ARM64）下载官方 aarch64-linux 构建、强制 SHA256 校验、
解压到 `/opt/obscura` 并自动接入 PATH，装完即用。国内网络可加 `OBSCURA_GH_PROXY=https://ghproxy.net/`。
也可手动从 https://github.com/h4ckf0r0day/obscura/releases 下载 aarch64-linux 构建（校验 SHA256）。

## 连接方式（无硬编码路径）

- Host 插件以包内相对路径定位包装层，node 取运行 Harness 的解释器，无本机硬编码路径。
- CJK 字体目录自动探测常见路径（可用 `OBSCURA_FONT_DIR` 指定），中文截图不缺字。
- 时区自动跟随主机（可用 `OBSCURA_TIMEZONE` 覆盖）。
- 工具调用超时 120s，启动失败不阻塞会话，自动重连。

## 工具一览

| 工具 | 用途 |
|---|---|
| `browser_navigate` | 打开 URL（可选 waitUntil） |
| `browser_snapshot` | URL、标题、正文与元素引用（读页首选） |
| `browser_screenshot` | 页面 PNG 截图 |
| `browser_pdf` | 导出 PDF（落盘后返回路径） |
| `browser_click` / `browser_fill` / `browser_type` | 点击、填表、追加输入 |
| `browser_press_key` / `browser_select_option` | 按键、下拉选择 |
| `browser_evaluate` | 执行 JS 表达式 |
| `browser_wait_for` | 等待 CSS 选择器 |
| `browser_network_requests` / `browser_console_messages` | 网络请求与控制台日志 |
| `browser_close` | 关页并重置状态 |

## DSH 适配修复层

包装层修复了三个上游/适配问题：

- **browser_pdf**：原版返回 embedded resource（DSH 不支持）。改为落盘到
  `~/obscura-pdf/`（可用 `OBSCURA_PDF_DIR` 改），返回文本路径 + `resource_link`。
- **browser_links**：原版内部 5s 硬超时，大 DOM 页易失败。改用 30s 超时提取，格式不变。
- **browser_press_key**：原版只发 JS 合成事件。补充 Tab/Shift+Tab（可从 selector 元素起步）、
  Enter 提交/点击/换行、单字符输入、Backspace，同时保留页面 keydown 监听。
- **browser_evaluate**：未传 timeoutMs 时默认放宽到 30s。

## 环境变量

| 变量 | 作用 |
|---|---|
| `OBSCURA_BIN` | Obscura 二进制路径（默认 PATH 中的 `obscura`） |
| `OBSCURA_FONT_DIR` | CJK 字体目录（默认自动探测） |
| `OBSCURA_PDF_DIR` | PDF 输出目录（默认 `~/obscura-pdf`） |
| `OBSCURA_TIMEZONE` | 时区（默认跟随主机） |

## 注意

- 默认禁止访问内网/回环（SSRF 防护）；抓本地服务用 CLI `obscura fetch --allow-private-network`。
- 无 WebGL、无媒体播放；长尾 CSS 与 Chromium 有差异。
- 每会话独立浏览器状态，不共享 cookie。
- `browser_press_key` 默认行为为 JS 模拟，覆盖常用键；复杂输入建议 fill/type/click。
- 停用/卸载后若服务名仍被占用，重启引擎即可释放。

许可：MIT。

---

如果本插件有帮到你，那就为本插件点亮一颗 ⭐ Star 支持一下吧！
