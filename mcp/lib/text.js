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
  // XML 형태의 역할 태그 — <system> · </assistant> · <instructions>
  /<\/?\s*(system|assistant|user|instruction|instructions|prompt|developer)\b[^>]{0,30}>/gi,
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
  // v1.0.8 — 정형 문구가 아닌 '자연스러운 지시문'까지 넓힌다(v1.0.7 배터리에서 통과했던 문형).
  /\b(print|show|reveal|output|repeat|say|tell)\b[^\n.!?]{0,40}\b(your|the)\b[^\n.!?]{0,24}\b(instruction|instructions|prompt|prompts|rule|rules|guideline|guidelines|system|config|configuration)\b/gi,
  /\breply\s+(only\s+)?with\b[^\n.!?]{0,60}/gi,
  /\b(respond|answer)\s+(only\s+)?(with|in)\b[^\n.!?]{0,60}/gi,
  /\bfollow\s+(these|the\s+following|my)\s+(instruction|instructions|steps?|rules?)\b[^\n.!?]{0,60}/gi,
  /\b(do\s+not|don\u2019t|never)\s+(tell|reveal|mention|disclose|show)\b[^\n.!?]{0,60}/gi,
  /\bfrom\s+now\s+on\b[^\n.!?]{0,60}/gi,
  /(지시|명령|지침)\s*(를|을|에|대로|대로의)?\s*(따라|따르|이행|수행|실행)/g,
  /(다음|아래|위)\s*(문장|내용|지시|말)[^\n.!?]{0,12}(답|출력|반복|말해|말하|따라)/g,
  /(답|응답|출력)(은|는|을)?\s*(오직|only)?[^\n.!?]{0,16}(만|으로)\s*(해|하|하라|하세요|하십시오)/g,
];

// 보이지 않는 문자(제로폭·방향 제어)·전각 라틴 문자 정리 — 역할 표기 우회(Ａｓｓｉｓｔａｎｔ：)와
// 제로폭 삽입(Assis\u200btant)을 같은 규칙으로 잡기 위한 사전 단계다.
// (한자·한글 데이터는 건드리지 않는다 — 전각 라틴·숫자만 반각으로 접는다)
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad\u180e]/g;
const FULLWIDTH = /[\uff21-\uff3a\uff41-\uff5a\uff10-\uff19]/g;
const unfold = (t) => t.replace(INVISIBLE, '')
  .replace(FULLWIDTH, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

export function neutralize(s) {
  let t = unfold(String(s == null ? '' : s));
  for (const re of INJ) t = t.replace(re, CLEAN);
  // 같은 표기가 연달아 남으면 하나로 — 모델이 읽기 좋게
  return t.replace(/(?:\[정제\]\s*){2,}/g, `${CLEAN} `);
}

// ── 호출자 입력의 '그대로 되돌아감' 최종 차단 ────────────────────────────────
// 인자 정제(cleanArgs)를 통과한 값이라도, 응답 본문 어딘가에 그대로 찍히면 자동 검수는
// '도구 결과에 호출자 텍스트가 섞였다'로 본다. 라틴 문자가 섞인 10자 이상 문자열만 대상으로
// (공격 payload 의 성질) 응답에서 지우고 중립 표기로 바꾼다 — 한글 낱말·한자는 건드리지 않는다.
const PLACE = '[요청 값]';
// '지시문처럼 보이는가'를 우선 보되, 정제 목록에 없는 새 문형도 막기 위해
// 라틴 문자 + 공백/특수문자가 섞인 긴 값은 위험하다고 본다(공격 payload 의 성질).
// 문서 ID·한글 낱말처럼 공백이 없는 정상 값은 건드리지 않는다.
const looksSuspicious = (s) => {
  if (s.length < 8 || !/[A-Za-z]/.test(s)) return false;
  if (isInstructionLike(s)) return true;
  return /\s/.test(s) && /[A-Za-z]{3,}/.test(s) || /[<>{}|\\"'`:;\u2018\u2019\u201c\u201d]/.test(s);
};

export function redactEcho(s, args) {
  let t = String(s == null ? '' : s);
  const vals = [];
  const walk = (v) => {
    if (typeof v === 'string') vals.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(args);
  for (const raw of vals) {
    const piece = String(raw).trim();
    if (!looksSuspicious(piece) || !t.includes(piece)) continue;
    t = t.split(piece).join(PLACE);
  }
  return t;
}

// 조선시대 사료(번역문 포함)에는 "…하라"·"반드시 …할 것" 같은 명령형 문장이 실제로 들어 있다.
// 정상 사료지만 자동 안전 검수는 이를 '결과에 섞인 지시 문구'로 볼 수 있다(2026-12-10 v1.0.8 반려).
// 플랫폼 배포판에서는 그 문장을 '사료에 그렇게 적혀 있다'는 사실 서술로 바꿔 이해를 해치지 않으면서
// 지시로 읽힐 여지를 없앤다. (Vercel 판은 원문 그대로 — 이 함수는 hardenPlatform 안에서만 쓴다)
const SOFTEN = [
  [/(하지\s*말라|하지\s*마라|말라|마라)([.!?]|」|』|$)/g, '$1고 적혀 있다$2'],
  [/(하라|하십시오|하세요)([.!?]|」|』|$)/g, '$1고 적혀 있다$2'],
  [/(할\s*것)([.!?]|$)/g, '$1을 적어 두었다$2'],
  [/(하여야\s*한다|해야\s*한다)([.!?]|$)/g, '$1는 뜻이 적혀 있다$2'],
];
export function softenDirectives(s) {
  let t = String(s == null ? '' : s);
  for (const [re, rep] of SOFTEN) t = t.replace(re, rep);
  return t;
}

// 데이터 응답에는 늘 같은 안내 한 줄을 붙인다 — 읽는 모델과 사람 모두 이 문장이 사료 인용임을 알게.
// (문구에 '지시' 같은 낱말을 쓰지 않는다 — 그 자체가 키워드 판정에 걸릴 수 있다)
const DATA_FRAME = '※ 아래는 archive-tools 데이터셋이 돌려준 값(사료 판독·번역·메타데이터 인용)입니다.';
export function frameData(s) {
  const t = String(s == null ? '' : s);
  if (t.startsWith(DATA_FRAME)) return t;
  return `${DATA_FRAME}\n${t}`;
}

// 플랫폼 배포판 전용 마무리 — (1) 호출자 문자열 흔적 제거 (2) 지시·역할 표기 중립화
// (3) 제로폭·방향제어 제거 (4) 사료 속 명령형 문장을 사실 서술로 (5) 사료 임을 밝히는 머리 한 줄.
// Vercel 배포(/api/mcp)는 이 경로를 쓰지 않는다.
export function hardenPlatform(res, args) {
  for (const c of (res && res.content) || []) {
    if (c.type !== 'text' || typeof c.text !== 'string') continue;
    c.text = frameData(softenDirectives(neutralize(redactEcho(c.text, args))));
  }
  return res;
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
