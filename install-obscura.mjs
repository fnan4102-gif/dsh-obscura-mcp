#!/usr/bin/env node
// dsh-go 专用：一键安装官方 Obscura 浏览器（Android proot Ubuntu，aarch64）。
// 自动下载官方 Release 的 aarch64-linux 构建，强制 SHA256 校验，解压到 /opt/obscura 并接入 PATH。
// 用法: node install-obscura.mjs [--version v0.3.0] [--dir <目录>] [--no-link]
// 可选环境变量 OBSCURA_GH_PROXY: GitHub 下载代理前缀（如 https://ghproxy.net/），默认直连官方。
// 仅从官方仓库 h4ckf0r0day/obscura 下载；校验失败立即中止。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const REPO = 'h4ckf0r0day/obscura';
const args = process.argv.slice(2);
const getArg = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const VERSION = getArg('--version', 'latest');
const INSTALL_DIR = getArg('--dir', '/opt/obscura');
const NO_LINK = args.includes('--no-link');
const PROXY = process.env.OBSCURA_GH_PROXY || '';

if (process.arch !== 'arm64') {
  console.error('本脚本面向 dsh-go（Android ARM64）。当前架构 ' + process.arch + ' 不适用；请手动从官方 Release 选择对应构建。');
  process.exit(1);
}
const NAME = 'obscura-aarch64-linux.tar.gz';
const url = (file) => `${PROXY}https://github.com/${REPO}/releases/${VERSION === 'latest' ? 'latest/download' : 'download/' + VERSION}/${file}`;

async function download(u, dest) {
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(u, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (dest) fs.writeFileSync(dest, buf);
      return buf;
    } catch (e) {
      lastErr = e;
      console.log(`下载重试 ${attempt}/4: ${e.message}`);
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
  }
  throw new Error(`下载失败（已重试 4 次）: ${u} — ${lastErr.message}`);
}

console.log(`dsh-go Obscura 安装：版本 ${VERSION}，目录 ${INSTALL_DIR}`);
fs.mkdirSync(INSTALL_DIR, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'obscura-'));
const archive = path.join(tmp, NAME);

console.log('下载二进制:', url(NAME));
await download(url(NAME), archive);
console.log('下载 SHA256SUMS 并校验…');
const sums = (await download(url('SHA256SUMS'))).toString('utf8');
const expect = sums.split('\n').map(l => l.trim()).filter(Boolean)
  .map(l => l.split(/\s+/)).find(([h, f]) => f === NAME || f === './' + NAME);
if (!expect) throw new Error('SHA256SUMS 中未找到 ' + NAME);
const actual = crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
if (actual !== expect[0]) throw new Error(`SHA256 校验失败！期望 ${expect[0]}，实际 ${actual}。文件可能被篡改，已中止。`);
console.log('✓ SHA256 校验通过');

execFileSync('tar', ['xzf', archive, '-C', INSTALL_DIR], { stdio: 'inherit' });
fs.rmSync(tmp, { recursive: true, force: true });

const bin = path.join(INSTALL_DIR, 'obscura');
const worker = path.join(INSTALL_DIR, 'obscura-worker');
if (!fs.existsSync(bin)) throw new Error('解压后未找到 obscura 二进制: ' + bin);
fs.chmodSync(bin, 0o755);
if (fs.existsSync(worker)) fs.chmodSync(worker, 0o755);

if (!NO_LINK) {
  for (const b of [bin, worker]) {
    if (!fs.existsSync(b)) continue;
    const link = path.join('/usr/local/bin', path.basename(b));
    try { fs.symlinkSync(b, link); console.log('✓ 接入 PATH:', link); }
    catch (e) {
      if (e.code === 'EEXIST') { try { fs.unlinkSync(link); fs.symlinkSync(b, link); console.log('✓ 更新 PATH 链接:', link); } catch { console.log('提示: ' + link + ' 已存在，可手动更新或设 OBSCURA_BIN=' + b); } }
      else console.log('提示: 无法写 /usr/local/bin，请设 OBSCURA_BIN=' + b + ' 或把 ' + INSTALL_DIR + ' 加入 PATH');
    }
  }
}

const ver = execFileSync(bin, ['--version'], { encoding: 'utf8' }).trim();
console.log('\n✓ 安装完成:', ver);
console.log('插件会自动通过 PATH 找到 obscura，无需额外配置。');