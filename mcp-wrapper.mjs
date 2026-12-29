#!/usr/bin/env node
// Obscura MCP 包装层：代理 obscura mcp，修复三个 DSH 适配问题
//  1. browser_pdf：embedded resource → 落盘 PDF + 文本路径 + resource_link
//  2. browser_links：内部 5s 硬超时 → 改用 browser_evaluate(timeoutMs 30s) 提取
//  3. browser_press_key：JS 合成事件无默认行为 → 补充 Tab/Enter/字符/Backspace 默认行为
// 另：browser_evaluate 未传 timeoutMs 时默认放宽到 30s。其余请求透明转发。
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// 可移植配置：全部可用环境变量覆盖，默认值跨平台。
// Obscura 二进制：优先 OBSCURA_BIN，否则 PATH 中的 obscura（需用户自行安装官方发行版）。
const CHILD = process.env.OBSCURA_BIN || 'obscura';
// CJK 字体目录：优先 OBSCURA_FONT_DIR，否则探测常见目录；找不到则不传（截图可能缺字）。
function detectFontDir() {
  if (process.env.OBSCURA_FONT_DIR) return process.env.OBSCURA_FONT_DIR;
  const candidates = [
    '/usr/share/fonts/opentype/noto', '/usr/share/fonts/truetype/noto',
    '/usr/share/fonts/noto-cjk', '/usr/share/fonts/google-noto-cjk',
    '/system/fonts', '/usr/local/share/fonts',
  ];
  for (const d of candidates) { try { if (fs.statSync(d).isDirectory()) return d; } catch {} }
  return null;
}
const FONT_DIR = detectFontDir();
const CHILD_ARGS = ['mcp', ...(FONT_DIR ? ['--font-dir', FONT_DIR] : [])];
// PDF 输出目录：优先 OBSCURA_PDF_DIR，默认用户主目录下 obscura-pdf。
const PDF_DIR = process.env.OBSCURA_PDF_DIR || path.join(os.homedir(), 'obscura-pdf');
const EVAL_TIMEOUT = 30000;

// 时区自动跟随主机：Intl 优先（尊重 TZ 环境变量与系统设置），回退系统文件。
// 可用 OBSCURA_TIMEZONE 环境变量显式覆盖。避免硬编码时区影响其他时区用户。
function hostTimeZone() {
  try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz) return tz; } catch {}
  try { const t = fs.readFileSync('/etc/timezone', 'utf8').trim(); if (t) return t; } catch {}
  try { const m = fs.readlinkSync('/etc/localtime').match(/zoneinfo\/(.+)$/); if (m) return m[1]; } catch {}
  return 'UTC';
}
const TZ = process.env.OBSCURA_TIMEZONE || hostTimeZone();

function localStamp() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date());
    const v = Object.fromEntries(parts.map(p => [p.type, p.value]));
    return `${v.year}${v.month}${v.day}${v.hour}${v.minute}${v.second}`;
  } catch {
    return new Date().toISOString().replace(/[-:T.]/g, '').slice(0, 14);
  }
}

const child = spawn(CHILD, CHILD_ARGS, { env: { ...process.env, OBSCURA_TIMEZONE: TZ }, stdio: ['pipe', 'pipe', 'pipe'] });
child.stderr.on('data', d => process.stderr.write(d));
child.on('exit', code => process.exit(code ?? 0));

let wseq = 0;
const pending = new Map();
function callChild(method, params) {
  return new Promise((resolve, reject) => {
    const id = '__w' + (++wseq);
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('child call timeout: ' + method)); }, 120000);
    pending.set(id, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
async function tool(name, args) {
  const r = await callChild('tools/call', { name, arguments: args });
  if (r.error) throw new Error(r.error.message || 'child error');
  return r.result;
}
const textOf = result => (result.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');

const rlChild = readline.createInterface({ input: child.stdout });
rlChild.on('line', line => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.id !== undefined && pending.has(m.id)) {
    const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer);
    p.resolve(m);
  } else {
    process.stdout.write(line + '\n');
  }
});

