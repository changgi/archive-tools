// 문서 머리 정보 — 소장처·검토 상태·링크. 도구·스크립트·하네스가 **같은 문구**를 쓰도록 한 곳에 모은다.
// 값은 데이터셋에 있는 것만 쓴다(추측·보충 없음).
import { docRef, episodeOf, linksOf } from '../../lib/core.js';

export function placeOf(doc, ep) {
  const e = ep || episodeOf(doc);
  const parts = [];
  if (e && e.collection) parts.push(e.collection);
  if (e && e.kind) parts.push(e.kind);
  if (e && e.region) parts.push(e.region);
  if (parts.length) return parts.join(' · ');
  if (doc.place) return doc.place;
  return '한국고문서자료관(한국학중앙연구원) 수집 자료 — 세부 소장 문중 미기재';
}

// 검토 기록 — 비어 있으면 "사람 대조 전 초안"이라고 밝히는 것이 규칙이다.
export function reviewOf(doc) {
  const r = String(doc.review || '').trim();
  return r
    ? { reviewed: true, text: `검토: ${r}(사람이 원본과 대조했다고 기록된 문서)` }
    : { reviewed: false, text: '검토: 미검토 — 사람 대조 전 초안' };
}

export function headLine(doc, ep) {
  const e = ep || episodeOf(doc);
  const where = e ? e.ep : `${doc.slug}(번호 전 예시)`;
  return `[${docRef(doc)}] ${where} · ${doc.year || '연도 미상'} · ${doc.type || '유형 미상'}`
    + (doc.persons && doc.persons.length ? ' · ' + doc.persons.join(', ') : '')
    + (e && e.collection ? ` · 소장처 ${e.collection}` : '');
}

export function linksOfDoc(doc) {
  const L = linksOf(doc);
  return {
    viewer: L.viewer || '',
    exhibit: L.exhibit || '',
    handout: L.handout || '',
    cards: L.cards || '',
    proof: L.proof || '',
    record: L.record || '',
    iiif: L.iiif || '',
    iiifManifest: L.iiifManifest || '',
  };
}
