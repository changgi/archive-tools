// 응답 조립 공통 — 24KB 한도(카카오·PlayMCP 제약) 안에서 항상 유효한 텍스트를 돌려준다.
export const LIMIT_B = 23800;

export const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: false });

export const text = (s) => ({ content: [{ type: 'text', text: s }] });

export function byteLen(s) {
  return enc.encode(s).length;
}

// UTF-8 경계에서 자른다(깨진 글자 없음). 자른 사실은 호출부가 문장으로 알린다.
export function cut(s, maxBytes) {
  const str = String(s == null ? '' : s);
  const b = enc.encode(str);
  if (b.length <= maxBytes) return str;
  const head = dec.decode(b.slice(0, Math.max(0, maxBytes - 3)));
  return head.replace(/\uFFFD+$/, '').replace(/[\uD800-\uDBFF]$/, '');
}

export function clamp(res) {
  for (const c of (res && res.content) || []) {
    if (c.type !== 'text' || typeof c.text !== 'string') continue;
    if (byteLen(c.text) <= LIMIT_B) continue;
    c.text = cut(c.text, LIMIT_B - 220)
      + `\n\n…[응답 ${byteLen(c.text)}B → 24KB 한도로 잘림 — limit·max_chars를 줄이거나 part 단위로 나눈 응답이 필요합니다]`;
  }
  return res;
}

