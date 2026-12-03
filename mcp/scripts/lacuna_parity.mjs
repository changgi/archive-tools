// Python ↔ JS 빈칸(□) 추정 엔진 1:1 대조 — `lacuna_infer.py`와 `lib/lacuna.js`가
// 748건 전 문서·전 빈칸에서 같은 결과를 내는지 확인한다.
//
//   python3 plugins/lacuna-inference/skills/lacuna-inference/scripts/lacuna_infer.py \
//       --curation data/curation.json --field both --out /tmp/lacuna --json-only
//   node scripts/lacuna_parity.mjs --python /tmp/lacuna/lacuna_results.json
//
// 비교 항목: 문서 키 · 필드 · 줄 · 열 · 빈칸 길이 · 문맥(⟦□⟧) · 후보(글자·점수·신뢰도·근거 규칙·코퍼스 출처).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOCS, EPISODES } from '../lib/core.js';
import { analyzeDocument, buildCorpus, buildCitationCorpus, buildTermPools } from '../lib/lacuna.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const arg = (name, fallback = '') => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
};

// lacuna_infer.py 의 assign_keys 와 같은 규칙 — 회차 없는 옛 문서는 폴더 이름(slug)#순서, 중복은 ~2
function assignKeys(docs) {
  const keys = [];
  const used = new Map();
  let ps = 0;
  for (const d of docs) {
    let k;
    if (d.ep === null || d.ep === undefined || d.ep === '' || d.ep === 'None') {
      if (d.slug) {
        k = `${d.slug}#${d.o}`;
      } else {
        ps += 1;
        k = `PS#${ps}`;
      }
    } else {
      k = `${d.ep}#${d.o}`;
    }
    if (used.has(k)) {
      used.set(k, used.get(k) + 1);
      k = `${k}~${used.get(k)}`;
    } else {
      used.set(k, 0);
    }
    keys.push(k);
  }
  return keys;
}

const keys = assignKeys(DOCS);
const corpus = buildCorpus(DOCS, (d) => keys[DOCS.indexOf(d)]);
const rawCorpus = buildCorpus(DOCS, (d) => keys[DOCS.indexOf(d)], { clean: false });
const cites = buildCitationCorpus();
const pools = buildTermPools(DOCS, (d) => keys[DOCS.indexOf(d)], EPISODES);

const jsItems = [];
for (let i = 0; i < DOCS.length; i++) {
  const d = DOCS[i];
  if (!/\u25a1|\u25a2/.test(`${d.original || ''}${d.read || ''}`)) continue;
  for (const it of analyzeDocument({
    doc: d, key: keys[i], field: 'all', corpus, cites, rawCorpus, iiif: '', pools,
  })) {
    jsItems.push({
      doc: it.doc,
      field: it.field,
      line: it.line,
      col: it.col,
      run: it.run,
      snippet: it.snippet,
      legend: !!it.legend,
      reason: (it.unresolved_reason || {}).code || '',
      cands: (it.candidates || []).map((c) => ({
        text: c.text,
        score: c.score,
        confidence: c.confidence,
        rules: c.rules.map((r) => r.id).sort(),
        corpus: c.corpus.map((x) => x.doc).sort(),
        loose: (c.loose || []).map((x) => x.doc).sort(),
        wildcard: (c.wildcard || []).map((x) => x.doc).sort(),
        citations: c.citations.map((x) => x.source).sort(),
        parallel: (c.parallel || []).map((x) => x.text).sort(),
      })),
    });
  }
}

const outPath = arg('--out');
if (outPath) writeFileSync(outPath, `${JSON.stringify(jsItems, null, 1)}\n`);

const pyPath = arg('--python');
if (!pyPath) {
  console.log(`JS 항목 ${jsItems.length}건 (${keys.length}문서) — --python 으로 대조할 결과를 주세요.`);
  process.exit(0);
}

const payload = JSON.parse(readFileSync(pyPath, 'utf8'));
const pyItems = payload.items || [];
const sig = (x) => `${x.doc}|${x.field}|${x.line}|${x.col}|${x.run}`;
const pyMap = new Map(pyItems.map((x) => [sig(x), x]));
const jsMap = new Map(jsItems.map((x) => [sig(x), x]));

const problems = [];
const onlyPy = [...pyMap.keys()].filter((k) => !jsMap.has(k));
const onlyJs = [...jsMap.keys()].filter((k) => !pyMap.has(k));
if (onlyPy.length) problems.push(`Python에만 있는 빈칸 ${onlyPy.length}건: ${onlyPy.slice(0, 5).join(', ')}`);
if (onlyJs.length) problems.push(`JS에만 있는 빈칸 ${onlyJs.length}건: ${onlyJs.slice(0, 5).join(', ')}`);

const norm2 = (n) => Math.round(n * 1000) / 1000;
let compared = 0;
for (const [k, py] of pyMap) {
  const js = jsMap.get(k);
  if (!js) continue;
  compared += 1;
  if (py.snippet !== js.snippet) problems.push(`${k} 문맥 다름: py=${py.snippet} js=${js.snippet}`);
  if (!!py.legend !== js.legend) problems.push(`${k} 범례 판정 다름`);
  if (((py.unresolved_reason || {}).code || '') !== js.reason) {
    problems.push(`${k} 후보 없음 이유 다름: py=${(py.unresolved_reason || {}).code || '-'} js=${js.reason || '-'}`);
  }
  const pc = (py.candidates || []).map((c) => ({
    text: c.text,
    score: norm2(c.score),
    confidence: c.confidence,
    rules: c.rules.map((r) => r.id).sort(),
    corpus: c.corpus.map((x) => x.doc).sort(),
    loose: (c.loose || []).map((x) => x.doc).sort(),
    wildcard: (c.wildcard || []).map((x) => x.doc).sort(),
    citations: c.citations.map((x) => x.source).sort(),
    parallel: (c.parallel || []).map((x) => x.text).sort(),
  }));
  if (JSON.stringify(pc) !== JSON.stringify(js.cands)) {
    const p0 = pc[0] ? `${pc[0].text}/${pc[0].score}/${pc[0].confidence}` : '없음';
    const j0 = js.cands[0] ? `${js.cands[0].text}/${js.cands[0].score}/${js.cands[0].confidence}` : '없음';
    problems.push(`${k} 후보 다름: py=${p0} js=${j0}`);
  }
}

const docsWith = new Set(jsItems.map((x) => x.doc)).size;
const cands = jsItems.filter((x) => x.cands.length).length;
console.log(`문서 ${keys.length} · □가 있는 문서 ${docsWith} · 빈칸 ${jsItems.length} · 후보 있는 빈칸 ${cands}`);
console.log(`대조 ${compared}건 · 불일치 ${problems.length}건`);
for (const p of problems.slice(0, 20)) console.log(`  ✗ ${p}`);
process.exit(problems.length ? 1 : 0);
