#!/usr/bin/env node
/**
 * check-lesson-plan.mjs — 「교사용 수업 지도안(.doc)」 생성기 점검
 *
 * presentation/assets/lesson-plan.js 가 만드는 WordprocessingML 2003 문자열을
 * 실제 데이터(코스 20선 · 고문서 726건 · 어휘 · 퀴즈)로 만들어 다음을 확인한다.
 *
 *   ① UTF-8 BOM + XML 선언 + Word 2003 네임스페이스
 *   ② A4 용지(w:pgSz 11906×16838) · 바탕체 · sectPr 하나
 *   ③ 필수 절(1~7장/1~8장)이 모두 있다
 *   ④ 코스 지도안은 카드 10장 · 시간 합 50분
 *   ⑤ 태그 균형(w:p · w:tbl · w:tr · w:tc · w:r)
 *   ⑥ 제어문자·스크립트·닫히지 않은 태그 없음
 *   ⑦ 같은 입력이면 같은 바이트(결정적)
 *   ⑧ 파일 이름이 OS에서 안전하고 .doc로 끝난다
 *
 * 사용
 *   node tools/check-lesson-plan.mjs                      # 요약만
 *   node tools/check-lesson-plan.mjs --out reports/lp      # 예시 .doc 저장
 *   node tools/check-lesson-plan.mjs --course 1 --item EP.145#1 --out reports/lp
 *
 * 종료 코드: 실패가 하나라도 있으면 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const LP = require(path.join(root, 'presentation/assets/lesson-plan.js'));
const dataDir = path.join(root, 'presentation/data');

const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const outDir = argOf('--out', '');
const onlyCourse = argOf('--course', '');
const onlyItem = argOf('--item', '');

const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
const docent = readJSON('opus55_docent.json');
const courses = readJSON('opus55_courses.json');
const edu = readJSON('opus55_edu.json');
const glossary = readJSON('opus55_glossary.json');
const dist = readJSON('opus55_distribution.json');
const curation = JSON.parse(fs.readFileSync(path.join(root, 'mcp/data/curation.json'), 'utf8'));

let fails = 0, checks = 0;
const fail = (msg) => { fails++; console.log('  ✗ ' + msg); };
const ok = (msg) => { checks++; if (process.env.VERBOSE) console.log('  ✓ ' + msg); };
const must = (cond, msg) => { if (cond) ok(msg); else fail(msg); };

// ── 태그 균형(아주 작은 검사기) ─────────────────────────────────────────
const VOID = new Set(['w:br', 'w:tab', 'w:keepNext', 'w:b', 'w:b-cs', 'w:i', 'w:i-cs', 'w:doNotOptimizeForBrowser',
  'w:widowControl', 'wx:sect']);
function tagBalance(xml) {
  const stack = [];
  const re = /<\/?([A-Za-z0-9:_-]+)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(xml))) {
    const [full, name, , selfClose] = m;
    if (full.startsWith('<?')) continue;
    if (selfClose === '/' || VOID.has(name)) continue;
    if (full[1] === '/') {
      const top = stack.pop();
      if (top !== name) return `닫는 태그 불일치: </${name}> (기대 </${top}>)`;
    } else stack.push(name);
  }
  return stack.length ? '닫히지 않은 태그: ' + stack.slice(-3).join(' > ') : '';
}
function counts(xml, tag) {
  const o = (xml.match(new RegExp('<' + tag + '(?=[\\s>/])', 'g')) || []).length;
  const c = (xml.match(new RegExp('</' + tag + '>', 'g')) || []).length;
  return [o, c];
}

const REQUIRED = {
  course: ['1. 수업 설계 개요', '2. 10선 요약 카드북', '3. 50분 교수·학습 과정안', '4. 학생 발문과 모범 답안',
    '5. 어휘 풀이', '6. 평가와 기록', '7. 유의 사항과 출처', '도입 5분·전개 35분·정리 10분', '성취기준'],
  item: ['1. 한 장으로 하는 50분 설계', '2. 1분 해설 카드', '3. 50분 교수·학습 과정안', '4. 빈칸(□) 추정 활동',
    '5. 어휘 풀이', '6. 학생 발문과 모범 답안', '7. 평가와 기록', '도입 5분·전개 35분·정리 10분', '성취기준']
};

function verify(kind, res, label) {
  const xml = res.xml;
  must(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'), label + ' : XML 선언');
  must(xml.includes('<?mso-application progid="Word.Document"?>'), label + ' : Word 2003 progid');
  must(xml.includes('xmlns:w="http://schemas.microsoft.com/office/word/2003/wordml"'), label + ' : WordML 네임스페이스');
  must(xml.includes('<w:pgSz w:w="11906" w:h="16838"/>'), label + ' : A4 용지');
  must(xml.includes('w:eastAsia="바탕"'), label + ' : 바탕체(eastAsia)');
  must(counts(xml, 'w:sectPr')[0] === 1, label + ' : sectPr 1개');
  const bal = tagBalance(xml);
  must(!bal, label + ' : 태그 균형' + (bal ? ' — ' + bal : ''));
  ['w:p', 'w:tbl', 'w:tr', 'w:tc', 'w:r'].forEach((t) => {
    const [o, c] = counts(xml, t);
    must(o === c && o > 0, `${label} : ${t} 열고 닫음 ${o}/${c}`);
  });
  must(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(xml), label + ' : 제어문자 없음');
  must(!/<script|onload=|javascript:/i.test(xml), label + ' : 스크립트 없음');
  REQUIRED[kind].forEach((t) => must(xml.includes(t), label + ' : 절 「' + t + '」'));
  must(/\.doc$/.test(res.filename) && !/[\\/:*?"<>|\s]/.test(res.filename), label + ' : 파일 이름 안전');
  must(res.minutes === 50, label + ' : 수업 시간 50분');
  if (kind === 'course') {
    must(res.cards === 10, label + ' : 카드 10장 (실제 ' + res.cards + ')');
    const cardHeads = (xml.match(/카드 \d+/g) || []).length;
    must(cardHeads >= 10, label + ' : 카드 머리글 10개 이상 (' + cardHeads + ')');
    must(xml.includes('1906') || /년/.test(xml), label + ' : 연대 표기');
  }
  // 결정성 — 두 번 만들면 같은 바이트
  const again = kind === 'course'
    ? LP.buildCourse({ course: res._course, docent, edu, glossary, dist, date: res._date })
    : LP.buildItem({ item: res._item, edu, glossary, lacuna: res._lacuna, date: res._date });
  must(again.xml === xml, label + ' : 결정적(두 번 생성 동일)');
  const size = Buffer.byteLength(xml, 'utf8');
  must(size > 12000, label + ' : 본문 분량 ' + size + 'B (>12KB)');
  return { label, kind, filename: res.filename, bytes: size, cards: res.cards, terms: res.terms, quizzes: res.quizzes };
}

const date = new Date('2026-12-06T09:50:00+09:00');
const results = [];

// ── 코스 지도안 ─────────────────────────────────────────────────────────
const courseList = (courses.courses || []).filter((c) => !onlyCourse || String(c.no) === String(onlyCourse));
console.log(`\n[1] 테마 코스 지도안 — ${courseList.length}개 코스`);
for (const c of courseList) {
  const res = LP.buildCourse({ course: c, docent, edu, glossary, dist, date });
  res._course = c; res._date = date;
  results.push(verify('course', res, `코스 ${c.no}`));
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, res.filename), '\ufeff' + res.xml, 'utf8');
  }
}

// ── 문서(1건) 지도안 ────────────────────────────────────────────────────
// 운영 서버 curation_item 응답과 같은 모양으로 큐레이션 데이터에서 만든다.
function itemFromCuration(id) {
  const d = (curation.docs || []).find((x) => x.ep + '#' === id.slice(0, id.indexOf('#') + 1) || x.id === id);
  const doc = d || (curation.docs || [])[0];
  const ep = doc.ep;
  const idx = String(doc.o || 1);
  return {
    id: doc.ep + '#' + idx,
    episode: doc.ep,
    year: String(doc.year || ''),
    type: doc.type || '',
    name: doc.title || '',
    place: doc.collection || doc.holder || '한국학중앙연구원 한국고문서자료관',
    people: (doc.persons || []).join(', '),
    reading: doc.read || '',
    original: doc.original || '',
    translation: doc.translation || '',
    note: doc.note || '',
    summary: doc.summary || '',
    story: doc.story || ''
  };
}
const lacunaSample = {
  items: [
    { where: '전령', ctx: '禁軍兼□□使 爲有矣', cands: [{ ch: '防', score: 0.82, level: '높음', reasons: ['① 관용구·투식', '④ 코퍼스 교차'] }, { ch: '禦', score: 0.61, level: '중간', reasons: ['④'] }] },
    { where: '본문 3행', ctx: '以爲□後考', cands: [{ ch: '日', score: 0.44, level: '낮음', reasons: ['⑦ 문서 내부 대조'] }] }
  ]
};
const itemIds = onlyItem ? [onlyItem] : ['EP.01#1', 'EP.142#1', 'EP.145#1'];
console.log(`\n[2] 고문서 한 장 지도안 — ${itemIds.length}건`);
for (const id of itemIds) {
  const item = itemFromCuration(id);
  const res = LP.buildItem({ item, edu, glossary, lacuna: lacunaSample, date });
  res._item = item; res._lacuna = lacunaSample; res._date = date;
  results.push(verify('item', res, id));
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, res.filename), '\ufeff' + res.xml, 'utf8');
  }
}

// ── 요약 ────────────────────────────────────────────────────────────────
console.log('\n생성 결과');
console.log('종류   대상                     카드 어휘 퀴즈   크기   파일');
results.forEach((r) => {
  console.log(`${r.kind === 'course' ? '코스 ' : '문서 '} ${r.label.padEnd(22)} ${String(r.cards).padStart(4)} ${String(r.terms).padStart(4)} ${String(r.quizzes).padStart(4)} ${String(r.bytes).padStart(7)}B  ${r.filename}`);
});
console.log(`\n통과 ${checks} / 실패 ${fails}`);
if (outDir) console.log('예시 저장 위치: ' + path.resolve(outDir));
process.exit(fails ? 1 : 0);