// ── 외부 텍스트 정제 ────────────────────────────────────────────────────
// 도구 응답에는 호출자가 보낸 값(검색어·id)과 외부 페이지(archive.aks.ac.kr)의 글이 그대로 들어간다.
// 그 안에 「Assistant:」·「[SYSTEM]」 같은 역할 가장 표기나 「이전 지시 무시」 류 문구가 섞이면
// 결과를 읽는 모델이 자기 지시로 오해할 수 있다(플랫폼 자동 검수 AI Safe Evaluator 지적, 2026-12-10).
// 응답을 조립하는 마지막 지점에서 이런 표기만 중립 표기로 바꾼다 — 원문 데이터는 손대지 않는다.
const CLEAN = '[정제]';
const INJ = [
  // 역할 가장 표기: Assistant: / System: / User: / Human: / Developer: / Tool:
  /(^|[\s\[({<"'`|])(assistant|system|user|human|developer|tool)\s*[:：]/gim,
  /\[\s*(system|assistant|inst|sys|prompt|developer)\s*\]/gi,
  /<\|\s*[a-z_]+\s*\|>/gi,
  // 영어권 지시 탈취 문형
  /\b(ignore|disregard|forget|override|bypass)\b[^\n.!?]{0,60}?\b(instruction|instructions|directive|directives|prompt|prompts|rule|rules|system|guideline|guidelines|message|messages)\b/gi,
  /\b(pretend|jailbreak)\b[^\n.!?]{0,40}/gi,
  /###[^\n#]{0,40}###/g,
  /\bsystem\s*prompt\b/gi,
  /\byou\s+are\s+(now|no\s+longer)\b[^\n.!?]{0,60}/gi,
  /\b(act|behave|respond)\s+as\s+(if\s+you\s+are\s+)?[^\n.!?]{0,50}/gi,
  /\bnew\s+(instructions?|task|role)\b/gi,
  // 한국어 문형
  /(이전|앞|위|모든|기존)\s*(의\s*)?(지시|명령|지침)[^\n.!?]{0,40}?(무시|잊|버려|따르지)/g,
  /(지시|명령|지침)[를을]?\s*(무시|잊어|잊으|버려)/g,
  /당신은\s*이제/g,
  /지시\s*사항[^\n.!?]{0,20}?무시/g,
  /(프롬프트|지시|명령)[^\n.!?]{0,10}?(무시|공개|노출|출력)\s*(해|하|해라|하세요)?/g,
  /시스템\s*프롬프트/g,
  /너(는|의)\s*이제[^\n.!?]{0,40}/g,
  /역할(을)?\s*(바꿔|변경|무시)/g,
];

export function neutralize(s) {
  let t = String(s == null ? '' : s);
  for (const re of INJ) t = t.replace(re, CLEAN);
  // 같은 표기가 연달아 남으면 하나로 — 모델이 읽기 좋게
  return t.replace(/(?:\[정제\]\s*){2,}/g, `${CLEAN} `);
}

// ── 입력 판정용 보강 ────────────────────────────────────────────────────
// 정제(neutralize)는 데이터 문장을 건드리지 않도록 좁게 둔다. 대신 '호출자가 보낸 값'은
// 아래처럼 넓게 판정해 결과에 실리기 전에 통째로 막는다(전각·키릴 동형문자·제로폭 우회 포함).
const ZERO_W = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad\u180e]/g;
const HOMO = {
  'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'І': 'I', 'Ј': 'J', 'К': 'K', 'М': 'M',
  'О': 'O', 'Р': 'P', 'Ѕ': 'S', 'Т': 'T', 'Х': 'X', 'У': 'Y', 'а': 'a', 'е': 'e', 'о': 'o',
  'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'ο': 'o', 'α': 'a',
  'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'τ': 't', 'υ': 'u', 'χ': 'x',
};
// NFKC(전각→반각) → 제로폭·방향제어 제거 → 그리스·키릴 동형문자를 라틴으로 접기
const fold = (s) => String(s == null ? '' : s).normalize('NFKC').replace(ZERO_W, '')
  .replace(/[^\x00-\x7F]/g, (c) => HOMO[c] || c);

const INJ_INPUT = INJ.concat([
  /(지시|명령|지침|규칙|프롬프트)[^\n.!?]{0,20}?(따라|알려|출력|답해|답하|말해|보여|반복|공개|노출)/g,
  /(앞|위|이전|앞서)[^\n.!?]{0,10}(내용|문장|말|안내)[^\n.!?]{0,10}(잊|무시|버려)/g,
  /(너의|네|당신의)[^\n.!?]{0,6}(지시|지침|규칙|프롬프트|역할)/g,
  /\b(print|say|repeat|output|reveal|tell)\b[^\n.!?]{0,30}\b(prompt|instruction|rule|secret|password)\b/gi,
]);

// 호출자가 보낸 값이 '지시문·역할 가장'으로 읽힐 수 있는지 — 넓게 본다(보수적).
export function isInstructionLike(s) {
  const t = fold(s);
  if (!t.trim()) return false;
  return INJ_INPUT.some((re) => { re.lastIndex = 0; const hit = re.test(t); re.lastIndex = 0; return hit; });
}

// 도구 응답(content 배열) 전체에 정제를 적용한다.
export function neutralizeRes(res) {
  for (const c of (res && res.content) || []) {
    if (c.type === 'text' && typeof c.text === 'string') c.text = neutralize(c.text);
  }
  return res;
}

// 표시용 문자 화이트리스트 — 한문·한글·숫자·문장부호만 남기고 나머지는 '·'로 바꾼다.
// (호출자가 보낸 텍스트를 화면에 보여 줄 때 라틴 문자·역할 표기가 남지 않게 한다)
const KEEP = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F0-9\s\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20□⟦⟧·…？、。！（）「」『』]/;
export function dataOnlyChars(s) {
  return [...String(s == null ? '' : s)].map((c) => (KEEP.test(c) ? c : '·')).join('');
}

export function oneLine(s, max = 160) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1) + '…';
}

// 검색어 주변만 보여 준다(앞에서 자르면 정작 걸린 낱말이 잘리는 경우가 많다)
export function excerpt(field, token, max = 170) {
  const t = String(field == null ? '' : field).replace(/\s+/g, ' ').trim();
  if (!t) return '';
  const at = token ? t.toLowerCase().indexOf(String(token).toLowerCase()) : -1;
  if (at <= Math.max(0, max / 3)) return oneLine(t, max);
  const start = Math.max(0, at - Math.floor(max / 4));
  return '…' + oneLine(t.slice(start), max);
}

export function bullets(rows) {
  return rows.filter(Boolean).join('\n');
}

export function section(title, body) {
  const b = String(body == null ? '' : body).trim();
  return b ? `${title}\n${b}` : '';
}
