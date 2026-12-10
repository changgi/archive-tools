// 인명·관직·지명 이칭 정규화 — 표기를 접어 같은 대상인지 비교할 수 있게 만든다.
//
// 데이터에 있는 것만 쓴다: 인물 258명 색인 · 소장처 131곳 · 문서 유형 사전.
// 별칭 사전을 지어내지 않는다 — 대신 ① 표기 정규화(NFKC·이체자·공백) ② 관직·호 접두/접미 제거
// ③ 성+이름 분해 ④ 색인 안에서 겹치는 이름(동명이인·부분 일치)을 사실로 보고한다.
// 같은 입력 → 같은 출력.
import { unify } from './normalize.mjs';

// 관직·신분 — 문서에 붙는 호칭. 이름 앞뒤에서 떼어 낸다(값은 지우지 않고 따로 보고).
export const TITLES = [
  '영의정', '좌의정', '우의정', '대사헌', '대사성', '대사간', '이조판서', '호조판서', '예조판서',
  '병조판서', '형조판서', '공조판서', '판서', '참판', '참의', '정랑', '좌랑', '목사', '부사', '군수',
  '현감', '현령', '첨정', '동지', '판관', '교수', '훈도', '별장', '천총', '기패관', '군관', '장교',
  '첨사', '수사', '병사', '유학', '생원', '진사', '찰방', '감역', '직장', '봉사', '영장', '권관',
];

const TITLE_RE = new RegExp(`^(${TITLES.join('|')})\\s*`, '');

// 표기 정규화 — 공백·전각·이체자를 접는다.
export const entityKey = (s) => unify(s).replace(/\s+/g, '');

export function splitName(name) {
  const k = entityKey(name);
  if (!k) return { ok: false, surname: '', given: '' };
  const kor = k.match(/^([가-힣])([가-힣]{1,3})$/);
  if (kor) return { ok: true, surname: kor[1], given: kor[2], hanja: '' };
  const han = k.match(/^([\u3400-\u9FFF])([\u3400-\u9FFF]{1,3})$/);
  if (han) return { ok: true, surname: '', given: k, hanja: k };
  return { ok: false, surname: '', given: k };
}

export function stripTitle(s) {
  let t = String(s == null ? '' : s).normalize('NFKC').trim();
  const titles = [];
  let m = t.match(TITLE_RE);
  while (m) {
    titles.push(m[1]);
    t = t.slice(m[0].length).trim();
    m = t.match(TITLE_RE);
  }
  return { name: t, titles };
}

// 텍스트에서 색인에 있는 인물·소장처·유형을 찾는다(긴 이름 먼저 — 부분 일치 오탐을 줄인다).
export function extractEntities(text, { people = [], collections = [], types = [] } = {}) {
  const src = unify(text);
  const found = [];
  const push = (kind, value) => {
    if (!value) return;
    if (found.some((f) => f.kind === kind && f.value === value)) return;
    found.push({ kind, value });
  };
  for (const name of [...people].sort((a, b) => b.length - a.length || a.localeCompare(b))) {
    if (name && src.includes(name)) push('인물', name);
  }
  for (const name of [...collections].sort((a, b) => b.length - a.length || a.localeCompare(b))) {
    if (name && name.length >= 4 && src.includes(name)) push('소장처', name);
  }
  for (const t of types) {
    if (t && t.length >= 2 && src.includes(t)) push('유형', t);
  }
  return found;
}

// 색인 안 이칭 후보 — 같은 이름의 일부를 공유하는 항목(동명이인·다른 표기)을 사실로 보고.
export function aliasCandidates(name, people = [], { limit = 6 } = {}) {
  const k = entityKey(name);
  if (!k) return [];
  const { given } = splitName(k);
  return people
    .filter((p) => p !== name && (entityKey(p).includes(k) || (given && given.length >= 2 && entityKey(p).includes(given))))
    .slice(0, limit);
}

export function entityReport(text, index) {
  const { name, titles } = stripTitle(text);
  const k = entityKey(name || text);
  const rows = [`entity_alias_normalize — ${String(text).slice(0, 40)}`];
  if (titles.length) rows.push(`- 관직·신분 접두: ${titles.join(' · ')} → 이름 "${name}"`);
  const split = splitName(name || text);
  if (split.ok) rows.push(`- 이름 분해: 성 ${split.surname || '(한자)'} · 이름 부분 ${split.given}${split.hanja ? ` · 한자 ${split.hanja}` : ''}`);
  rows.push(`- 비교 키: ${k}`);
  const people = index.people || [];
  const exact = people.filter((p) => entityKey(p) === k);
  if (exact.length) rows.push(`- 색인 일치: 인물 ${exact.join(' · ')} (문서에 적힌 이름)`);
  else {
    const tokens = String(text || '').split(/[\s,·/]+/).filter(Boolean);
    const tokenHit = tokens.map((t) => people.find((p) => entityKey(p) === entityKey(t))).filter(Boolean);
    const alias = aliasCandidates(name || text, people, { limit: 6 });
    if (tokenHit.length) {
      const extra = tokens.filter((t) => !tokenHit.some((p) => entityKey(p) === entityKey(t)));
      rows.push(`- 토큰 일치: ${[...new Set(tokenHit)].join(' · ')}`
        + (extra.length ? ` — 앞뒤의 "${extra.join(' ')}"는 호·수식어일 수 있으나 사전으로 확인하지 않았습니다` : ''));
    } else if (alias.length) rows.push(`- 색인 부분 일치: ${alias.join(' · ')} — 같은 사람인지는 문서로 확인해야 합니다(동명이인 주의)`);
    else rows.push('- 색인에 없습니다 — 데이터셋 258명 안에 같은 표기가 없습니다(추정하지 않음)');
  }
  const ents = extractEntities(text, index);
  if (ents.length) {
    rows.push('');
    rows.push('■ 텍스트에서 찾은 색인 항목');
    for (const e of ents.slice(0, 10)) rows.push(`- ${e.kind}: ${e.value}`);
  }
  rows.push('');
  rows.push('- 이칭 사전은 데이터에 있는 것만 씁니다 — 호·자·시호를 지어내지 않습니다.');
  return rows.join('\n');
}
