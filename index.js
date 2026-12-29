// Obscura MCP Host 插件：以包内相对路径定位包装层，跨平台可移植。
// 注入 Harness 现有的 mcpClientHost 服务，挂载一个 stdio MCP 服务器（serverName: obscura）。
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const wrapper = join(dirname(fileURLToPath(import.meta.url)), 'mcp-wrapper.mjs');

export const name = 'obscura-mcp';
export const inject = ['mcpClientHost'];

export function apply(ctx) {
  const host = ctx.mcpClientHost;
  const config = host.validate({
    serverName: 'obscura',
    transport: 'stdio',
    command: process.execPath, // 运行 Harness 的 node，免 PATH 依赖
    args: [wrapper],
    toolCallTimeoutMs: 120000,
    startupTimeoutMs: 30000,
    failOnStartupError: false,
    toolLoading: 'eager',
  }, ['obscura']);
  const instance = host.mount(config);
  return () => instance.dispose();
}