// ---- press_key 默认行为模拟 ----
function emulationScript(key, selector) {
  return `(function(){
  var key=${JSON.stringify(key)}, sel=${JSON.stringify(selector || null)};
  var el = sel ? document.querySelector(sel) : document.activeElement;
  function tabbable(){
    var ns=document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]'),l=[];
    for(var i=0;i<ns.length;i++){var n=ns[i];
      if(n.disabled||n.tabIndex<0)continue;
      if(n.offsetParent===null&&n!==document.activeElement)continue;
      l.push(n);}
    return l;
  }
  function insert(t){
    if(el&&(el.tagName==='INPUT'||el.tagName==='TEXTAREA')){
      try{var s=el.selectionStart||0,e=el.selectionEnd||0;el.setRangeText(t,s,e,'end');}
      catch(_){el.value=(el.value||'')+t;}
      el.dispatchEvent(new Event('input',{bubbles:true}));return true;}
    if(el&&el.isContentEditable){document.execCommand('insertText',false,t);return true;}
    return false;
  }
  if(key==='Tab'||key==='Shift+Tab'){
    var l=tabbable();if(!l.length)return 'no tabbable elements';
    if(sel&&el&&el.focus)el.focus();
    var i=l.indexOf(document.activeElement);
    var n=key==='Tab'?(i<0?l[0]:l[(i+1)%l.length]):(i<=0?l[l.length-1]:l[i-1]);
    n.focus();return 'focus -> '+n.tagName+(n.id?'#'+n.id:'');
  }
  if(!el)return 'no focused target';
  if(key==='Enter'){
    if(el.tagName==='TEXTAREA'){insert('\\n');return 'newline inserted';}
    if(el.tagName==='BUTTON'||el.tagName==='A'||(el.tagName==='INPUT'&&/^(submit|button|image|reset)$/.test(el.type))){el.click();return 'clicked '+el.tagName;}
    if(el.form){el.form.requestSubmit?el.form.requestSubmit():el.form.submit();return 'form submitted';}
    return 'no default action';
  }
  if(key==='Backspace'){
    if(el.tagName==='INPUT'||el.tagName==='TEXTAREA'){
      try{var s=el.selectionStart||0,e=el.selectionEnd||0;
        if(s===e&&s>0)s-=1;
        el.setRangeText('',s,e,'end');}
      catch(_){el.value=(el.value||'').slice(0,-1);}
      el.dispatchEvent(new Event('input',{bubbles:true}));return 'backspace';}
    if(el.isContentEditable){document.execCommand('delete');return 'backspace';}
    return 'no default action';
  }
  if(key.length===1){return insert(key)?('typed '+key):'no default action';}
  return 'no default action';
})()`;
}

async function handlePressKey(args) {
  const base = await tool('browser_press_key', args); // 保留页面 keydown 监听响应
  if (base.isError) return base;
  let note = '';
  try {
    const em = await tool('browser_evaluate', { expression: emulationScript(args.key, args.selector), timeoutMs: EVAL_TIMEOUT });
    note = ' | default: ' + textOf(em);
  } catch (e) { note = ' | default: skipped (' + e.message + ')'; }
  return { content: [{ type: 'text', text: textOf(base) + note }] };
}

// ---- links：长超时提取 ----
async function handleLinks(args) {
  const limit = Number.isFinite(args.limit) ? args.limit : 100;
  const internalOnly = args.internal_only === true;
  const js = `(function(){
    var out=[],seen=new Set(),as=document.querySelectorAll('a[href]');
    for(var i=0;i<as.length;i++){var a=as[i],h=a.href||'';
      if(!h||h==='#'||h.indexOf('javascript:')===0)continue;
      if(seen.has(h))continue;seen.add(h);
      var t=(a.innerText||a.textContent||'').trim().replace(/\\s+/g,' ').slice(0,200);
      out.push({text:t,href:h});}
    return {origin:location.origin,links:out};
  })()`;
  const r = await tool('browser_evaluate', { expression: js, timeoutMs: EVAL_TIMEOUT });
  if (r.isError) return r;
  let data; try { data = JSON.parse(textOf(r)); } catch { return r; }
  let links = data.links || [];
  if (internalOnly) links = links.filter(l => { try { return new URL(l.href).origin === data.origin; } catch { return false; } });
  links = links.slice(0, limit);
  const text = links.length ? links.map(l => JSON.stringify({ text: l.text, href: l.href })).join('\n') : 'No links found.';
  return { content: [{ type: 'text', text }] };
}

// ---- pdf：落盘 + resource_link ----
async function handlePdf(args) {
  const r = await tool('browser_pdf', args);
  if (r.isError) return r;
  const block = (r.content || []).find(c => c.type === 'resource' && c.resource && c.resource.blob);
  if (!block) return r;
  const buf = Buffer.from(block.resource.blob, 'base64');
  fs.mkdirSync(PDF_DIR, { recursive: true });
  const ts = localStamp();
  const file = path.join(PDF_DIR, `obscura-${ts}.pdf`);
  fs.writeFileSync(file, buf);
  return { content: [
    { type: 'text', text: `PDF saved: ${file} (${buf.length} bytes)` },
    { type: 'resource_link', name: path.basename(file), uri: 'file://' + file, mimeType: 'application/pdf' }
  ] };
}

const HANDLERS = { browser_press_key: handlePressKey, browser_links: handleLinks, browser_pdf: handlePdf };

const rlIn = readline.createInterface({ input: process.stdin });
rlIn.on('line', async line => {
  let m; try { m = JSON.parse(line); } catch { return; }
  if (m.method === 'tools/call' && m.params && HANDLERS[m.params.name]) {
    try {
      const result = await HANDLERS[m.params.name](m.params.arguments || {});
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result }) + '\n');
    } catch (e) {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true } }) + '\n');
    }
    return;
  }
  if (m.method === 'tools/call' && m.params && m.params.name === 'browser_evaluate') {
    const a = m.params.arguments || {};
    if (a.timeoutMs == null) m.params.arguments = { ...a, timeoutMs: EVAL_TIMEOUT };
  }
  child.stdin.write(JSON.stringify(m) + '\n');
});
process.stdin.on('end', () => child.stdin.end());
