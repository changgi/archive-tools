// 임의 텍스트(text=) 추론의 Python ↔ JS 1:1 대조 — lacuna_infer.py 와 lib/lacuna.js 가
// 같은 글에도 같은 후보·점수·신뢰도·근거를 내는지 확인한다(코퍼스 교차 기준은 「고문서 한 장」 748건).
//
//   node mcp/scripts/lacuna_text_parity.mjs
//   node mcp/scripts/lacuna_text_parity.mjs --python3 /usr/bin/python3 --limit 5
//
// 비교 항목: 줄·열·빈칸 길이·문맥(⟦□⟧)·범례 판정·후보(글자·점수·신뢰도·근거 규칙·코퍼스 출처·전거·병렬).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { DOCS } from '../lib/core.js';
import { analyzeQuery, buildCorpus, buildCitationCorpus, textArgProblem, parseClue } from '../lib/lacuna.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const PY = resolve(ROOT, '../plugins/lacuna-inference/skills/lacuna-inference/scripts/lacuna_infer.py');
const CURATION = join(ROOT, 'data/curation.json');

const arg = (name, fallback = '') => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const python3 = arg('--python3', 'python3');
const limit = Number(arg('--limit', '3'));

// 대표 글 — 규칙 근거만 서는 자리, 코퍼스 교차가 서는 자리, 둘이 함께 서는 자리, 연속 빈칸, 줄바꿈,
// 그리고 ⑥ 잔획·부수 단서(partial_clue)가 맞는 자리·어긋나는 자리·총획만 주는 자리.
const QUERIES = [
  { text: '陰曆八月二十□行 景孝殿忌辰祭', docType: '' },
  { text: '兼□□使爲差定事', docType: '전령' },
  { text: '伏□ 尊照 上狀', docType: '간찰' },
  { text: '贈嘉善大夫 □曹參判兼同知經筵', docType: '' },
  { text: '右謹□ 伏惟 尊體候萬安', docType: '' },
  { text: '崇禎紀元後四乙卯三月□日\n嘉善大夫行龍驤衛副護軍鄭□', docType: '' },
  { text: '陰曆八月二十□行 景孝殿忌辰祭', docType: '', clue: '日' },
  { text: '陰曆八月二十□行 景孝殿忌辰祭', docType: '', clue: '氵' },
  { text: '兼□□使爲差定事', docType: '전령', clue: '사람인변' },
  { text: '崇禎紀元後四乙卯三月□日', docType: '', clue: '1획' },
];

const ref = (d) => (d.ep ? `${d.ep}#${d.o}` : `${d.slug}#${d.o}`);
const corpus = buildCorpus(DOCS, ref);
const cites = buildCitationCorpus();

const sigItems = (items) => items.map((it) => ({
  line: it.line,
  col: it.col,
  run: it.run,
  snippet: it.snippet,
  legend: !!it.legend,
  cands: (it.candidates || []).map((c) => ({
    text: c.text,
    score: Math.round(c.score * 1000) / 1000,
    confidence: c.confidence,
    rules: c.rules.map((r) => r.id).sort(),
    corpus: c.corpus.map((x) => x.doc).sort(),
    loose: (c.loose || []).map((x) => x.doc).sort(),
    wildcard: (c.wildcard || []).map((x) => x.doc).sort(),
    citations: c.citations.map((x) => x.source).sort(),
    parallel: (c.parallel || []).map((x) => x.text).sort(),
    clue_match: c.clue_match === true ? 'T' : (c.clue_match === false ? 'F' : null),
  })),
  clue_mismatch: !!it.clue_mismatch,
}));

const tmp = mkdtempSync(join(tmpdir(), 'lacuna-text-'));
const problems = [];
let compared = 0;
let slots = 0;
let boxes = 0;

QUERIES.forEach(({ text, docType, clue }, n) => {
  const out = join(tmp, `q${n}`);
  const pyArgs = [PY, '--text', text, '--doc-type', docType, '--ref-curation', CURATION,
    '--out', out, '--json-only', '--no-timestamp'];
  if (clue) pyArgs.push('--partial-clue', clue);
  const r = spawnSync(python3, pyArgs, { encoding: 'utf8' });
  if (r.status !== 0) {
    problems.push(`[${n}] Python 실행 실패(status ${r.status}): ${(r.stderr || '').trim().slice(0, 200)}`);
    return;
  }
  const payload = JSON.parse(readFileSync(join(out, 'lacuna_results.json'), 'utf8'));
  const py = sigItems(payload.items || []);
  const js = sigItems(analyzeQuery({ text, docType, corpus, cites, clue: clue ? parseClue(clue) : null }));
  slots += js.length;
  boxes += js.reduce((a, x) => a + x.run, 0);
  if (JSON.stringify(py) !== JSON.stringify(js)) {
    compared += 1;
    const py0 = py[0] && py[0].cands[0] ? `${py[0].cands[0].text}/${py[0].cands[0].score}/${py[0].cands[0].confidence}` : '없음';
    const js0 = js[0] && js[0].cands[0] ? `${js[0].cands[0].text}/${js[0].cands[0].score}/${js[0].cands[0].confidence}` : '없음';
    problems.push(`[${n}] ${text.slice(0, 24)} — py=${py0} js=${js0} (${py.length}자리 vs ${js.length}자리)`);
  } else {
    compared += 1;
    const best = js[0] && js[0].cands[0];
    console.log(`  ✓ ${String(n + 1).padStart(2)}. ${text.slice(0, 22).padEnd(24)} ${clue ? `[${clue}] ` : ''}${js.length}자리 · `
      + (best ? `${best.text}(${best.confidence} ${best.score}) · 코퍼스 ${best.corpus.length}건` : '후보 없음'));
  }
});

// 인자 안내 문구도 두 판이 같은가 — 같은 입력에 같은 한국어 한 줄이 나와야 한다.
const bad = [
  ['', '빈 값'],
  ['   ', '공백만'],
  ['\n\t ', '줄바꿈·탭만'],
  ['陰曆八月二十行', '□ 없음'],
  ['□'.repeat(2001), '2,001자'],
];
for (const [t, label] of bad) {
  const jsMsg = textArgProblem(t);
  const r = spawnSync(python3, [PY, '--text', t, '--out', join(tmp, 'bad'), '--json-only', '--no-timestamp'], { encoding: 'utf8' });
  const pyMsg = (r.stderr || '').trim();
  if (!jsMsg) problems.push(`[${label}] JS 가 거부하지 않음`);
  else if (r.status === 0) problems.push(`[${label}] Python 이 거부하지 않음`);
  else if (pyMsg !== jsMsg) problems.push(`[${label}] 안내 문구 다름\n    py: ${pyMsg.slice(0, 120)}\n    js: ${jsMsg.slice(0, 120)}`);
  else console.log(`  ✓ 안내 문구 일치 — ${label}`);
}

try { rmSync(tmp, { recursive: true, force: true }); } catch { /* 임시 폴더 정리 실패는 무시 */ }

console.log(`\n임의 텍스트 ${QUERIES.length}종 · 빈칸 ${slots}자리(${boxes}자) · 대조 ${compared}건 · 불일치 ${problems.length}건`);
for (const p of problems.slice(0, 10)) console.log(`  ✗ ${p}`);
process.exit(problems.length ? 1 : 0);
