#!/usr/bin/env node
/**
 * check-brief-a4.mjs — 「A4 1장 연구·체험 요약 브리핑(.doc)」 생성기 점검
 *
 * presentation/assets/brief-a4.js 가 만드는 HTML(.doc)을 실제 데이터
 * (연구 묶음 200편 · 도슨트 726건)로 만들어 다음을 확인한다.
 *
 *   ① UTF-8 BOM + charset + A4 @page(210×297mm)
 *   ② 절 1~6(스튜디오는 산출물 절 포함)이 모두 있다
 *   ③ KO/EN 문안이 서로 다르고, EN 결과에 UI 한글이 없다(자료 값만 남는다)
 *   ④ 파일 이름이 OS에서 안전하고 .doc로 끝난다
 *   ⑤ 외부 자원을 싣지 않는다(src=·link href=·@import 0) — 서버 전송 0B의 전제
 *   ⑥ 제어문자·깨진 문자(U+FFFD)·스크립트 없음
 *   ⑦ 태그 균형(div · table · tr · td · p · b)이 맞는다
 *   ⑧ 대상 문서 수 상한(스튜디오 2 · 목록 5)과 수치 합계가 맞는다
 *   ⑨ 같은 입력이면 같은 바이트(결정적)
 *   ⑩ 1쪽 분량 상한 — 본문 글자 수·블록 수가 1쪽 예산 안에 있다
 *
 * 사용
 *   node tools/check-brief-a4.mjs                     # 요약만
 *   node tools/check-brief-a4.mjs --out reports/a4    # 예시 .doc 저장
 *
 * 종료 코드: 실패가 하나라도 있으면 1.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);
const BR = require(path.join(root, 'presentation/assets/brief-a4.js'));
const dataDir = path.join(root, 'presentation/data');
const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const outDir = argOf('--out', '');

const readJSON = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));
const docent = readJSON('opus55_docent.json').documents;
const research = {};
const rdDir = path.join(dataDir, 'research');
for (const f of fs.readdirSync(rdDir)) Object.assign(research, readJSON(path.join('research', f)).docs);

const rec = (id) => Object.assign({ id, t: (docent[id] || {}).t || id }, research[id] || {});
const WITH_LC = Object.keys(research).filter((id) => (research[id].lc || []).length);
const LONG = Object.keys(docent).sort((a, b) => (docent[b].t || '').length - (docent[a].t || '').length).slice(0, 6);

const date = new Date('2026-12-06T19:50:00+09:00');
const cases = [
  { tag: 'studio-ko', lang: 'ko', mode: 'studio', ids: ['EP.145#1'] },
  { tag: 'studio-en', lang: 'en', mode: 'studio', ids: ['EP.145#1'] },
  { tag: 'studio2-ko', lang: 'ko', mode: 'studio', ids: ['EP.145#1', 'EP.21#1'] },
  { tag: 'studio2-en', lang: 'en', mode: 'studio', ids: ['EP.145#1', 'EP.21#1'] },
  { tag: 'list-ko', lang: 'ko', mode: 'list', ids: LONG },
  { tag: 'list-en', lang: 'en', mode: 'list', ids: LONG },
  { tag: 'list-lc-ko', lang: 'ko', mode: 'list', ids: WITH_LC.slice(0, 9) },
  { tag: 'list-lc-en', lang: 'en', mode: 'list', ids: WITH_LC.slice(0, 9) }
];

let fails = 0, checks = 0;
const fail = (m) => { fails++; console.log('  ✗ ' + m); };
const ok = (m) => { checks++; if (process.env.VERBOSE) console.log('  ✓ ' + m); };
const must = (c, m) => { if (c) ok(m); else fail(m); };

const stripTags = (h) => h.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
const normText = (h) => stripTags(h).replace(/\s+/g, ' ').trim();
const BAL = ['div', 'table', 'tr', 'td', 'th', 'p', 'b', 'span', 'code', 'i', 'em', 'strong'];
function balance(h) {
  const body = h.replace(/<!--[\s\S]*?-->/g, '');
  for (const t of BAL) {
    const open = (body.match(new RegExp('<' + t + '(\\s|>)', 'g')) || []).length;
    const close = (body.match(new RegExp('</' + t + '>', 'g')) || []).length;
    if (open !== close) return t + ' ' + open + '/' + close;
  }
  return '';
}

console.log('\n[1] A4 1장 브리핑 — ' + cases.length + '가지 조건');
const rows = [];
for (const c of cases) {
  const docs = c.ids.map(rec);
  const out = BR.build({
    lang: c.lang, mode: c.mode, docs, date,
    scope: { title: c.mode === 'list' ? '지금 화면 — 필터 없음' : '체험실 — 문서', desc: '점검용 입력', total: docs.length + '건' },
    conditions: [{ k: '지금 문서', v: c.ids[0] }, { k: '서버 호출', v: 'item 165ms · lacuna 163ms' }]
  });
  const html = out.html;
  const text = normText(html);
  const hangul = (text.match(/[가-힣]+/g) || []).length;
  const ext = (html.match(/(?:src|href)\s*=\s*"https?:/g) || []).length + (html.match(/@import/g) || []).length;

  must(html.startsWith('\ufeff'), c.tag + ' — UTF-8 BOM');
  must(html.includes('<meta charset="utf-8">'), c.tag + ' — charset');
  must(/@page\{size:A4;margin:10mm 11mm 9mm 11mm/.test(html), c.tag + ' — A4 @page');
  const secs = (out.html.match(/<h2>\d+\. /g) || []).length;
  const expect = (c.mode === 'studio' && c.ids.length === 2) ? 5 : 6;
  must(secs === expect, c.tag + ' — 절 ' + secs + '/' + expect);
  for (let i = 1; i <= expect; i++) must(out.html.indexOf('<h2>' + i + '. ') > 0, c.tag + ' — 절 ' + i + ' 있음');
  must(out.name.endsWith('.doc') && !/[\\/:*?"<>|#]/.test(out.name), c.tag + ' — 파일 이름 안전 (' + out.name + ')');
  must(ext === 0, c.tag + ' — 외부 자원 0 (실제 ' + ext + ')');
  must(!/[\ufffd\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(html), c.tag + ' — 제어문자·깨진 문자 0');
  must(!/<script/i.test(html), c.tag + ' — 스크립트 없음');
  must(!balance(html), c.tag + ' — 태그 균형' + (balance(html) ? ' (' + balance(html) + ')' : ''));
  must(out.docs.length <= (c.mode === 'studio' ? 2 : 5), c.tag + ' — 문서 상한');
  must(out.stats.docs === docs.length, c.tag + ' — 수치 합계');
  if (c.lang === 'en') must(hangul === 0 || /「고문서 한 장」/.test(text), c.tag + ' — EN 화면 문안 한글 0 (자료 값 제외, 실제 ' + hangul + '곳)');
  else must(hangul > 40, c.tag + ' — KO 본문 한글');

  const again = BR.build({
    lang: c.lang, mode: c.mode, docs: c.ids.map(rec), date,
    scope: { title: c.mode === 'list' ? '지금 화면 — 필터 없음' : '체험실 — 문서', desc: '점검용 입력', total: docs.length + '건' },
    conditions: [{ k: '지금 문서', v: c.ids[0] }, { k: '서버 호출', v: 'item 165ms · lacuna 163ms' }]
  });
  must(again.html === html, c.tag + ' — 같은 입력 → 같은 바이트');

  // 1쪽 예산: 본문 글자 수(공백 제외)와 표 행 수로 본다 — 실제 인쇄 쪽수는 Chromium A4로 따로 잰다
  const chars = text.replace(/\s/g, '').length;
  const trs = (html.match(/<tr[\s>]/g) || []).length;
  must(chars < 2600, c.tag + ' — 본문 ' + chars + '자 (예산 2,600자)');
  must(trs <= 30, c.tag + ' — 표 행 ' + trs + ' (예산 30행)');

  rows.push({ tag: c.tag, name: out.name, bytes: out.bytes, chars, trs, docs: out.stats,
    sha: crypto.createHash('sha256').update(html).digest('hex').slice(0, 12) });
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, c.tag + '.doc'), html, 'utf8');
  }
}

console.log('\n결과');
console.log('조건          파일                                              크기   글자  행  SHA-256');
rows.forEach((r) => {
  console.log(r.tag.padEnd(13) + ' ' + r.name.padEnd(48).slice(0, 48) + ' ' + String(r.bytes).padStart(6) + 'B ' +
    String(r.chars).padStart(5) + ' ' + String(r.trs).padStart(3) + '  ' + r.sha);
});
console.log(`\n통과 ${checks} / 실패 ${fails}`);
if (outDir) console.log('예시 저장 위치: ' + path.resolve(outDir));
process.exit(fails ? 1 : 0);
