// 근거 인용 포맷 검증 — ① 인용 문장의 형식(문서명·연도·소장처·출처)이 갖춰졌는지,
// ② 인용한 원문이 정말 그 문서 안에 있는지(글자 대조)를 결정론적으로 본다.
//
// 인용 형식(이 서버의 표준):
//   「문서명」 (연도, 소장처) — 한국학중앙연구원 한국고문서자료관 EP.xx#y
// 형식 검사는 **문장부호·공백을 정규화한 뒤** 필요한 요소가 모두 있는지만 본다.
// 원문 대조는 normalize.unify/keyOf 로 이체자·공백을 접고 부분 문자열로 확인한다 —
// 유사도·추측으로 "맞다"고 하지 않는다.
import { docRef, episodeOf } from '../../lib/core.js';
import { keyOf, unify } from './normalize.mjs';
import { placeOf } from './doc.mjs';

export const PUBLISHER = '한국학중앙연구원 한국고문서자료관';

// 인용에 쓰는 필드 — 데이터셋의 실제 문자열 필드만.
const QUOTE_FIELDS = ['original', 'read', 'summary', 'translation', 'story', 'note', 'caption'];

export function formatCitation(doc, ep) {
  const e = ep || episodeOf(doc);
  const year = doc.year ? `${doc.year}년` : '연대 미상';
  return `「${doc.title}」 (${year}, ${placeOf(doc, e)}) — ${PUBLISHER} ${docRef(doc)}`;
}

export const CITE_PARTS = [
  { id: 'title', label: '문서명 「」', test: (s) => /「[^」]{2,}」/.test(s) },
  { id: 'year', label: '연도(예: 1705년)', test: (s) => /\d{3,4}\s*년|연대\s*미상/.test(s) },
  { id: 'place', label: '소장처', test: (s) => /소장처|문중|종택|서원|박물관|도서관|사찰|개인|자료관/.test(s) },
  { id: 'publisher', label: '출처 기관', test: (s) => /한국학중앙연구원|한국고문서자료관/.test(s) },
  { id: 'ref', label: '편#순서(EP.xx#y)', test: (s) => /EP\.\d{2,3}#\d+/.test(s) || /[A-Z]\d{3}\+AKS\+/.test(s) },
];

// 형식 점검 — 빠진 요소만 돌려준다(추측 보정 없음).
export function checkCitation(line) {
  const s = String(line == null ? '' : line).normalize('NFC');
  const missing = CITE_PARTS.filter((p) => !p.test(s)).map((p) => p.label);
  return {
    ok: missing.length === 0,
    missing,
    hasQuoteMarks: /[「『"]/.test(s),
    length: s.length,
  };
}

// 인용문이 문서 안에 실제로 있는가 — 필드별 첫 위치와 원문 조각을 돌려준다.
// `fields`를 주면 그 필드만 본다(원문 인용은 original·read, 현대어 인용은 translation·summary).
export function verifyQuote(doc, fragment, fields = QUOTE_FIELDS) {
  const q = keyOf(fragment);
  if (!q) return { found: false, reason: '인용문이 비었습니다', field: '', at: -1, snippet: '' };
  if (q.length < 2) return { found: false, reason: '두 글자 이상이어야 대조할 수 있습니다', field: '', at: -1, snippet: '' };
  for (const f of fields) {
    const raw = String(doc[f] || '');
    if (!raw) continue;
    const k = keyOf(raw);
    const at = k.indexOf(q);
    if (at !== -1) {
      // 원문 쪽 위치를 되찾아 앞뒤를 잘라 보여 준다(정규화로 사라진 문자를 감안한 근사 위치).
      const around = unify(raw);
      const probe = q.slice(0, Math.min(8, q.length));
      const near = around.indexOf(probe);
      const from = near === -1 ? 0 : Math.max(0, near - 12);
      return {
        found: true,
        field: f,
        at,
        snippet: around.slice(from, from + Math.max(24, q.length + 24)).replace(/\s+/g, ' ').trim(),
      };
    }
  }
  return { found: false, reason: '문서의 어느 필드에도 그 문장이 없습니다', field: '', at: -1, snippet: '' };
}

// 인용 묶음 검사 — 인용문마다 결과 + 전체 판정.
// 문자열이거나 `curation_quotes`의 { h(현대어), o(原文) } 꼴을 받는다.
//   ① 原文(o)은 original·read에서, ② 현대어(h)는 translation·summary·story에서 대조한다.
export function checkQuotes(doc, quotes) {
  const rows = [].concat(quotes || []).map((raw) => {
    const item = raw && typeof raw === 'object' ? raw : { h: String(raw), o: '' };
    const quote = String(item.o || item.h || '');
    let r = item.o ? verifyQuote(doc, item.o, ['original', 'read']) : { found: false };
    if (!r.found && item.h) r = verifyQuote(doc, item.h, ['translation', 'summary', 'story', 'note', 'caption']);
    if (!r.found && item.h) r = verifyQuote(doc, item.h);
    return { quote, h: String(item.h || ''), ...r };
  });
  const bad = rows.filter((r) => !r.found);
  return {
    total: rows.length,
    found: rows.length - bad.length,
    missing: bad.map((r) => r.quote),
    rows,
    ok: rows.length > 0 && bad.length === 0,
  };
}

// 인용 한 줄 만들기 — 검증을 통과한 문장만 붙인다.
export function citationBlock(doc, quotes, ep) {
  const rows = [formatCitation(doc, ep)];
  const checked = checkQuotes(doc, quotes);
  for (const r of checked.rows) {
    rows.push(r.found ? `  · "${r.quote}" — ${r.field}에서 확인` : `  · "${r.quote}" — 문서에서 찾지 못함(인용 금지)`);
  }
  return { text: rows.join('\n'), check: checked };
}
