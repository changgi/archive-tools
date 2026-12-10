// 다건 사료 교차 검증 — 문서 2~6건을 나란히 놓고 연도·인물·소장처·유형·인용을 결정론으로 맞춰 본다.
//
// 무엇을 '검증'하는가(과장하지 않는다):
//   ① 본문에 적힌 연호+연수를 계산해 문서 연도(year)와 어긋나는지
//   ② 공통 인물 / 문서마다 다른 인물
//   ③ 소장처·유형이 같은지
//   ④ 같은 원문 문구가 여러 문서에 겹치는지(인용 중복)
// 결론은 "같다/다르다/확인 불가" 셋뿐이다 — 사실관계의 진위를 판정하지 않는다.
import { DOCS, DATA, findDoc, docRef, episodeOf } from '../../lib/core.js';
import { ERAS, hanValue } from '../../lib/lacuna.js';
import { placeOf } from './doc.mjs';
import { eraToYear } from './era.mjs';

const FRAME = new RegExp(`(${ERAS.map(([n]) => n).join('|')})([元元一二三四五六七八九十百廿卅\\d]{1,6})\\s*[年년]`, 'g');

// 본문에서 연호 표기를 모두 뽑아 서기로 바꾼다.
export function eraMentions(text) {
  const out = [];
  for (const m of String(text == null ? '' : text).matchAll(FRAME)) {
    const frag = `${m[1]}${m[2]}년`;
    const r = eraToYear(frag);
    if (r) out.push({ text: frag, year: r.year, eraYear: r.eraYear, era: r.era });
  }
  return out;
}

export function crossCheck(refs, { limit = 6 } = {}) {
  const ids = [].concat(refs || []).map((s) => String(s || '').trim()).filter(Boolean).slice(0, limit);
  const rows = [];
  for (const id of ids) {
    const i = findDoc(id);
    if (i == null) { rows.push({ ref: id, missing: true }); continue; }
    const d = DOCS[i];
    const ep = episodeOf(d);
    rows.push({
      ref: docRef(d),
      index: i,
      title: d.title,
      year: d.year || null,
      type: d.type || '',
      collection: ep ? ep.collection || '' : '',
      persons: d.persons || [],
      eras: eraMentions(`${d.original || ''}\n${d.read || ''}\n${d.summary || ''}\n${d.note || ''}`),
      quotes: DATA.quotes.filter((q) => q.d === i).map((q) => q.o).filter(Boolean),
    });
  }
  const live = rows.filter((r) => !r.missing);
  const issues = [];

  // ① 문서 연도 vs 본문 연호 계산
  for (const r of live) {
    for (const e of r.eras) {
      if (r.year && Math.abs(e.year - r.year) > 1) {
        issues.push({ kind: '연도', ref: r.ref, text: `본문 ${e.text} → ${e.year}년 · 문서 연도 ${r.year}` });
      }
    }
  }
  // ② 인물
  const common = live.length > 1
    ? live.map((r) => r.persons).reduce((a, b) => a.filter((x) => b.includes(x)), live[0].persons || [])
    : (live[0] ? live[0].persons || [] : []);
  // ③ 소장처·유형
  const colls = [...new Set(live.map((r) => r.collection).filter(Boolean))];
  const types = [...new Set(live.map((r) => r.type).filter(Boolean))];
  // ④ 인용 중복
  const quoteMap = new Map();
  for (const r of live) for (const q of r.quotes) {
    if (!quoteMap.has(q)) quoteMap.set(q, []);
    quoteMap.get(q).push(r.ref);
  }
  const sharedQuotes = [...quoteMap.entries()].filter(([, refs2]) => refs2.length > 1);

  const lines = [];
  lines.push(`multi_doc_cross_check — 문서 ${live.length}건${rows.length - live.length ? `(없는 ID ${rows.length - live.length}건 제외)` : ''}`);
  for (const r of rows) {
    if (r.missing) { lines.push(`- ${r.ref} — 문서를 찾지 못했습니다(건너뜀)`); continue; }
    lines.push(`· ${r.ref} 「${String(r.title).slice(0, 40)}」 ${r.year || '연도 미상'} · ${r.type || '유형 미상'} · ${r.collection || '소장처 미기재'}`);
  }
  lines.push('');
  lines.push('■ 축별 대조');
  lines.push(`- 연도: ${live.map((r) => `${r.ref} ${r.year || '미상'}`).join(' · ')} → ${live.length > 1 && new Set(live.map((r) => r.year)).size === 1 ? '같음' : live.length > 1 ? '다름' : '—'}`);
  lines.push(`- 인물: 공통 ${common.length ? common.join(', ') : '없음'}${live.some((r) => (r.persons || []).length) ? '' : ' (문서에 인물 이름 없음)'}`);
  lines.push(`- 소장처: ${colls.length === 1 ? `같음 — ${colls[0]}` : colls.length ? `다름 — ${colls.join(' / ')}` : '미기재'}`);
  lines.push(`- 유형: ${types.length === 1 ? `같음 — ${types[0]}` : types.join(' / ')}`);
  lines.push(`- 인용 중복: ${sharedQuotes.length ? sharedQuotes.map(([q, rs]) => `"${String(q).slice(0, 12)}" ${rs.join('+')}`).join(' · ') : '없음'}`);
  lines.push('');
  lines.push('■ 어긋난 것');
  if (issues.length) for (const it of issues.slice(0, 8)) lines.push(`- ${it.kind}: ${it.ref} — ${it.text}`);
  else lines.push('- 없음(문서 연도와 본문 연호가 ±1년 안)');
  lines.push('');
  lines.push('※ 판정은 "같다/다르다/확인 불가"뿐입니다 — 사료의 사실관계를 대신 판정하지 않습니다.');
  return { rows, issues, common, colls, types, sharedQuotes, text: lines.join('\n') };
}
