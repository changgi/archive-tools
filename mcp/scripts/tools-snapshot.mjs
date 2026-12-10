// tools/list · initialize 스냅숏 생성/대조.
//   node scripts/tools-snapshot.mjs --write 8123   # 실행 중인 서버(MCP_FASTPATH=0)에서 받아 파일로 저장
//   node scripts/tools-snapshot.mjs --check 8123   # 저장된 스냅숏과 실제 응답이 같은지 확인(다르면 exit 1)
// 서버는 MCP_PLATFORM=1 MCP_FASTPATH=0 으로 떠 있어야 한다(무거운 핸들러가 직접 응답하는 상태).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'app/mcp/mcp-tools.snapshot.mjs');
const mode = process.argv[2] || '--check';
const port = process.argv[3] || '8123';
const URL_ = `http://127.0.0.1:${port}/mcp`;
const HDR = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };

async function rpc(payload) {
  const res = await fetch(URL_, { method: 'POST', headers: HDR, body: JSON.stringify(payload) });
  const raw = await res.text();
  for (const line of raw.split('\n')) if (line.startsWith('data: ')) return JSON.parse(line.slice(6));
  return JSON.parse(raw);
}

const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'snapshot', version: '1' } } });
const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
const tools = list?.result?.tools;
if (!Array.isArray(tools) || tools.length === 0) {
  console.error('tools/list 가 비었다 — 서버 상태를 확인하세요', JSON.stringify(list).slice(0, 300));
  process.exit(2);
}
const snap = {
  serverInfo: init?.result?.serverInfo || { name: 'archive-tools', version: '1.0.8' },
  instructions: init?.result?.instructions || '',
  tools,
};

if (mode === '--write') {
  const body = '// app/mcp/mcp-tools.snapshot.mjs — tools/list · initialize 응답의 빌드 시점 고정본.\n'
    + '// (2026-12-10 v1.0.8) 플랫폼 프로브가 컨테이너 직후 tools/list 를 던질 때 데이터 2.5MB 적재를\n'
    + '// 기다리지 않도록, 실제 핸들러가 돌려주는 값을 그대로 저장해 둔다.\n'
    + '// 이 파일은 손으로 쓰지 않는다 — `node scripts/tools-snapshot.mjs --write <포트>` 로 생성하고\n'
    + '// `--check` 로 실제 핸들러와 같은지 대조한다(다르면 exit 1).\n'
    + `export default ${JSON.stringify(snap, null, 2)};\n`;
  fs.writeFileSync(OUT, body);
  console.log(`wrote ${path.relative(ROOT, OUT)} — tools ${tools.length} · instructions ${snap.instructions.length}자`);
  process.exit(0);
}

const { default: saved } = await import(`${OUT}?v=${Date.now()}`);
const a = JSON.stringify({ tools: saved.tools, instructions: saved.instructions });
const b = JSON.stringify({ tools, instructions: snap.instructions });
if (a !== b) {
  const names = (x) => (x?.tools || []).map((t) => t.name).join(',');
  console.error('MISMATCH — 스냅숏과 실제 tools/list 가 다릅니다');
  console.error('  snapshot:', names(saved), '| live:', names(snap));
  const sa = new Map((saved.tools || []).map((t) => [t.name, JSON.stringify(t)]));
  for (const t of tools) if (sa.get(t.name) !== JSON.stringify(t)) console.error('  differs:', t.name);
  process.exit(1);
}
console.log(`OK — snapshot matches live tools/list (${tools.length} tools, instructions ${snap.instructions.length}자)`);
