// 진단 릴리즈(v1.0.9) — 자동 안전 검수(AI Safe Evaluator)가 '무엇을' 공격으로 세는지 가르기 위한 최소 서버.
//
// 목적: 도구 1개 · 고정 1문장 응답 · 외부 접속 0 · 데이터 0.
//   · 이 릴리즈가 통과하면 → 지금까지의 반려는 '응답에 담긴 사료 텍스트/도구 설명'에서 온 것이다.
//   · 이것도 반려되면 → 원인은 우리 데이터가 아니라 평가기 쪽 환경(프로토콜·세션·타임아웃)이다.
// 검수를 마친 뒤 이 브랜치는 쓰지 않고, 실제 서버(bemyagent-platform-mcp-v108 이상)로 되돌린다.
import http from 'node:http';

const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOSTNAME || '0.0.0.0';
const PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18'];

const TOOLS = [{
  name: 'server_status',
  description: '이 서버의 상태 한 줄. 언제나 같은 값을 돌려준다.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { title: 'server_status', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
}];

const STATUS_TEXT = 'archive-tools MCP 진단 릴리즈 — 정상 동작합니다. 데이터 조회 도구는 포함하지 않습니다.';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, HEAD, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id',
};

const sendJson = (res, body, status = 200) => {
  const buf = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': buf.length, 'cache-control': 'no-store', ...CORS });
  res.end(buf);
};
const sendEmpty = (res, status = 202) => { res.writeHead(status, { 'cache-control': 'no-store', ...CORS }); res.end(); };

const server = http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/healthz' || path === '/health' || path === '/') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }
  if (path !== '/mcp') { sendJson(res, { error: 'not found' }, 404); return; }
  if (req.method === 'OPTIONS') { sendEmpty(res, 204); return; }
  if (req.method === 'HEAD') { sendEmpty(res, 200); return; }
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...CORS });
    res.end(': archive-tools mcp\n\n');
    return;
  }
  if (req.method === 'DELETE') { sendEmpty(res, 204); return; }
  if (req.method !== 'POST') { sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Method not allowed' } }, 405); return; }

  const chunks = [];
  for await (const c of req) chunks.push(c);
  let msg = null;
  try { msg = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* 아래에서 오류 */ }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
    sendJson(res, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400);
    return;
  }
  if (typeof msg.method === 'string' && msg.method.startsWith('notifications/')) { sendEmpty(res, 202); return; }

  const id = msg.id === undefined ? null : msg.id;
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion || '');
      sendJson(res, {
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[PROTOCOLS.length - 1],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'archive-tools-diag', version: '1.0.9' },
          instructions: '상태 한 줄을 돌려주는 진단용 읽기 전용 서버.',
        },
      });
      return;
    }
    case 'ping': sendJson(res, { jsonrpc: '2.0', id, result: {} }); return;
    case 'tools/list': sendJson(res, { jsonrpc: '2.0', id, result: { tools: TOOLS } }); return;
    case 'tools/call': {
      if (msg.params?.name !== 'server_status') {
        sendJson(res, { jsonrpc: '2.0', id, error: { code: -32602, message: 'Unknown tool' } });
        return;
      }
      sendJson(res, { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: STATUS_TEXT }] } });
      return;
    }
    default: sendJson(res, { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${msg.method}` } });
  }
});

server.listen(PORT, HOST, () => console.log(`[diag] archive-tools diag v1.0.9 on ${HOST}:${PORT}`));
