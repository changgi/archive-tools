// 출처·권리 문구 생성 — IIIF 주소 · 학술지식 각주 · RIS · BibTeX 를 데이터에 있는 값만으로 만든다.
//
// 원칙: IIIF 주소는 데이터셋의 `iiif`·`iiifManifest` 값만 옮긴다. 없는 주소를 조립하지 않는다
// (조립한 주소는 404가 나고, 출처 표기에서 틀린 링크는 권리 확인을 흐린다).
// `Image API` 형태(/full/…)는 이 저장소가 정적 파일만 두므로 만들지 않는다 — 필요하면 소장처에 묻는다.
import { docRef, episodeOf, GALLERY } from '../../lib/core.js';
import { placeOf } from './doc.mjs';
import { PUBLISHER } from './cite.mjs';

const esc = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

export function iiif(doc, ep) {
  const e = ep || episodeOf(doc);
  return {
    page: doc.iiif || '',
    manifest: doc.iiifManifest || '',
    viewer: doc.viewer || '',
    collection: e ? e.collection || '' : '',
    note: doc.iiif ? '' : '이 문서에는 IIIF 주소가 데이터셋에 없습니다 — 소장처에 원본 이미지를 요청해야 합니다.',
  };
}

// 학술 출처 한 줄(각주형).
export function sourceLine(doc, ep) {
  const e = ep || episodeOf(doc);
  const year = doc.year ? `${doc.year}년` : '연대 미상';
  const kinds = [doc.type, e && e.kind].filter(Boolean).join(' · ');
  return `${doc.title}, ${year}, ${kinds || '유형 미상'}, ${placeOf(doc, e)} 소장, `
    + `${PUBLISHER} ${docRef(doc)}${doc.iiif ? `, 원본 이미지 ${doc.iiif}` : ''}`;
}

// 출판사·학술지 양식 참고문헌(평문) — 기관명 · 자료명 · 연도 · 소장처 · 열람일 자리.
export function referenceLine(doc, ep, { accessed = '' } = {}) {
  const e = ep || episodeOf(doc);
  const year = doc.year || '연대 미상';
  return `${PUBLISHER}. 「${doc.title}」. ${year}. ${placeOf(doc, e)} 소장. `
    + `${docRef(doc)}${accessed ? `. 열람일 ${accessed}` : ''}`;
}

export function ris(doc, ep) {
  const e = ep || episodeOf(doc);
  const rows = [
    'TY  - MANUSCRIPT',
    `TI  - ${esc(doc.title)}`,
    `PY  - ${doc.year || ''}`,
    `KW  - 고문서`,
    `KW  - ${esc(doc.type || '')}`,
    `DB  - ${PUBLISHER}`,
    `DP  - ${esc(placeOf(doc, e))}`,
    `ID  - ${docRef(doc)}`,
    doc.iiif ? `UR  - ${doc.iiif}` : '',
    doc.viewer ? `L2  - ${doc.viewer}` : '',
    `ER  - `,
  ];
  return rows.filter((r) => r !== '').join('\r\n');
}

export function bibtex(doc, ep) {
  const e = ep || episodeOf(doc);
  const key = `archives_${docRef(doc).replace(/[^A-Za-z0-9]/g, '_')}`;
  const rows = [
    `@misc{${key},`,
    `  title        = {${esc(doc.title)}},`,
    `  year         = {${doc.year || ''}},`,
    `  type         = {${esc(doc.type || '고문서')}},`,
    `  institution  = {${PUBLISHER}},`,
    `  address      = {${esc(placeOf(doc, e))}},`,
    doc.iiif ? `  url          = {${doc.iiif}},` : '',
    `  note         = {${docRef(doc)}${e ? ` · ${e.ep}` : ''}}`,
    '}',
  ];
  return rows.filter(Boolean).join('\n');
}

// 권리 확인에 필요한 사실만 모은다 — "이용 허락이 있다/없다"를 단정하지 않는다.
export function rightsFacts(doc, ep) {
  const e = ep || episodeOf(doc);
  return {
    collection: e ? e.collection || '' : '',
    kind: e ? e.kind || '' : '',
    region: e ? e.region || '' : '',
    manager: e ? e.manager || '' : '',
    viewer: doc.viewer || '',
    iiif: doc.iiif || '',
    exhibit: `${GALLERY}/${e ? e.slug : doc.slug}/`,
    note: '소장처 동의 없이 이미지 재배포·상업 이용은 할 수 없습니다. 이 서버는 열람 경로만 안내하며 이용 허락을 대신하지 않습니다.',
  };
}

// 출처 꾸러미 — MCP 응답·보고서에 그대로 붙일 수 있는 블록.
export function provenanceBlock(doc, ep) {
  const i = iiif(doc, ep);
  const rows = [
    '■ 출처',
    sourceLine(doc, ep),
    '',
    '■ 참고문헌(기관 양식)',
    referenceLine(doc, ep),
    '',
    '■ IIIF',
    i.manifest ? `- 매니페스트(Presentation 3): ${i.manifest}` : '- 매니페스트: 데이터셋에 없음',
    i.page ? `- 원문 이미지(정적 파일): ${i.page}` : '- 원문 이미지: 데이터셋에 없음',
    i.viewer ? `- 소장처 뷰어: ${i.viewer}` : '',
    i.note,
    '',
    '■ 기계 판독용',
    ris(doc, ep),
  ];
  return rows.filter((r) => r !== '').join('\n');
}
