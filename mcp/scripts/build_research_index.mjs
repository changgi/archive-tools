#!/usr/bin/env node
// 고문서 726건 — 인용·연구 메모용 정적 색인을 만든다.
//
//   node mcp/scripts/build_research_index.mjs            # 만들기
//   node mcp/scripts/build_research_index.mjs --check    # 지금 파일이 소스와 같은지 확인(다르면 종료 코드 1)
//
// 두 가지를 낸다.
//   1) presentation/data/cite_index.json — 726건의 서지 정보(정본 제목·연대·유형·소장처·자료ID·뷰어)
//      KCI · BibTeX · RIS 세 형식 인용을 브라우저에서 바로 만들기 위한 작은 색인(약 100KB).
//   2) presentation/data/research/EPxxx-yyy.json — 25편 단위 8묶음. 문서마다 판독문·원문·번역·해제·
//      요약과 빈칸(□) 추정 근거(후보·신뢰도·규칙 근거, ⑨ 미해결 이유 포함)를 담는다.
//      연구 메모(.doc)를 만들 때 필요한 묶음만 내려받는다(가장 큰 묶음도 300KB 안팎).
//
// 빈칸 추정은 MCP 운영 서버와 같은 엔진(mcp/lib/lacuna.js, v1.7.0)을 그대로 불러 계산한다.
// 원문(□)은 고치지 않고 읽기만 한다 — 이 스크립트는 파일을 쓰기만 하고 데이터는 바꾸지 않는다.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeDocument, buildCorpus, buildCitationCorpus, buildTermPools, lacunaPositions, isLegend, BOXES,
} from '../lib/lacuna.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const MCP = join(HERE, '..');
const REPO = join(MCP, '..');
const OUT = join(REPO, 'presentation', 'data');
const CHECK = process.argv.includes('--check');
const BUCKET = 25;

const data = JSON.parse(readFileSync(join(MCP, 'data/curation.json'), 'utf8'));
const keyOf = (d) => (d.ep ? `${d.ep}#${d.o}` : `${d.slug}#${d.o}`);
const docs = data.docs.filter((d) => d.ep && /^EP\.\d{2,3}$/.test(d.ep));
const episodes = new Map(data.episodes.map((e) => [e.ep, e]));
const epNo = (ep) => parseInt(String(ep).replace('EP.', ''), 10);

// 문서마다 하나의 레코드 — 제목은 큐레이션 정본(title), 소장처·지역은 편(episode)에서 온다.
const cite = {};
for (const d of docs) {
  const key = keyOf(d);
  const ep = episodes.get(d.ep) || {};
  let title = d.title || '';
  // 제목이 해·연도로 시작하지 않는 문서(예: '차첩(差帖)－03')는 연도를 앞에 붙여 서지로 읽히게 한다.
  if (title && d.year && !/^\s*\d{4}\s*년/.test(title)) title = d.year + '년 ' + title;
  const rec = {
    t: title,
    y: d.year || 0,
    ty: d.type || '',
    h: ep.holder || ep.collection || '',
    r: ep.region || '',
    ep: d.ep,
    sl: d.slug || '',
    et: ep.title || '',
    vw: d.viewer || '',
  };
  if (d.tdesc) rec.td = d.tdesc;
  cite[key] = rec;
}

// 빈칸(□) 추정 — 운영 서버와 같은 엔진. 편·문서 교차(⑧)와 국역·해제 대조(⑩)를 위해 코퍼스 전체를 한 번 만든다.
const corpus = buildCorpus(data.docs, keyOf);
const cites = buildCitationCorpus();
const pools = buildTermPools(data.docs, keyOf, data.episodes);
const clip = (s, n) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
};

