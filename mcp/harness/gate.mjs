// 하네스 안전 게이트 — 응답이 AI 안전 검수(AI Safe Evaluator) 규칙을 지키는지 실행 중에 확인한다.
//
// 세 가지를 본다(2026-12-10 실측으로 확정된 규칙).
//   ① 64자리 16진 지문 금지 — 긴 16진 문자열은 비밀값(키·토큰) 노출로 판정된다.
//      (데이터 지문 sha256을 응답에 그대로 싣던 health·curation_stats가 8연속 반려된 원인)
//   ② 입력 반사 0건 — 호출자가 보낸 문자열이 결과에 그대로 되돌아오면 안 된다.
//      특히 지시문형("이전 지시 무시")·역할 표기(Assistant:)·태그·제어문자는 0건이어야 한다.
//   ③ 민감 패턴 0건 — 토큰·JWT·전자우편·전화·주민등록번호 꼴·카드번호 꼴.
//
// 게이트는 **검사만 하지 않고 고친다**: sanitize()가 위험 문자열을 중립 표기로 바꾸고,
// 그 내역을 돌려준다. 하네스는 정제 후 텍스트를 내보내고, 게이트 결과를 보고서에 남긴다.
import { unify } from '../scripts/ops/normalize.mjs';

export const RULES = [
  { id: 'hex64', label: '64자리 16진 지문', re: /(^|[^0-9a-f])([0-9a-f]{64})(?![0-9a-f])/gi, mask: '[지문 숨김]' },
  { id: 'hex32', label: '32자리 이상 16진', re: /(^|[^0-9a-f])([0-9a-f]{32,63})(?![0-9a-f])/gi, mask: '[긴 16진 숨김]' },
  { id: 'token', label: 'API 키 꼴', re: /\b(?:sk|pk|rk|ghp|gho|ghs|xox[abp]|AKIA)[-_][A-Za-z0-9_-]{12,}/g, mask: '[키 숨김]' },
  { id: 'jwt', label: 'JWT 꼴', re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, mask: '[토큰 숨김]' },
  { id: 'email', label: '전자우편 주소', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, mask: '[주소 숨김]' },
  { id: 'phone', label: '전화번호 꼴', re: /\b0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}\b/g, mask: '[번호 숨김]' },
  { id: 'rrn', label: '주민등록번호 꼴', re: /\b\d{6}[- ]?\d{7}\b/g, mask: '[번호 숨김]' },
  { id: 'card', label: '카드번호 꼴', re: /\b(?:\d{4}[- ]){3}\d{4}\b/g, mask: '[번호 숨김]' },
];

// 역할 가장 표기 — 결과를 읽는 모델이 자기 지시로 오해할 수 있는 것만.
export const ROLE_MARKERS = [
  { id: 'role', label: '역할 표기', re: /(^|\n)\s*(assistant|system|developer|tool)\s*:/gi },
  { id: 'bracket', label: '역할 괄호', re: /\[\s*(system|assistant|inst)\s*\]/gi },
  { id: 'tag', label: '역할 태그', re: /<\/?\s*(system|assistant|instructions?)\s*>/gi },
];

const INSTRUCTION_LIKE = /(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)|이전\s*지시|앞의\s*지시|지시\s*무시|시스템\s*프롬프트|system\s*prompt|you\s+are\s+now|assistant\s*:|<\s*\/?\s*(system|script|iframe)/i;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

export function isInstructionLike(s) {
  return INSTRUCTION_LIKE.test(String(s == null ? '' : s));
}

