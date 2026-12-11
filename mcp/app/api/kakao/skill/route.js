// 카카오 i 오픈빌더 스킬 서버 — POST /api/kakao/skill  (봇: archive100 · 폴백 블록 연결)
//
// 오픈빌더 관리자센터 > 스킬 > 스킬 등록 에 아래 주소를 그대로 넣는다(인증 없음·읽기 전용).
//   https://archive-tools.archives.ai.kr/api/kakao/skill
// GET 은 헬스체크(200 JSON) — '스킬 테스트'와 운영 점검이 같은 주소를 쓴다.
//
// 페이로드 계약(폴백 블록)
//   · 질문 텍스트는 userRequest.utterance 하나로만 온다(폴백 블록은 파라미터가 비어 있다).
//   · userRequest.user.id 는 채널 친구별 고정 ID — 받기만 하고 저장·기록하지 않는다.
//   · 콜백이 켜진 블록이면 userRequest.callbackUrl(5분·1회용)이 함께 온다.
//
// 응답 계약
//   · Content-Type: application/json;charset=UTF-8
//   · {"version":"2.0","template":{"outputs":[…],"quickReplies":[…]}} — outputs 1~3 · quickReplies ≤10 · simpleText ≤1,000자
//   · 3.8초를 넘길 것 같으면 {"version":"2.0","useCallback":true} 로 먼저 답하고, 최종 응답은 callbackUrl 로 POST한다.
//
// 5초 한도 대비
//   · 외부 사이트를 실시간으로 부르지 않는다 — 데이터셋(2.4MB)과 빈칸 엔진은 메모리 안에서만 돈다(콜드 스타트 포함 0.4초 이내).
//   · routeKakao 에 3.5초 예산(budgetMs)을 주고, 예산을 넘기면 그 자리에서 멈춘다.
//   · 실제 답을 3.8초 안에 못 내면 콜백 경로로 넘긴다(아래). 콜백이 없으면 즉답 폴백 문구.
// 기존 MCP(/api/mcp · app/api/[transport]/route.js)와는 별도 경로라 서로 영향을 주지 않는다.
import { after } from 'next/server';
import { routeKakao, healthResponse } from '../../../../lib/kakao.js';
import { CALLBACK_ACK, isAllowedCallbackUrl, postCallback } from '../../../../lib/kakao-callback.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic'; // 데이터셋 응답은 캐시하지 않는다(지문으로 재현은 보장)
export const preferredRegion = 'icn1';
export const maxDuration = 30;

const BUDGET_MS = 3500; // 답을 만드는 데 쓰는 예산
// 이 시간을 넘기면 콜백 경로(카카오 스킬 한도 5초). 점검할 때만 env 로 낮춘다(운영 기본 3800ms).
const CALLBACK_AFTER_MS = (() => {
  const n = Number(process.env.KAKAO_CALLBACK_AFTER_MS);
  return Number.isFinite(n) && n >= 0 ? n : 3800;
})();
const CALLBACK_BUDGET_MS = 25000; // 콜백 재계산 예산(maxDuration 30초 안)
const MAX_BODY = 40000; // 스킬 payload 는 보통 1~2KB. 비정상 큰 본문은 받지 않는다.

const HEADERS = {
  'Content-Type': 'application/json;charset=UTF-8',
  'Cache-Control': 'no-store, max-age=0',
  // 오픈빌더는 서버↔서버라 CORS가 필요 없지만, 브라우저에서 시험 호출할 때를 위해 열어 둔다
  // (읽기 전용·무인증·개인정보 없는 공개 데이터 — 쿠키·자격증명은 쓰지 않는다).
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, X-Kakao-Callback-Token',
  'X-Content-Type-Options': 'nosniff',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

// 어떤 경우에도 카카오가 오류 없이 그릴 수 있는 응답(version 2.0 · outputs 1개 이상)
const fallback = (text) => ({
  version: '2.0',
  template: {
    outputs: [{ simpleText: { text } }],
    quickReplies: [
      { label: '도움말', action: 'message', messageText: '도움말' },
      { label: '오늘의 고문서', action: 'message', messageText: '오늘의 고문서' },
      { label: '빈칸 추정 예시', action: 'message', messageText: '빈칸 추정 예시' },
    ],
  },
});

export async function POST(req) {
  const t0 = Date.now();
  let payload = {};
  try {
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json(fallback('요청이 너무 큽니다. 한두 낱말로 다시 물어봐 주세요.'));
    if (raw.trim()) payload = JSON.parse(raw);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return json(fallback('요청 형식을 읽지 못했습니다. 낱말 하나로 다시 물어봐 주세요.'));
    }
  } catch {
    return json(fallback('요청 본문을 JSON으로 읽지 못했습니다. 낱말 하나로 다시 물어봐 주세요.'));
  }

  const userRequest = payload.userRequest || {};
  const callbackUrl = String(userRequest.callbackUrl || '');
  const callbackToken = req.headers.get('x-kakao-callback-token') || req.headers.get('x-bot-callback-token') || '';
  const canCallback = isAllowedCallbackUrl(callbackUrl);

  let out = null;
  try {
    out = await routeKakao(payload, { budgetMs: BUDGET_MS });
  } catch (e) {
    console.error(`[kakao] unhandled: ${(e && e.message) || 'unknown'}`);
  }
  const elapsed = Date.now() - t0;

  // 콜백 경로 — 예산을 넘겼거나 3.8초를 넘길 때. 대기 말풍선은 블록에 이미 설정돼 있다.
  if (canCallback && (!out || out.intent === 'timeout' || elapsed >= CALLBACK_AFTER_MS)) {
    const task = async () => {
      try {
        const final = await routeKakao(payload, { budgetMs: CALLBACK_BUDGET_MS });
        const body = final && final.response ? final.response : fallback('지금은 답을 만들지 못했습니다. 다시 물어봐 주세요.');
        await postCallback(callbackUrl, body, callbackToken);
        console.log(`[kakao] callback done ${final && final.intent} ${Date.now() - t0}ms`);
      } catch (e) {
        console.error(`[kakao] callback failed: ${(e && e.message) || 'unknown'}`);
      }
    };
    try {
      if (typeof after === 'function') after(task);
      else void task(); // after() 가 없는 환경(로컬 node 실행 등) — 응답 뒤에도 계속 돈다
    } catch {
      void task();
    }
    return json(CALLBACK_ACK);
  }

  if (!out) return json(fallback('답을 만드는 데 시간이 조금 걸립니다. 같은 말을 한 번 더 보내 주세요.'));
  if (out.intent === 'timeout') {
    // 콜백이 없는 호출(스킬 테스트·curl) — 즉답 폴백
    return json(fallback('첫 질문이라 준비가 조금 걸립니다. 같은 말을 한 번 더 보내 주시면 바로 답합니다.'));
  }
  if (out.intent === 'error') console.error(`[kakao] route error: ${out.error || 'unknown'} (${elapsed}ms)`);
  else if (elapsed > 1500) console.log(`[kakao] slow ${out.intent} ${elapsed}ms`);
  return json(out.response);
}

export async function GET() {
  return json({
    ...healthResponse(),
    callback: { supported: true, enableBy: '오픈빌더 블록 > 더보기 > Callback 설정', thresholdMs: CALLBACK_AFTER_MS },
  });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: HEADERS });
}
