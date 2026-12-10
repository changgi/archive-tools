// /mcp — 비 마이 에이전트 플랫폼 「MCP Server 배포」(컨테이너)용 엔드포인트.
//
// 플랫폼 검수(및 이후 Agent 실행)는 컨테이너가 뜬 직후 /mcp 로 initialize → tools/list 를 던진다.
// v1.0.7까지는 이 첫 요청이 무거운 모듈(데이터 2.5MB 파싱 · 규칙 2,000줄) 적재를 함께 하느라
// 첫 응답이 2초 안팎 걸렸고, v1.0.5·v1.0.7 릴리즈는 콘솔에 「제공 도구 0개」로 잡혔다(프로브 실패 추정).
//
// 그래서 v1.0.8부터는 프로토콜의 앞단(initialize · tools/list · ping · notifications)을
// 빌드 시점에 고정한 스냅숏으로 즉시 응답하고, 실제 데이터가 필요한 tools/call 만
// 무거운 핸들러를 지연 적재(await import)한다.
//   · 스냅숏 = 실제 핸들러가 돌려주는 tools/list 응답을 그대로 저장한 것(scripts/tools-snapshot.mjs)
//   · 스냅숏과 실제 핸들러가 어긋나면 scripts/check-tools-snapshot.mjs 가 실패한다(드리프트 차단)
//   · 데이터 서술은 핸들러 한 곳에만 있다 — 여기에는 도구 정의를 새로 쓰지 않는다.
// Vercel 배포(/api/mcp)는 이 파일과 무관하다(MCP_PLATFORM 이 없으면 이 라우트를 쓰지 않는다).
import SNAPSHOT from './mcp-tools.snapshot.mjs';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// 스냅숏을 끄고 실제 핸들러로만 응답한다(스냅숏 생성·대조용) — MCP_FASTPATH=0
const FAST = process.env.MCP_FASTPATH !== '0';
const PROTOCOLS = ['2024-11-05', '2025-03-26', '2025-06-18'];

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, HEAD, OPTIONS',
  'access-control-allow-headers': 'content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id, authorization',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS },
});

const empty = (status = 202) => new Response(null, { status, headers: { 'cache-control': 'no-store', ...CORS } });

const heavy = () => import('../api/[transport]/route.js');

const initialize = (msg) => {
  const asked = String((msg && msg.params && msg.params.protocolVersion) || '');
  return {
    jsonrpc: '2.0',
    id: msg.id === undefined ? null : msg.id,
    result: {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[PROTOCOLS.length - 1],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SNAPSHOT.serverInfo.name, version: SNAPSHOT.serverInfo.version },
      instructions: SNAPSHOT.instructions,
    },
  };
};

// 한 요청을 프로토콜 앞단에서 바로 처리할 수 있으면 응답을, 아니면 null 을 준다.
function fastAnswer(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return null;
  switch (msg.method) {
    case 'initialize': return initialize(msg);
    case 'ping': return { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, result: {} };
    case 'tools/list': return { jsonrpc: '2.0', id: msg.id === undefined ? null : msg.id, result: { tools: SNAPSHOT.tools } };
    default: return null;
  }
}

export async function POST(req) {
  const raw = await req.text();
  if (FAST) {
    let msg = null;
    try { msg = JSON.parse(raw); } catch { /* 파싱 실패는 아래에서 핸들러에 맡긴다 */ }
    if (msg && typeof msg === 'object' && !Array.isArray(msg)
      && typeof msg.method === 'string' && msg.method.startsWith('notifications/')) {
      return empty(202); // notifications/initialized 등 — 본문 응답 없음
    }
    const answer = fastAnswer(msg);
    if (answer) return json(answer);
  }
  const mod = await heavy();
  return mod.POST(new Request(req.url, { method: 'POST', headers: req.headers, body: raw }));
}

// MCP Streamable HTTP 규격의 GET 은 서버→클라이언트 알림용 SSE 스트림이다.
// 이 서버는 알림을 보내지 않으므로 연결을 열어 두었다가 바로 닫는다(프로브가 GET 으로 상태를 볼 때 200).
export async function GET() {
  return new Response(': archive-tools mcp\n\n', {
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...CORS },
  });
}

export async function HEAD() {
  return new Response(null, { status: 200, headers: { 'cache-control': 'no-store', ...CORS } });
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS, 'access-control-max-age': '86400' },
  });
}

export async function DELETE(req) {
  if (FAST) return empty(204); // stateless — 세션 종료 요청은 그냥 받아 준다
  const mod = await heavy();
  return mod.DELETE(new Request(req.url, { method: 'DELETE', headers: req.headers }));
}