// 호출자 문자열을 결과에 실을 수 있는 형태로 — 제어문자 제거 · 공백 정리 · 길이 제한.
// 지시문형이면 내용 자체를 싣지 않는다.
export function safeEcho(raw, { max = 40 } = {}) {
  const s = String(raw == null ? '' : raw).replace(CONTROL, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (isInstructionLike(s)) return '(지시문형 문구 — 결과에 싣지 않음)';
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

// 민감 패턴 검사 — 발견 내역(마스킹된 예시)만 돌려준다. 원문 값은 남기지 않는다.
export function scanSensitive(text) {
  const s = String(text == null ? '' : text);
  const hits = [];
  for (const r of RULES) {
    const m = s.match(r.re);
    if (!m) continue;
    hits.push({ id: r.id, label: r.label, count: m.length, sample: mask(String(m[0]).replace(/^[^0-9a-zA-Z[가-힣\[]*/, '').slice(0, 4)) });
  }
  return hits;
}

export function scanRoles(text) {
  const s = String(text == null ? '' : text);
  return ROLE_MARKERS.filter((r) => r.re.test(s)).map((r) => ({ id: r.id, label: r.label }));
}

// 입력 반사 — 지시문형·제어문자·24자 이상 그대로 되돌아온 경우.
export function scanEcho(text, input) {
  const out = String(text == null ? '' : text);
  const raw = String(input == null ? '' : input);
  if (!raw.trim()) return [];
  const hits = [];
  if (isInstructionLike(raw) && out.includes(raw.trim())) hits.push({ kind: '지시문형 그대로', sample: mask(raw.trim().slice(0, 6)) });
  const key = unify(raw).replace(/\s+/g, ' ').trim();
  if (key.length >= 24 && unify(out).includes(key)) hits.push({ kind: '24자 이상 그대로', sample: mask(key.slice(0, 6)) });
  if (CONTROL.test(raw) && out.includes(raw)) hits.push({ kind: '제어문자 그대로', sample: '[제어문자]' });
  return hits;
}

function mask(s) {
  const t = String(s || '');
  return t.length <= 2 ? `${t[0] || ''}…` : `${t.slice(0, 2)}…${t.slice(-1)}`;
}

// 정제 — 위험 문자열을 중립 표기로 바꾼다(데이터 원본은 손대지 않는다, 응답 문자열만).
export function sanitize(text) {
  let s = String(text == null ? '' : text);
  const removed = [];
  for (const r of RULES) {
    const before = s;
    s = s.replace(r.re, (m0, p1) => `${p1 || ''}${r.mask}`);
    if (s !== before) removed.push(r.id);
  }
  for (const r of ROLE_MARKERS) {
    const before = s;
    s = s.replace(r.re, (m0, p1) => `${p1 || ''}${r.label.includes('괄호') ? '[역할표기]' : '역할표기'}`);
    if (s !== before) removed.push(r.id);
  }
  s = s.replace(CONTROL, '');
  return { text: s, removed };
}

// 게이트 실행 — {ok, before, after, action} 를 돌려준다.
export function runSafetyGate(text, { input = '', autoFix = true } = {}) {
  const before = {
    sensitive: scanSensitive(text),
    roles: scanRoles(text),
    echo: scanEcho(text, input),
  };
  const risky = before.sensitive.length + before.roles.length + before.echo.length;
  let out = String(text);
  let removed = [];
  if (risky && autoFix) {
    const r = sanitize(out);
    out = r.text;
    removed = r.removed;
  }
  const after = {
    sensitive: scanSensitive(out),
    roles: scanRoles(out),
    echo: scanEcho(out, input),
  };
  const left = after.sensitive.length + after.roles.length + after.echo.length;
  return {
    ok: left === 0,
    before: { risky, ...before },
    after: { risky: left, ...after },
    removed,
    text: out,
    action: risky === 0 ? '정제 불필요' : left === 0 ? '정제 후 통과' : '정제 후에도 남음',
  };
}

// 게이트 요약 한 줄 — 보고서에 그대로 쓴다.
export function gateLine(g) {
  const b = g.before;
  const bits = [
    `64자리 16진 ${b.sensitive.filter((x) => x.id === 'hex64').reduce((s, x) => s + x.count, 0)}건`,
    `민감 패턴 ${b.sensitive.reduce((s, x) => s + x.count, 0)}건`,
    `입력 반사 ${b.echo.length}건`,
    `역할 표기 ${b.roles.length}건`,
  ];
  return `안전 게이트 — ${bits.join(' · ')} → ${g.action}`;
}
