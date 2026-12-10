// 내보내기 꾸러미 검사 — 마크다운/JSON/HTML 산출물이 깨지지 않았는지, 한글·영문이 뒤섞였는지 본다.
//
// 왜: 하네스·전시 패키지가 만든 글을 파일로 내보낼 때 ① JSON이 깨지고 ② 코드펜스·태그가 안 닫히고
// ③ NFC 정규화가 안 되어 검색이 안 되고 ④ 한글·영문이 한 문단에 뒤섞이는 사고가 잦다.
// 검사는 형식만 본다 — 내용의 옳고 그름은 판정하지 않는다.
import { unify } from './normalize.mjs';
import { sourceLine } from './provenance.mjs';
import { placeOf, reviewOf, headLine } from './doc.mjs';

const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]/g;

// 한글·영문 비율 — 공백 제외 문자 기준.
export function langMix(text) {
  const s = String(text == null ? '' : text).replace(/\s+/g, '');
  const ko = (s.match(/[가-힣]/g) || []).length;
  const en = (s.match(/[A-Za-z]/g) || []).length;
  const total = ko + en;
  return { ko, en, total, koRatio: total ? Math.round((ko / total) * 100) : 0 };
}

export function checkBundle(text, { format = '' } = {}) {
  const s = String(text == null ? '' : text);
  const fmt = (format || (/^\s*[{[]/.test(s) ? 'json' : /<\w+[^>]*>/.test(s) && /<\/\w+>/.test(s) ? 'html' : 'markdown')).toLowerCase();
  const issues = [];
  const notes = [];

  if (!s.trim()) issues.push('내용이 비었습니다');
  if (s.normalize('NFC') !== s) issues.push('NFC 정규화가 필요합니다(자모 분리)');
  if (INVISIBLE.test(s)) issues.push('보이지 않는 문자(제로폭·방향 제어)가 있습니다');
  if (/\uFFFD/.test(s)) issues.push('깨진 글자(U+FFFD)가 있습니다');
  if (s.startsWith('\ufeff')) notes.push('BOM이 붙어 있습니다 — UTF-8 BOM은 일부 편집기에서 글자로 보입니다');

  if (fmt === 'json') {
    try {
      const v = JSON.parse(s);
      notes.push(`JSON 파싱 정상(${Array.isArray(v) ? `배열 ${v.length}개` : `키 ${Object.keys(v || {}).length}개`})`);
    } catch (e) {
      issues.push(`JSON 파싱 실패 — ${String(e.message || e).slice(0, 60)}`);
    }
  }
  if (fmt === 'markdown') {
    const fences = (s.match(/^```/gm) || []).length;
    if (fences % 2) issues.push(`코드펜스가 닫히지 않았습니다(3중 백틱 ${fences}개 — 홀수)`);
    const heads = s.split('\n').filter((l) => /^#{1,6}\s/.test(l));
    if (!heads.length) notes.push('제목(#)이 없습니다 — 긴 문서면 목차를 잃습니다');
    if (/\|\s*$/.test(s) === false && (s.match(/\|/g) || []).length > 6) notes.push('표 파이프(|)가 줄 끝에서 끊겼는지 확인하세요');
  }
  if (fmt === 'html') {
    for (const tag of ['div', 'p', 'table', 'ul']) {
      const open = (s.match(new RegExp(`<${tag}\\b`, 'gi')) || []).length;
      const close = (s.match(new RegExp(`</${tag}>`, 'gi')) || []).length;
      if (open !== close) issues.push(`<${tag}> 열림 ${open} · 닫힘 ${close}`);
    }
    if (!/charset=["']?utf-8/i.test(s) && /<head/i.test(s)) issues.push('<head>에 charset=utf-8 이 없습니다');
  }

  const mix = langMix(s);
  // 한 줄 안에서 한글과 영문이 섞이면 병기 조판 규칙(언어별 단)에 어긋난다 — 줄 단위로 본다.
  const latinWords = (l) => (l.match(/[A-Za-z]{3,}/g) || []).length;
  const mixedLines = s.split('\n').filter((l) => (l.match(/[가-힣]/g) || []).length >= 3 && latinWords(l) >= 2);
  if (mixedLines.length) {
    issues.push(`한 줄에 한글·영문이 섞였습니다(${mixedLines.length}줄, 예: "${mixedLines[0].trim().slice(0, 30)}") — 병기판이면 언어별 단으로 나누세요`);
  } else if (mix.ko && mix.en && Math.min(mix.ko, mix.en) / mix.total < 0.1) {
    notes.push(`한글 ${mix.koRatio}% — 영문 쪽이 적습니다(오탈자·출처 영문 표기 확인)`);
  }
  if (/(^|\n)\s*(assistant|system)\s*:/i.test(s)) issues.push('역할 표기(assistant:/system:)가 들어 있습니다');
  if (/(?<![0-9a-f])[0-9a-f]{32,}(?![0-9a-f])/i.test(s)) issues.push('32자리 이상 16진 문자열이 있습니다(지문·키 노출)');

  return {
    ok: issues.length === 0,
    format: fmt,
    bytes: new TextEncoder().encode(s).length,
    lines: s.split('\n').length,
    lang: mix,
    issues,
    notes,
  };
}

export function bundleReport(text, opts = {}) {
  const r = checkBundle(text, opts);
  const rows = [
    `export_bundle_check — ${r.format} · ${r.bytes}B · ${r.lines}줄 · 한글 ${r.lang.koRatio}%`,
    r.issues.length ? '■ 문제' : '■ 문제 없음',
    ...r.issues.map((i) => `- ${i}`),
    ...(r.notes.length ? ['■ 참고', ...r.notes.map((n) => `- ${n}`)] : []),
    '',
    `판정: ${r.ok ? '통과' : '보완 필요'} — 문제 ${r.issues.length}건`,
  ];
  return { ...r, text: rows.join('\n') };
}

// 문서 하나를 세 형식 꾸러미로 만든다(내보내기 검사의 입력 — 같은 문서면 같은 바이트).
export function buildBundle(doc, ep) {
  const head = headLine(doc, ep);
  const review = reviewOf(doc);
  const md = [
    `# ${doc.title}`,
    '',
    `- ${head}`,
    `- 소장처: ${placeOf(doc, ep)}`,
    `- ${review.text}`,
    '',
    '## 원문',
    String(doc.original || '').trim() || '(원문 없음)',
    '',
    '## 번역',
    String(doc.translation || '').trim() || '(번역 없음)',
    '',
    '## 해제',
    String(doc.note || '').trim() || '(해제 없음)',
    '',
    '## 출처',
    sourceLine(doc, ep),
    '',
    '※ 원문의 □는 그대로 두었습니다. 판독·번역은 사람 대조 전 초안일 수 있습니다.',
  ].join('\n');
  const json = JSON.stringify({
    id: doc.id || '', title: doc.title, year: doc.year || null, type: doc.type || '',
    collection: ep ? ep.collection || '' : '', persons: doc.persons || [],
    review: doc.review || '', source: sourceLine(doc, ep), iiif: doc.iiif || '',
  }, null, 2);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = [
    '<!doctype html><html lang="ko"><head><meta charset="utf-8">',
    `<title>${esc(doc.title)}</title></head><body>`,
    `<h1>${esc(doc.title)}</h1>`,
    `<p>${esc(head)}</p>`,
    `<h2>원문</h2><pre>${esc(doc.original || '')}</pre>`,
    `<h2>번역</h2><p>${esc(doc.translation || '')}</p>`,
    `<footer><p>${esc(sourceLine(doc, ep))}</p></footer>`,
    '</body></html>',
  ].join('\n');
  return { md, json, html };
}

export { unify };
