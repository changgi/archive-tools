// 도구가 실제로 내보내는 링크 8종이 지금 열리는지 확인한다.
//
//   node mcp/scripts/ci-links.mjs            # 표본 20문서 × 링크 8종
//   node mcp/scripts/ci-links.mjs --sample 40
//   node mcp/scripts/ci-links.mjs --all      # 748문서 전수(느림, 수동 점검용)
//
// 저장소 파일 검사(ci-verify.mjs)는 저장소 안의 5,968개 파일만 보므로,
// 링크가 가리키는 주소가 죽어 있는 결함(예: IIIF `canvas/1` 404)은 잡지 못했다.
// 이 검사는 데이터에서 문서를 골라 linksOf()가 만든 주소를 실제로 요청한다.
// 판정: 우리 Pages 링크(exhibit·handout·cards·proof·record·IIIF 이미지·매니페스트)는 200이 아니면 실패.
//       자료관 원본 뷰어(archive.aks.ac.kr)는 남의 사이트라, 네트워크 오류·타임아웃은 경고로 남기고
//       주소가 응답했는데 2xx가 아닐 때만 실패로 본다(주소 자체가 틀렸다는 뜻이므로).
import { linksOf, DOCS } from '../lib/core.js';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? Number(process.argv[i + 1]) : dflt;
};
const SAMPLE = process.argv.includes('--all') ? DOCS.length : arg('--sample', 20);
const TIMEOUT = 20000;
const TRIES = 2;

// 표본은 편이 몰리지 않게 저장소 순서를 일정 간격으로 건너뛰며 고른다.
const step = Math.max(1, Math.floor(DOCS.length / SAMPLE));
const picked = [];
for (let i = 0; i < DOCS.length && picked.length < SAMPLE; i += step) picked.push(DOCS[i]);

// 링크 순서와 이름 — 응답에 실제로 나가는 순서대로
const KINDS = [
  ['exhibit', '전시 웹페이지', false],
  ['handout', '수업 활동지', false],
  ['cards', '카드뉴스', false],
  ['proof', '검토지(원문 대조)', false],
  ['record', '기록 꾸러미', false],
  ['iiif', 'IIIF 캔버스 원문 이미지', false],
  ['iiifManifest', 'IIIF 편 매니페스트', false],
  ['viewer', '자료관 원본 뷰어', true], // 외부 사이트 — 네트워크 오류만 경고
];

async function head(url) {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'archive-tools-ci-links/1.0' } });
      if (res.status === 405 || res.status === 501) {
        res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctl.signal, headers: { 'user-agent': 'archive-tools-ci-links/1.0', range: 'bytes=0-1023' } });
      }
      return { status: res.status, ok: res.ok, url: res.url };
    } catch (e) {
      if (attempt === TRIES) return { status: 0, ok: false, error: String(e && e.message || e) };
    } finally {
      clearTimeout(timer);
    }
  }
  return { status: 0, ok: false };
}

const rows = [];
for (const d of picked) {
  const L = linksOf(d);
  const ep = d.ep || d.slug;
  for (const [key, label, soft] of KINDS) {
    const url = L[key];
    if (!url) continue;
    const r = await head(url);
    rows.push({ doc: d.id, ep, key, label, url, soft, ...r });
  }
  process.stderr.write(`  ${rows.at(-1)?.doc || d.id}\r`);
}

const fails = rows.filter((r) => !r.ok && r.status !== 0);
const softFails = rows.filter((r) => !r.ok && r.status === 0 && !r.soft);
const warnings = rows.filter((r) => !r.ok && r.status === 0 && r.soft);

const byKind = new Map();
for (const r of rows) {
  const k = byKind.get(r.key) || { label: r.label, n: 0, ok: 0 };
  k.n++; if (r.ok) k.ok++;
  byKind.set(r.key, k);
}

console.log(`\n링크 검사 — 문서 ${picked.length}건 × 링크 ${[...byKind.keys()].length}종 = 요청 ${rows.length}건`);
for (const [key, k] of byKind) console.log(`  ${k.label.padEnd(26)} ${k.ok}/${k.n}  HTTP 200`);

// 같은 링크가 여러 문서에서 겹치면 한 번만 출력한다(예: 매니페스트는 편 단위).
const shown = new Set();
const report = (list, tag) => {
  for (const r of list) {
    if (shown.has(r.url)) continue;
    shown.add(r.url);
    console.log(`  ${tag} ${r.doc} ${r.label} — ${r.status || r.error || 'no status'} ${r.url}`);
  }
};
report(fails, 'FAIL');
report(softFails, 'FAIL(timeout)');
report(warnings, 'WARN');

if (fails.length || softFails.length) {
  console.error(`\n::error::깨진 링크 ${fails.length + softFails.length}건 — 도구 응답에 나가는 주소가 열리지 않습니다.`);
  process.exit(1);
}
console.log(`\nPASS — 링크 ${rows.length}건 요청, 깨진 링크 0${warnings.length ? ` (자료관 뷰어 네트워크 경고 ${warnings.length}건)` : ''}.`);