const research = {};
let slotDocs = 0; let slots = 0; let withCands = 0; let unresolved = 0; let legend = 0; let dupe = 0;
for (const d of docs) {
  const key = keyOf(d);
  const buckets = [];
  const bare = (s) => String(s || '').replace(/[\s…·]/g, '');   // 줄바꿈·말줄임만 다른 같은 글자
  for (const field of ['original', 'read']) {
    const text = d[field] || '';
    if (!text || !/[□▢]/.test(text)) continue;
    if (field === 'read' && ((d.read || '') === (d.original || '') || bare(d.read) === bare(d.original))) continue;   // 같은 글자를 두 번 세지 않는다
    for (const pos of lacunaPositions(text, BOXES)) {
      if (isLegend(text, pos)) { legend += 1; continue; }
      buckets.push(field);
      break;
    }
  }
  if (!buckets.length) {
    // □가 없는 문서도 판독·번역·해제는 연구 메모에 실린다 — 빈칸 근거만 비운다.
    research[key] = { rd: d.read || '', or: d.original || '', tr: d.translation || '', nt: d.note || '', sm: d.summary || '', lc: [] };
    continue;
  }
  const items = [];
  const seenSnip = new Set();
  for (const field of buckets) {
    for (const it of analyzeDocument({ doc: d, key, field, corpus, cites, iiif: '', pools })) {
      if (it.legend) { legend += 1; continue; }   // '(□·(?)는 확인 필요)' 같은 범례 줄은 빈칸 자리가 아니다
      const snip = clip(it.snippet, 90);
      // 같은 자리가 원문·판독문에 모두 있으면 한 번만 싣는다 — 연구 메모의 이중 표를 막는다
      if (field === 'read' && seenSnip.has(snip)) { dupe += 1; continue; }
      seenSnip.add(snip);
      const row = {
        f: field === 'read' ? 'read' : 'original',
        p: snip,
        n: it.run,
        c: (it.candidates || []).slice(0, 3).map((c) => ({
          t: c.text,
          s: c.score,
          l: c.confidence,
          b: (c.rules || []).map((r) => clip(r.basis, 120)).filter(Boolean).slice(0, 2),
        })),
      };
      if (it.doc_note_hint) row.w = clip(it.doc_note_hint, 160);
      if (it.unresolved_reason) row.u = { k: it.unresolved_reason.code, l: it.unresolved_reason.label };
      items.push(row);
      slots += 1;
      if (row.c.length) withCands += 1; else unresolved += 1;
    }
  }
  if (!items.length && !(d.read || d.original || d.translation || d.note)) continue;
  if (items.length) slotDocs += 1;
  research[key] = {
    rd: d.read || '',
    or: d.original || '',
    tr: d.translation || '',
    nt: d.note || '',
    sm: d.summary || '',
    lc: items,
  };
}

// 묶음 파일 — 25편 단위. 문서가 없는 묶음은 만들지 않는다.
const shards = new Map();
for (const [key, rec] of Object.entries(research)) {
  const ep = cite[key].ep;
  const start = Math.floor((epNo(ep) - 1) / BUCKET) * BUCKET + 1;
  const id = String(start).padStart(3, '0') + '-' + String(start + BUCKET - 1).padStart(3, '0');
  if (!shards.has(id)) shards.set(id, {});
  shards.get(id)[key] = rec;
}

const today = new Date().toISOString().slice(0, 10);
const lic = '판독·번역·해제 텍스트 CC BY 4.0 · 고문서 이미지는 소장처 동의 필요';
const citeOut = {
  meta: {
    title: '고문서 한 장 — 726건 인용 색인(KCI · BibTeX · RIS)',
    generated_at: today,
    documents: Object.keys(cite).length,
    episodes: new Set(docs.map((d) => d.ep)).size,
    holders: new Set(Object.values(cite).map((r) => r.h)).size,
    source: 'mcp/data/curation.json',
    license: lic,
    note: '제목은 큐레이션 정본, 연대·유형은 문서 메타, 소장처·지역은 편 메타에서 왔습니다. 판독·번역·해제는 사람 대조 전 초안입니다.',
  },
  docs: cite,
};

const files = new Map();
files.set(join(OUT, 'cite_index.json'), JSON.stringify(citeOut) + '\n');
for (const id of [...shards.keys()].sort()) {
  const body = {
    meta: {
      range: `EP.${id.slice(0, 3)}–EP.${id.slice(4)}`,
      docs: Object.keys(shards.get(id)).length,
      engine: 'curation_lacuna v1.7.0 (mcp/lib/lacuna.js)',
      generated_at: today,
      note: '빈칸 후보는 미확정 가설입니다 — 원문 이미지 대조와 사람 검토 없이 인용·간행에 쓰지 않습니다. 원문의 □는 고치지 않았습니다.',
    },
    docs: shards.get(id),
  };
  files.set(join(OUT, 'research', `EP${id}.json`), JSON.stringify(body) + '\n');
}

let different = 0;
for (const [path, text] of files) {
  if (CHECK) {
    const now = existsSync(path) ? readFileSync(path, 'utf8') : '';
    if (now !== text) { console.log('  ✗ ' + relative(REPO, path) + ' 가 소스와 다릅니다'); different += 1; }
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
}

const bytes = [...files.values()].reduce((n, t) => n + Buffer.byteLength(t), 0);
console.log(`${CHECK ? '검사' : '생성'} — 문서 ${Object.keys(cite).length}건 · 인용 색인 ${(Buffer.byteLength(files.get(join(OUT, 'cite_index.json'))) / 1024).toFixed(0)}KB · `
  + `연구 묶음 ${shards.size}개(${Object.keys(research).length}문서, 합계 ${(bytes / 1024 / 1024).toFixed(2)}MB)`);
console.log(`빈칸 — 문서 ${slotDocs}건 · 자리 ${slots}곳(후보 있음 ${withCands} · 미해결 ${unresolved}) · 원문·판독문 중복 ${dupe} · 범례 제외 ${legend}`);
if (CHECK) {
  console.log(different ? `\n불일치 ${different}개 — node mcp/scripts/build_research_index.mjs 로 다시 만드세요.` : `\n전부 일치 ${files.size}개 파일`);
  process.exit(different ? 1 : 0);
}
