#!/usr/bin/env node
/**
 * check-student-report.mjs — 「탐구 활동 수료증·요약서(.doc)」 · 「즐겨찾기 문헌 묶음 요약서(.doc)」 생성기 점검
 *
 * presentation/assets/student-report.js 가 만드는 WordprocessingML 2003 문자열을
 * 실제 데이터(체험실 퀴즈 8문항 · 도슨트 726건)로 만들어 다음을 확인한다.
 *
 *   ① UTF-8 BOM + XML 선언 + Word 2003 네임스페이스
 *   ② A4(w:pgSz 11906×16838) · 바탕체 · sectPr 1개
 *   ③ 필수 절(수료증 · 활동 요약 · 문항별 결과 · 다시 볼 문항)이 모두 있다
 *   ④ 수료증은 2쪽 — 페이지 나눔 1개, 퀴즈 8문항이 모두 표에 실린다
 *   ⑤ 점수 계산(정답 100 · 부분 50)과 맞힌 빈칸 수가 성적과 일치한다
 *   ⑥ 태그 균형(w:p · w:tbl · w:tr · w:tc · w:r) · 제어문자·스크립트 없음
 *   ⑦ 같은 입력이면 같은 바이트(결정적) — 다만 발급일은 넘긴 date를 쓴다
 *   ⑧ 파일 이름이 OS에서 안전하고 .doc로 끝난다
 *   ⑨ 이름·제목의 &, <, > 가 XML로 새지 않는다
 *   ⑩ 즐겨찾기 요약서 — 비교표 n행 · 문헌 카드 n장 · 같은 점과 다른 점
 *
 * 사용
 *   node tools/check-student-report.mjs                     # 요약만
 *   node tools/check-student-report.mjs --out reports/sr     # 예시 .doc 저장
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
const SR = require(path.join(root, 'presentation/assets/student-report.js'));
const dataDir = path.join(root, 'presentation/data');
const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const outDir = argOf('--out', '');

const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
const docent = readJSON('opus55_docent.json');
const glossary = readJSON('opus55_glossary.json');
const dist = readJSON('opus55_distribution.json');

let fails = 0, checks = 0;
const fail = (msg) => { fails++; console.log('  ✗ ' + msg); };
const ok = () => { checks++; };
const must = (cond, msg) => { if (cond) ok(); else fail(msg); };

// ── 태그 균형(아주 작은 검사기) ─────────────────────────────────────────
const VOID = new Set(['w:br', 'w:tab', 'w:keepNext', 'w:b', 'w:b-cs', 'w:i', 'w:i-cs', 'w:doNotOptimizeForBrowser',
  'w:widowControl', 'w:pageBreakBefore', 'wx:sect']);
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

// ── 체험실 퀴즈 8문항(studio.html의 QUIZ)을 실제 값으로 읽는다 ───────────
function readQuiz() {
  const html = fs.readFileSync(path.join(root, 'presentation/studio.html'), 'utf8');
  const m = html.match(/var QUIZ = (\[[\s\S]*?\n  \]);/);
  if (!m) throw new Error('studio.html에서 QUIZ 배열을 찾지 못했습니다');
  // eslint-disable-next-line no-new-func
  return new Function('return ' + m[1])();
}
const QUIZ = readQuiz();

function resultsFor(mode) {
  return QUIZ.map((q, i) => {
    let pick = q.fb.ch, verdict = 'ok', ans = q.fb.ch;
    if (mode === 'mixed') {
      if (i === 3) { pick = '一'; verdict = 'no'; }
      else if (i === 5 || i === 6) { pick = (q.dist || [''])[0]; verdict = 'part'; }
      else if (i === 7) { pick = '雪'; verdict = 'no'; }
    } else if (mode === 'wrong') { pick = (q.dist || [''])[0]; verdict = 'no'; }
    return {
      id: q.id, title: q.title, meta: q.meta || '', pick: pick, verdict: verdict,
      ans: ans, level: q.fb.level, score: q.fb.score,
      why: ['② ' + (q.key || '') + ' 정형 — 같은 코퍼스의 용례와 맞물립니다', '④ 코퍼스 교차 4건'],
      chans: q.chans || ['②']
    };
  });
}

const date = new Date('2026-12-06T14:05:00+09:00');

function verifyQuiz(label, res, opts) {
  const xml = res.xml;
  const bom = SR.withBom(xml);
  must(bom.startsWith('\ufeff'), label + ' : UTF-8 BOM');
  must(xml.startsWith('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'), label + ' : XML 선언');
  must(xml.includes('<?mso-application progid="Word.Document"?>'), label + ' : Word 2003 progid');
  must(xml.includes('xmlns:w="http://schemas.microsoft.com/office/word/2003/wordml"'), label + ' : WordML 네임스페이스');
  must(xml.includes('<w:pgSz w:w="11906" w:h="16838"/>'), label + ' : A4 용지');
  must(xml.includes('w:eastAsia="바탕"'), label + ' : 바탕체(eastAsia)');
  must(counts(xml, 'w:sectPr')[0] === 1, label + ' : sectPr 1개');
  must((xml.match(/<w:pageBreakBefore\/>/g) || []).length === 1, label + ' : 페이지 나눔 1개(A4 2쪽)');
  const bal = tagBalance(xml);
  must(!bal, label + ' : 태그 균형' + (bal ? ' — ' + bal : ''));
  ['w:p', 'w:tbl', 'w:tr', 'w:tc', 'w:r'].forEach((t) => {
    const [o, c] = counts(xml, t);
    must(o === c && o > 0, `${label} : ${t} 열고 닫음 ${o}/${c}`);
  });
  must(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(xml), label + ' : 제어문자 없음');
  must(!/<script|onload=|javascript:/i.test(xml), label + ' : 스크립트 없음');
  ['고 문 서 탐 구 활 동  수 료 증', '1. 활동 요약', '2. 탐구 문헌과 문항별 결과', '3. 다시 볼 문항 — 근거 사유',
    '내가 고른 근거 · 배운 점', '다음에 읽어 볼 문헌과 까닭'].forEach((t) => must(xml.includes(t), label + ' : 절 「' + t + '」'));
  must(/\.doc$/.test(res.filename) && !/[\\/:*?"<>|\s]/.test(res.filename), label + ' : 파일 이름 안전 — ' + res.filename);
  must(res.total === 8, label + ' : 8문항');
  must(res.ok + res.part + res.no === 8, label + ' : 정답+부분+오답 = 8');
  must(res.score === res.ok * 100 + res.part * 50, label + ' : 점수 계산(정답 100·부분 50)');
  must(res.max === 800, label + ' : 만점 800');
  // 문항 8건이 표와 수료증 모두에 실린다 (자료ID로 확인)
  QUIZ.forEach((q) => must(xml.includes(SR._xesc(q.id)), label + ' : 자료ID ' + q.id));
  must((xml.match(/<w:tr>/g) || []).length >= 9, label + ' : 문항 표 8행 이상');
  const again = SR.buildQuizReport({
    results: opts.results, student: opts.student, seconds: opts.seconds,
    live: opts.live, total: 8, date: opts.date
  });
  must(again.xml === xml, label + ' : 결정적(두 번 생성 동일)');
  const bytes = Buffer.byteLength(bom, 'utf8');
  must(bytes > 30000 && bytes < 260000, label + ' : 분량 ' + bytes + 'B (30~260KB)');
  return { label, filename: res.filename, bytes, ok: res.ok, part: res.part, no: res.no, score: res.score, acc: res.acc };
}

console.log('\n[1] 탐구 활동 수료증·요약서 — 3가지 채점 상황 (8문항)');
const quizRuns = [];
[
  { mode: 'perfect', label: '전부 정답', student: { name: '김고문', org: '○○중학교 2학년 3반' }, seconds: 191, live: 8 },
  { mode: 'mixed', label: '섞임 4·2·2', student: { name: '이탐구', org: '△△고등학교 1학년' }, seconds: 233, live: 8 },
  { mode: 'wrong', label: '이름 없음·전부 오답', student: { name: '', org: '' }, seconds: 97, live: 3 }
].forEach((sc) => {
  const results = resultsFor(sc.mode);
  const opts = { results, student: sc.student, seconds: sc.seconds, live: sc.live, date };
  const res = SR.buildQuizReport(opts);
  const r = verifyQuiz(sc.label, res, opts);
  quizRuns.push(r);
  // 점수 기대값
  const expOk = results.filter((x) => x.verdict === 'ok').length;
  must(res.ok === expOk, sc.label + ' : 정답 수 일치');
  if (!sc.student.name) must(res.xml.includes('이름 미기재'), sc.label + ' : 이름 없으면 「이름 미기재」');
  if (sc.student.name) must(res.xml.includes('김고문') || res.xml.includes('이탐구'), sc.label + ' : 이름 인쇄');
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, res.filename), SR.withBom(res.xml), 'utf8');
  }
});

// 이름·제목의 XML 위험 문자
console.log('\n[2] XML 이스케이프 — 이름·문서명에 & < > "');
const risky = SR.buildQuizReport({
  results: [{ id: 'EP.99#9', title: 'A&B <차첩> "03"', meta: '1705 · 차첩 · 집', pick: '<&>', verdict: 'no', ans: '日', level: '낮음', score: '0.2', why: ['② <근거> & 확인'], chans: ['②'] }],
  student: { name: 'A&B <김> "고"', org: 'X&Y' }, seconds: 30, live: 1, total: 1, date
});
must(!/<t[^>]*>[^<]*&(?!amp;|lt;|gt;|quot;)/.test(risky.xml), '이스케이프 : &가 그대로 남지 않음');
must(risky.xml.includes('A&amp;B'), '이스케이프 : & → &amp;');
must(risky.xml.includes('&lt;차첩&gt;'), '이스케이프 : < > → &lt; &gt;');
must(tagBalance(risky.xml) === '', '이스케이프 : 태그 균형(위험 문자 뒤에도)');

// ── 즐겨찾기 문헌 묶음 요약서 ───────────────────────────────────────────
console.log('\n[3] 즐겨찾기 문헌 묶음 요약서');
function favDoc(id) {
  const d = (docent.documents || {})[id] || {};
  const m = (dist.docs || {})[id] || [];
  const g = (glossary.documents || {})[id] || {};
  const ep = String(id).split('#')[0];
  return {
    id, t: d.t || g.title || id, e: d.e || [], p: d.p || '', q: d.q || '', ep: ep,
    epTitle: ((docent.episodes || {})[ep] || {}).title || '',
    dist: {
      year: m[3] || 0,
      type: ((dist.types || [])[m[1]] || {}).n || g.type || '',
      holder: ((dist.holders || [])[m[2]] || {}).n || ((docent.episodes || {})[ep] || {}).holder || ''
    },
    terms: (g.terms || []).slice(0, 3)
  };
}
const favIds = ['EP.01#1', 'EP.21#1', 'EP.24#2', 'EP.145#1', 'EP.132#1', 'EP.97#1'];
[6, 1].forEach((n) => {
  const docs = favIds.slice(0, n).map(favDoc);
  const label = '즐겨찾기 ' + n + '건';
  const res = SR.buildFavReport({ docs, date });
  const xml = res.xml;
  must(SR.withBom(xml).startsWith('\ufeff'), label + ' : UTF-8 BOM');
  must(xml.includes('<w:pgSz w:w="11906" w:h="16838"/>'), label + ' : A4 용지');
  must(counts(xml, 'w:sectPr')[0] === 1, label + ' : sectPr 1개');
  must(tagBalance(xml) === '', label + ' : 태그 균형');
  ['1. 즐겨찾기 문헌 한눈에 — 비교표', '2. 문헌별 카드', '3. 같은 점과 다른 점 — 스스로 정리',
    '내가 찾은 공통점과 차이점', '이 묶음으로 더 알아보고 싶은 것'].forEach((t) => must(xml.includes(t), label + ' : 절 「' + t + '」'));
  must((xml.match(/카드 \d+  /g) || []).length === n, label + ' : 문헌 카드 ' + n + '장');
  must(res.docs === n, label + ' : 결과 docs ' + n);
  docs.forEach((d) => must(xml.includes(SR._xesc(d.id)), label + ' : 자료ID ' + d.id));
  must(/\.doc$/.test(res.filename) && !/[\\/:*?"<>|\s]/.test(res.filename), label + ' : 파일 이름 안전 — ' + res.filename);
  const again = SR.buildFavReport({ docs, date });
  must(again.xml === xml, label + ' : 결정적(두 번 생성 동일)');
  const bytes = Buffer.byteLength(SR.withBom(xml), 'utf8');
  must(bytes > 8000 && bytes < 400000, label + ' : 분량 ' + bytes + 'B');
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, res.filename), SR.withBom(res.xml), 'utf8');
  }
});
// 빈 목록이어도 터지지 않는다(화면에서는 막지만, 계약으로 확인)
const emptyFav = SR.buildFavReport({ docs: [], date });
must(emptyFav.docs === 0 && emptyFav.xml.includes('1. 즐겨찾기 문헌 한눈에 — 비교표'), '즐겨찾기 0건 : 빈 묶음도 문서 구조 유지');

// ── 요약 ────────────────────────────────────────────────────────────────
console.log('\n생성 결과');
console.log('상황                       정답 부분 오답  점수  정답률   크기   파일');
quizRuns.forEach((r) => {
  console.log(`${r.label.padEnd(24)} ${String(r.ok).padStart(3)} ${String(r.part).padStart(3)} ${String(r.no).padStart(3)} ${String(r.score).padStart(5)} ${String(r.acc + '%').padStart(6)} ${String(r.bytes).padStart(7)}B  ${r.filename}`);
});
console.log(`\n통과 ${checks} / 실패 ${fails}`);
if (outDir) console.log('예시 저장 위치: ' + path.resolve(outDir));
process.exit(fails ? 1 : 0);
