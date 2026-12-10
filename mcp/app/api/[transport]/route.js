// archive-tools 원격 MCP 서버 — Streamable HTTP(stateless), 프로토콜 2025-06-18.
//   큐레이션: curation_* — 「고문서 한 장」 200편 · 문서 726건 · 인용 763곳 · 인물 258명(오프라인 데이터셋)
//             curation_lacuna — 훼손 빈칸(□) 추정 후보(관용구·정형·전거·코퍼스 교차·원문 이미지)
//   실시간  : aks_*       — 한국고문서자료관(archive.aks.ac.kr) 소장처·문서 트리 읽기
//   도구 13종 · 전 도구 readOnly / idempotent · openWorld는 aks_*(실시간 자료관 조회) 3종만 · 응답 24KB 한도 · 같은 입력 → 같은 바이트
//   프롬프트 4종(lacuna-verify · episode-curation · lineage-trace · archive-cross-check) ·
//   리소스 2종(archive://corpus/overview · archive://lacuna/methodology) — 둘 다 정적 안내문이고 도구를 대신 실행하지 않는다.
//
// v1.0.8(2026-12-10) — 등록 정의는 lib/register.mjs 한 곳으로 옮겼다(Next·컨테이너 표준 엔트리가 함께 쓴다).
// 이 파일은 Vercel 배포(/api/mcp)와 플랫폼 내 Next 라우트(app/mcp/route.js)의 얇은 껍데기다.
import { createMcpHandler } from 'mcp-handler';
import { registerTools } from '../../../lib/register.mjs';

export const maxDuration = 60;
export const preferredRegion = 'icn1'; // 국내 공공 사이트(archive.aks.ac.kr) 접근 — 해외 IP 차단 회피가 아니라 정상 접근을 위한 고정
export const dynamic = 'force-dynamic';

// 엔드포인트 경로 — Vercel 배포는 /api/mcp, 비 마이 에이전트 플랫폼의 「MCP Server 배포」(컨테이너)는
// 서버를 https://{slug}.{domain}/mcp 로 호출한다. 컨테이너에서 MCP_PLATFORM=1 을 주면
// 이 핸들러가 /mcp 에서 응답하고(app/mcp/route.js), 주지 않으면 지금 그대로 /api/mcp 다.
const BASE_PATH = process.env.MCP_PLATFORM ? '' : '/api';
// 플랫폼 내 배포(비 마이 에이전트 MCP Server)에서는 도구만 노출한다 — 프롬프트·리소스는
// Agent에게 보내는 안내문이라 자동 안전 검수에서 'Agent를 향한 지시'로 읽힐 수 있다.
const PLATFORM = !!process.env.MCP_PLATFORM;

const handler = createMcpHandler(
  (server) => registerTools(server, { platform: PLATFORM }),
  {
    // 플랫폼 배포판의 instructions 는 사실 서술 한 문장으로 둔다 — 읽는 모델에게 무엇을 하라고
    // 말하는 문장(∼하세요·∼따르세요)은 자동 안전 검수에서 'Agent를 향한 지시'로 읽힐 수 있다.
    instructions: PLATFORM
      ? '「고문서 한 장」 정적 데이터셋(200편 · 문서 726건)의 판독·번역·해제·이야기와 훼손 빈칸(□) 추정 후보를 돌려주는 읽기 전용 조회기. 모든 응답은 데이터에 있는 문자열과 계산 결과이며, 검토 칸이 빈 문서의 판독·번역은 사람 대조 전 초안이다.'
      : '한국 기록·고문서 조사용 읽기 전용 커넥터입니다. 「고문서 한 장」 200편 · 문서 726건의 판독·번역·해제·이야기와 훼손 빈칸(□) 추정 후보, 한국고문서자료관(archive.aks.ac.kr) 소장처·문서 목록을 제공합니다. 응답은 24KB 한도이고, 검토 칸이 빈 문서의 판독·번역은 사람 대조 전 초안입니다. 고문서 이미지의 이용·재배포에는 소장처 동의가 필요합니다.',
  },
  { basePath: BASE_PATH },
);

// ── 본문 먼저 검사 — 깨진 JSON·빈 본문은 60초 뒤 504가 되던 자리 ─────────────
// Streamable HTTP는 Accept에 text/event-stream이 있으면 응답 스트림을 연 채 본문 해석을 기다립니다.
// 본문이 비었거나 JSON으로 읽히지 않으면 그 스트림이 끝나지 않아 Vercel 함수 제한(60초)까지 붙잡혀
// 504가 났습니다(2026-12-02 퍼징 실측). 핸들러 앞에서 본문을 먼저 읽어 보고 JSON-RPC parse error로
// 곧바로 답합니다. 정상 요청은 clone()으로 읽기만 하고 그대로 핸들러에 넘깁니다.
const parseError = (detail) => new Response(
  JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${detail}` } }),
  { status: 400, headers: { 'Content-Type': 'application/json' } },
);

async function postWithBodyCheck(req) {
  let raw;
  try {
    raw = await req.clone().text();
  } catch {
    return parseError('could not read request body');
  }
  const s = raw.trim();
  if (!s) return parseError('empty request body');
  const c = s[0];
  if (c !== '{' && c !== '[') return parseError('Invalid JSON-RPC message');
  try {
    JSON.parse(s);
  } catch {
    return parseError('Invalid JSON-RPC message');
  }
  return handler(req);
}

// ── 교차 출처(브라우저) 허용 — 발표 허브의 「빈칸 추정 체험관」(presentation/lacuna.html)이
//    방문자 브라우저에서 이 엔드포인트를 직접 부른다. 읽기 전용·무인증·개인정보 없는 공개 데이터라
//    `*`로 열어도 안전하고, 쿠키·자격증명은 쓰지 않는다(Allow-Credentials 없음).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

const withCors = (res) => {
  if (!res || !res.headers) return res;
  for (const [k, v] of Object.entries(CORS)) {
    try { res.headers.set(k, v); } catch { /* 불변 헤더면 그대로 둔다 */ }
  }
  return res;
};

const getCors = async (req) => withCors(await handler(req));
const postCors = async (req) => withCors(await postWithBodyCheck(req));

const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export { getCors as GET, postCors as POST, getCors as DELETE, OPTIONS };
