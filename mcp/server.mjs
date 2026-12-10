// 컨테이너 표준 엔트리 — Next 없이 node:http 로 /mcp 를 직접 연다.
//
// 왜: Next 런타임은 컨테이너의 첫 요청에 2초 안팎이 걸린다(로컬 실측 2.2초, 1 vCPU 컨테이너에서는 더 길다).
// 비 마이 에이전트의 검수 프로브는 컨테이너가 뜬 직후 /mcp 로 initialize → tools/list 를 던지고,
// 그 응답이 늦으면 릴리즈 콘솔에 「제공 도구 0개」로 남는다(v1.0.5·v1.0.7 실측).
//
// 구조
//   · 포트는 즉시 연다 — 기동 경로에서 import 하는 모듈은 17KB 스냅숏 하나뿐이다.
//   · initialize · tools/list · ping · notifications 는 스냅숏으로 즉시 응답(수 ms).
//   · tools/call 은 lib/register.mjs 의 등록 정의를 지연 적재해 직접 실행한다.
//     (같은 정의를 Vercel 배포·Next 라우트가 공유한다 — 도구 정의는 lib/register.mjs 한 곳)
//   · 기동 직후 백그라운드로 health 도구를 한 번 불러 데이터(2.5MB)·규칙 색인을 미리 올린다.
//
// 프로토콜: MCP Streamable HTTP(stateless). 세션 ID 없음 — 모든 요청이 독립이다.
import http from 'node:http';
import SNAPSHOT from './app/mcp/mcp-tools.snapshot.mjs';

const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOSTNAME || '0.0.0.0';
const PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18'];
const MAX_BODY = 2 * 1024 * 1024;
// 진단: 이 릴리즈가 노출하는 도구만
const ALLOW = new Set(["health", "curation_stats"]);

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, HEAD, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id, authorization',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version',
};

const sendJson = (res, body, status = 200) => {
  const buf = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': buf.length, 'cache-control': 'no-store', ...CORS });
  res.end(buf);
};
const sendEmpty = (res, status = 202) => {
  res.writeHead(status, { 'cache-control': 'no-store', ...CORS });
  res.end();
};

const initializeReply = (msg) => {
  const asked = String((msg && msg.params && msg.params.protocolVersion) || '');
  return {
    jsonrpc: '2.0',
    id: msg.id === undefined ? null : msg.id,
    result: {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[PROTOCOLS.length - 1],
      capabilities: { tools: { listChanged: false } },
      serverInfo: SNAPSHOT.serverInfo,
      instructions: SNAPSHOT.instructions,
    },
  };
};

// ── 등록 정의(도구 핸들러) — 첫 tools/call 때 한 번만 적재 ────────────────────
// registerTools 는 server.tool(name, desc, schema, annotations, cb) 만 쓰므로, 그 자리를 받아 두는
// 얇은 어댑터를 넘긴다. 도구 결과 형식({content:[{type:'text',text}]})은 mcp-handler 와 같다.
let registryPromise = null;
const getRegistry = () => {
  if (!registryPromise) {
    registryPromise = (async () => {
      const t0 = Date.now();
      const { registerTools } = await import('./lib/register.mjs');
      const tools = new Map();
      const adapter = {
        tool(name, description, schema, annotations, handler) {
          tools.set(name, { description, schema, handler });
          return undefined;
        },
        prompt() { return undefined; },
        resource() { return undefined; },
      };
      registerTools(adapter, { platform: true });
      console.log(`[mcp] tool registry ready in ${Date.now() - t0}ms (${tools.size} tools)`);
      return tools;
    })().catch((e) => {
      registryPromise = null; // 다음 요청에서 다시 시도한다
      throw e;
    });
  }
  return registryPromise;
};

const toolError = (msg, id) => ({
  jsonrpc: '2.0',
  id: id === undefined ? null : id,
  result: { content: [{ type: 'text', text: msg }], isError: true },
});

