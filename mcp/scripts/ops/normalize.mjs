// 한자·훈음 표기 정규화 — 비교용 키를 만드는 결정론 모듈.
//
// 원칙: **원문 문자열을 고치지 않는다.** 여기서 만든 값은 검색·대조·게이트의 비교 키로만 쓴다.
//   - 유니코드 호환 한자(⼀·⽇ 등)와 전각 라틴·숫자는 NFKC로 접는다.
//   - 널리 쓰이는 이체자(為/爲 …)는 하나의 키로 모은다(표기 교정이 아니라 같은 글자로 보기 위한 것).
//   - 훈음 표기는 사전 표기 `훈(음)`(예: 날(일))을 기준형으로 삼고, `날 일`·`날·일`도 같은 값으로 읽는다.
//     뜻·음 **값 자체**는 지어내지 않는다 — 표기 형식만 정규화한다.
//   같은 입력 → 같은 출력(정렬 고정 · 시각·난수 없음).

export const HANJA_RE = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/;
const HANJA_ALL = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/g;
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g;
const HUN = /[가-힣]/;

// 이체자 → 기준자. 비교 키 전용(출력에는 쓰지 않는다).
export const VARIANT = new Map([
  ['為', '爲'], ['强', '強'], ['敎', '教'], ['郞', '郎'], ['靑', '青'], ['眞', '真'],
  ['旣', '既'], ['卽', '即'], ['兪', '俞'], ['峯', '峰'], ['巖', '岩'], ['愼', '慎'],
  ['鎭', '鎮'], ['尙', '尚'], ['凖', '準'], ['牕', '窓'], ['窻', '窓'], ['鬪', '鬭'],
  ['鷄', '雞'], ['却', '卻'], ['舊', '舊'], ['戶', '戶'],
].filter(([a, b]) => a !== b));

export const isHanja = (ch) => HANJA_RE.test(String(ch || ''));

// NFKC + 보이지 않는 문자 제거 + 이체자 통일. 공백은 그대로 둔다(문장 비교용).
export function unify(s) {
  let t = String(s == null ? '' : s).normalize('NFKC').replace(INVISIBLE, '');
  t = t.replace(HANJA_ALL, (c) => VARIANT.get(c) || c);
  return t;
}

// 대조용 키 — 공백·문장부호·강조표시를 모두 걷어낸다. 인용 검증·근거 확인에 쓴다.
const PUNCT = /[\s.,;:·ㆍ、。「」『』"'“”‘’()[\]{}<>〈〉《》\-–—…!?/\\|~`^*_+=#$%&@⟦⟧]/g;
export function keyOf(s) {
  return unify(s).replace(PUNCT, '');
}

export function hanjaChars(text) {
  return String(text == null ? '' : text).match(HANJA_ALL) || [];
}

export function hanjaCount(text) {
  return hanjaChars(text).length;
}

// 글자별 출현 수 — 정렬은 (많은 순, 코드포인트 순)이라 결정적이다.
export function hanjaInventory(texts) {
  const counts = new Map();
  for (const t of [].concat(texts || [])) {
    for (const ch of hanjaChars(t)) counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

// 허용 집합 밖의 한자 — 환각 게이트가 쓴다. 반환은 (글자, 처음 나온 위치) 순서.
export function outsideHanja(text, allowed) {
  const ok = allowed instanceof Set ? allowed : new Set(allowed || []);
  const out = [];
  for (const ch of hanjaChars(text)) if (!ok.has(ch) && !ok.has(VARIANT.get(ch))) out.push(ch);
  return out;
}

// 훈음 표기 읽기 — `날(일)`·`날 일`·`날·일`. 사전 표기는 훈(음)이다.
export function parseHunEum(raw) {
  const s = String(raw == null ? '' : raw).normalize('NFC').trim();
  if (!s) return { ok: false, reason: '값이 비었습니다', hun: '', eum: '', form: '' };
  let m = s.match(/^([가-힣]+)\s*[([]\s*([가-힣]+)\s*[)\]]$/);
  if (m) return { ok: true, hun: m[1], eum: m[2], form: 'paren' };
  m = s.match(/^([가-힣]+)\s*[·ㆍ\/]\s*([가-힣]+)$/);
  if (m) return { ok: true, hun: m[1], eum: m[2], form: 'dot' };
  m = s.match(/^([가-힣]+)\s+([가-힣]+)$/);
  if (m) return { ok: true, hun: m[1], eum: m[2], form: 'space' };
  if (HUN.test(s) && !s.includes('(')) {
    return { ok: false, reason: '훈과 음을 나눌 수 없습니다 — "훈(음)" 또는 "훈 음"으로 주세요', hun: s, eum: '', form: '' };
  }
  return { ok: false, reason: '한글 훈음이 아닙니다', hun: '', eum: '', form: '' };
}

export function formatHunEum({ hun, eum }) {
  const h = String(hun || '').trim();
  const e = String(eum || '').trim();
  if (!h && !e) return '';
  return e ? `${h}(${e})` : h;
}

// `日(날 일)` · `日(날일)` · `日 날 일` → { char, hun, eum }
export function parseHanjaNote(raw) {
  const s = String(raw == null ? '' : raw).normalize('NFC').trim();
  const m = s.match(/^([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])\s*[([]\s*([가-힣]+)\s*([가-힣]+)?\s*[)\]]$/)
    || s.match(/^([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])\s+([가-힣]+)\s+([가-힣]+)$/);
  if (!m) return { ok: false, reason: '한자(훈 음) 형태가 아닙니다', char: '', hun: '', eum: '' };
  return { ok: true, char: m[1], hun: m[2], eum: m[3] || '', form: formatHunEum({ hun: m[2], eum: m[3] || '' }) };
}

// 문서 안 훈음 표기 전수 — `한자(훈 음)` 꼴만 센다(지어내지 않는다).
export function hunEumNotes(text) {
  const out = [];
  const re = /([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])\s*[([]\s*([가-힣]{1,4})\s+([가-힣]{1,4})\s*[)\]]/g;
  for (const m of String(text == null ? '' : text).matchAll(re)) {
    out.push({ char: m[1], hun: m[2], eum: m[3], note: formatHunEum({ hun: m[2], eum: m[3] }) });
  }
  return out;
}
