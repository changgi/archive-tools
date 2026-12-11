// 카카오 콜백(callbackUrl) 전송 — 스킬 응답을 5초 안에 못 내면 카카오가 준 일회용 주소로 최종 응답을 POST한다.
// 응답 본문은 즉답과 같은 SkillResponse(version 2.0)다.

// 콜백 접수 응답 — 카카오 문서의 형식 그대로(template 은 넣지 않는다).
export const CALLBACK_ACK = Object.freeze({ version: '2.0', useCallback: true });

// 콜백 URL 은 카카오가 주는 일회용 주소다. 그대로 POST 하되, 우리 주소를 임의로 찌르는 통로가
// 되지 않도록 https · 공인 호스트만 허용한다(사설 주소·루프백 거부). 주소를 만들지 못하면 콜백하지 않는다.
export function isAllowedCallbackUrl(raw) {
  let u;
  try {
    u = new URL(String(raw || ''));
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  const h = u.hostname.toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
  if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0)/.test(h)) return false;
  const m = h.match(/^172\.(\d{1,2})\./);
  if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return false;
  if (h === '::1' || h.startsWith('[')) return false;
  return true;
}

// 최종 응답을 callbackUrl 로 보낸다(5분·1회용). 실패는 로그만 남긴다 — 사용자에겐 이미 대기 말풍선이 있다.
export async function postCallback(url, body, callbackToken = '') {
  const headers = { 'Content-Type': 'application/json;charset=UTF-8' };
  if (callbackToken) {
    // 카카오가 스킬 요청 헤더로 콜백 토큰을 주는 경우 그대로 되돌려 준다(주소에 토큰이 박힌 경우엔 없어도 된다).
    headers['X-Bot-Callback-Token'] = callbackToken;
    headers['X-Kakao-Callback-Token'] = callbackToken;
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  });
  const text = await res.text().catch(() => '');
  if (!res.ok) console.error(`[kakao] callback ${res.status}: ${text.slice(0, 200)}`);
  else console.log(`[kakao] callback ok ${res.status}`);
  return { ok: res.ok, status: res.status, body: text.slice(0, 300) };
}