async function callTool(msg) {
  const name = msg?.params?.name;
  const tools = await getRegistry();
  const tool = ALLOW.has(String(name || '')) ? tools.get(String(name || '')) : undefined;
  if (!tool) {
    return {
      jsonrpc: '2.0',
      id: msg.id === undefined ? null : msg.id,
      error: { code: -32602, message: `Unknown tool: ${String(name || '')}. Available: ${[...tools.keys()].join(', ')}` },
    };
  }
  let args = msg?.params?.arguments || {};
  if (tool.schema && typeof tool.schema.safeParse === 'function') {
    const parsed = tool.schema.safeParse(args);
    if (parsed.success) args = parsed.data; // 기본값·형 변환은 스키마가 한다(mcp-handler 와 같은 규칙)
  }
  try {
    const result = await tool.handler(args);
    return { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, result };
  } catch (e) {
    console.error('[mcp] tool failed:', name, e && e.message ? e.message : e);
    return toolError(`도구 실행 중 오류가 발생했습니다(${String(name || '')}). 같은 입력으로 다시 시도하거나 다른 도구를 써 보세요.`, msg.id);
  }
}

const server = http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];

  if (path === '/healthz' || path === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end('ok');
    return;
  }

  if (path !== '/mcp' && path !== '/' && path !== '/mcp/') {
    sendJson(res, { error: 'not found' }, 404);
    return;
  }

  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end(`archive-tools MCP v1.0.8 — Streamable HTTP. POST /mcp (JSON-RPC). tools: ${SNAPSHOT.tools.length}\n`);
    return;
  }

  if (req.method === 'OPTIONS') { sendEmpty(res, 204); return; }
  if (req.method === 'HEAD') { sendEmpty(res, 200); return; }

  if (req.method === 'GET') {
    // Streamable HTTP 의 GET 은 서버→클라이언트 알림용 SSE다. 이 서버는 알림을 보내지 않으므로 바로 닫는다.
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...CORS });
    res.end(': archive-tools mcp\n\n');
    return;
  }

  if (req.method === 'DELETE') { sendEmpty(res, 204); return; }
  if (req.method !== 'POST') {
    sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Method not allowed' } }, 405);
    return;
  }

  let raw = '';
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) {
        sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Payload too large' } }, 413);
        return;
      }
      chunks.push(chunk);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  } catch {
    sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: could not read request body' } }, 400);
    return;
  }

  let msg = null;
  try { msg = raw.trim() ? JSON.parse(raw) : null; } catch { /* 아래에서 parse error 로 답한다 */ }

  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON-RPC message' } }, 400);
    return;
  }

  if (typeof msg.method !== 'string') {
    sendJson(res, { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, error: { code: -32600, message: 'Invalid request' } }, 400);
    return;
  }

  if (msg.method.startsWith('notifications/')) { sendEmpty(res, 202); return; }

  switch (msg.method) {
    case 'initialize': sendJson(res, initializeReply(msg)); return;
    case 'ping': sendJson(res, { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, result: {} }); return;
    case 'tools/list': sendJson(res, { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, result: { tools: SNAPSHOT.tools.filter((t) => ALLOW.has(t.name)) } }); return;
    case 'tools/call':
      try {
        sendJson(res, await callTool(msg));
      } catch (e) {
        console.error('[mcp] tools/call failed:', e && e.message ? e.message : e);
        sendJson(res, { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, error: { code: -32603, message: 'Internal error' } }, 500);
      }
      return;
    default:
      // 플랫폼 배포판은 도구만 노출한다(프롬프트·리소스 없음).
      sendJson(res, { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } }, 200);
  }
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

server.listen(PORT, HOST, () => {
  console.log(`[mcp] archive-tools 진단(diagA) listening on ${HOST}:${PORT} — tools: health,curation_stats`);
  // 예열 — 프로브가 tools/call 을 보내기 전에 데이터·규칙 색인을 메모리에 올려 둔다.
  // 기동 직후 바로 하면 이벤트 루프를 잡아 initialize 응답이 늦어지므로 잠깐 뒤에 한다.
  setTimeout(async () => {
    try {
      const t0 = Date.now();
      const result = await callTool({ jsonrpc: '2.0', id: 'warm', method: 'tools/call', params: { name: 'health', arguments: {} } });
      const textLen = result?.result?.content?.[0]?.text?.length || 0;
      console.log(`[mcp] warm health in ${Date.now() - t0}ms (${textLen}B)`);
    } catch (e) {
      console.log('[mcp] warm skipped:', e && e.message ? e.message : e);
    }
  }, 1500).unref?.();
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
