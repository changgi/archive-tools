#!/usr/bin/env node
// tools/list 스냅숏 생성 — 서버를 띄우지 않고 **핸들러를 직접 불러** 만든다.
//
//   node scripts/tools-snapshot-handler.mjs --write    # app/mcp/mcp-tools.snapshot.mjs 갱신
//   node scripts/tools-snapshot-handler.mjs --print     # 화면에만 출력
//
// 왜 필요한가: server.mjs 는 tools/list 를 스냅숏으로 즉시 응답한다(플랫폼 프로브가 컨테이너 직후
// 던지는 첫 요청을 2초 안에 받기 위해서). 그래서 스냅숏을 만드는 시점에는 "스냅숏을 쓰지 않는"
// 경로가 필요하다 — 이 스크립트는 라우트 핸들러를 MCP_PLATFORM=1 로 직접 적재해 registry 를 읽는다.
// (기존 scripts/tools-snapshot.mjs 는 Next 개발 서버를 MCP_FASTPATH=0 으로 띄워 대조·생성한다.)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'app/mcp/mcp-tools.snapshot.mjs');
const mode = process.argv[2] || '--write';

process.env.MCP_PLATFORM = '1'; // 이 라우트가 플랫폼 판(10도구 + 계층 3도구)을 등록하도록
const ROUTE = path.join(ROOT, 'app', 'api', '[transport]', 'route.js');
const route = await import(pathToFileURL(ROUTE).href);

const rpc = async (body) => {
  const res = await route.POST(new Request('http://127.0.0.1/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify(body),
  }));
  const raw = await res.text();
  for (const line of raw.split('\n')) if (line.startsWith('data: ')) return JSON.parse(line.slice(6));
  return JSON.parse(raw);
};

const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'snapshot-handler', version: '1' } } });
const list = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
const tools = list?.result?.tools;
if (!Array.isArray(tools) || !tools.length) {
  console.error('tools/list 가 비었습니다:', JSON.stringify(list).slice(0, 300));
  process.exit(2);
}
const snap = {
  serverInfo: init?.result?.serverInfo || { name: 'archive-tools', version: '1.3.1' },
  instructions: init?.result?.instructions || '',
  tools,
};
if (mode === '--print') {
  console.log(JSON.stringify(snap, null, 2).slice(0, 2000));
  console.log(`… tools ${tools.length}종`);
  process.exit(0);
}
const body = '// app/mcp/mcp-tools.snapshot.mjs — tools/list · initialize 응답의 빌드 시점 고정본.\n'
  + `// (2026-12-10 v1.3.1) 플랫폼 프로브가 컨테이너 직후 tools/list 를 던질 때 데이터 2.5MB 적재를\n`
  + '// 기다리지 않도록, 실제 핸들러가 돌려주는 값을 그대로 저장해 둔다.\n'
  + '// 이 파일은 손으로 쓰지 않는다 — `node scripts/tools-snapshot-handler.mjs --write` 로 생성하고\n'
  + '// `node scripts/tools-snapshot.mjs --check <포트>` 로 실제 핸들러와 같은지 대조한다.\n'
  + `export default ${JSON.stringify(snap, null, 2)};\n`;
fs.writeFileSync(OUT, body);
console.log(`wrote ${path.relative(ROOT, OUT)} — tools ${tools.length}종 · instructions ${snap.instructions.length}자`);
process.exit(0); // mcp-handler 가 남기는 타이머를 기다리지 않는다(생성 스크립트)
