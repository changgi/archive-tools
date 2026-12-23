#!/usr/bin/env node
// archive-tools MCP 정적 검증 — 데이터셋·도구 정의·예절(UA)·크기 규칙을 실행 없이 확인한다.
//   node mcp/scripts/ci-verify.mjs   (실패하면 종료 코드 1)
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { LACUNA_PATTERNS } from '../lib/lacuna_rules.js';
import { analyzeDocument, analyzeQuery, buildCorpus, buildCitationCorpus, buildTermPools, textArgProblem, parseClue } from '../lib/lacuna.js';
import { SKILLS, SKILL_IDS } from '../skills/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..'); // mcp/
const REPO = join(ROOT, '..'); // archive-tools/
const fails = [];
const oks = [];
const ok = (msg) => oks.push(msg);
const bad = (msg) => fails.push(msg);

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

// 1) 데이터셋이 저장소 산출물과 같은 수치인가
const data = readJson(join(ROOT, 'data/curation.json'));
const analysis = readJson(join(REPO, 'examples/analysis-data.json'));
const c = data.counts;
c.episodes === analysis.eps ? ok(`편 ${c.episodes}`) : bad(`편 수 ${c.episodes} ≠ analysis ${analysis.eps}`);
c.docs === analysis.docs ? ok(`문서 ${c.docs}`) : bad(`문서 수 ${c.docs} ≠ analysis ${analysis.docs}`);
c.collections === analysis.colls ? ok(`소장처 ${c.collections}`) : bad(`소장처 ${c.collections} ≠ ${analysis.colls}`);
c.hanja === analysis.han ? ok(`판독 한자 ${c.hanja}`) : bad(`한자 ${c.hanja} ≠ ${analysis.han}`);
c.quotes_series === analysis.quotes.length ? ok(`인용 ${c.quotes_series}`) : bad(`인용 ${c.quotes_series} ≠ ${analysis.quotes.length}`);
c.span[0] === analysis.span[0] && c.span[1] === analysis.span[1] ? ok(`연대 ${c.span.join('–')}`) : bad(`연대 ${c.span} ≠ ${analysis.span}`);

// 2) 문서·인용·인물 참조가 성립하는가
const docs = data.docs;
let badDoc = 0;
for (const d of docs) {
  if (!d.id || !d.title || !d.slug || !d.o) badDoc++;
  if (d.ep && !/^EP\.\d{2,3}$/.test(d.ep)) badDoc++;
}
badDoc ? bad(`문서 필드 이상 ${badDoc}건`) : ok(`문서 ${docs.length}건 필드 정상`);
const qBad = data.quotes.filter((q) => !q.h || typeof q.d !== 'number' || q.d < 0 || q.d >= docs.length).length;
qBad ? bad(`인용 참조 이상 ${qBad}건`) : ok(`인용 ${data.quotes.length}곳 참조 정상`);
const pBad = data.people.filter(([n, idx]) => !n || !idx.length || idx.some((i) => i < 0 || i >= docs.length)).length;
pBad ? bad(`인물 참조 이상 ${pBad}건`) : ok(`인물 ${data.people.length}명 참조 정상`);
const dup = new Set();
let dupN = 0;
for (const d of docs) {
  for (const k of [`${d.slug}#${d.o}`]) {
    if (dup.has(k)) dupN++;
    dup.add(k);
  }
}
dupN ? bad(`편·순서 중복 ${dupN}건`) : ok('편·순서 고유');

// 3) 문서 유형 사전
const gl = readJson(join(ROOT, 'data/glossary.json'));
gl.glossary.length >= 50 ? ok(`문서 유형 사전 ${gl.glossary.length}항목`) : bad(`문서 유형 사전 ${gl.glossary.length}항목(50 미만)`);
gl.glossary.every((t) => t.term && t.meaning) ? ok('사전 항목 완전') : bad('사전 항목 누락');

// 4) 소장처 스냅숏
const cat = readJson(join(ROOT, 'data/aks_catalog.json'));
cat.collections.length >= 100 ? ok(`소장처 목록 ${cat.collections.length}곳`) : bad(`소장처 목록 ${cat.collections.length}곳(100 미만)`);
cat.collections.every((x) => x.name && x.data_url && x.group) ? ok('소장처 항목 완전') : bad('소장처 항목 누락');

// 5) 도구 정의 — 14 + 계층 3 = 17종 · 이름 고유 · 읽기 전용 표시 · Tool Search 인덱스 이름 일치 · summary_only 9종
const route = readFileSync(join(ROOT, 'app/api/[transport]/route.js'), 'utf8');
const layerSrc = readFileSync(join(ROOT, 'harness/register.mjs'), 'utf8');
const registerLayersWired = /registerLayers\(server\)/.test(route);
const routeNames = [...route.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
const layerNames = [...layerSrc.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
const names = [...routeNames, ...layerNames];
routeNames.length === 14 ? ok(`기본 도구 ${routeNames.length}종(route.js)`) : bad(`기본 도구 ${routeNames.length}종(14 아님): ${routeNames.join(',')}`);
JSON.stringify(layerNames) === JSON.stringify(['curation_skill', 'curation_script', 'curation_harness'])
  ? ok(`계층 도구 ${layerNames.length}종(harness/register.mjs)`)
  : bad(`계층 도구 선언 불일치: ${JSON.stringify(layerNames)}`);
names.length === 17 ? ok(`도구 합계 ${names.length}종`) : bad(`도구 합계 ${names.length}종(17 아님): ${names.join(',')}`);
const indexSrc = readFileSync(join(ROOT, 'lib/tool_index.js'), 'utf8');
const idxNames = [...indexSrc.matchAll(/name: '([a-z_]+)'/g)].map((m) => m[1]);
JSON.stringify([...idxNames].sort()) === JSON.stringify([...names].sort())
  ? ok(`Tool Search 인덱스 이름 == 도구 ${names.length}종`) : bad(`Tool Search 인덱스 불일치 — index만: ${idxNames.filter((n) => !names.includes(n))} · 도구만: ${names.filter((n) => !idxNames.includes(n))}`);
const SUM_TOOLS = ['curation_search', 'curation_people', 'curation_timeline', 'curation_quotes', 'doc_type', 'curation_lacuna', 'aks_catalog', 'aks_find', 'aks_manifest'];
SUM_TOOLS.every((n) => new RegExp(`server\\.tool\\('${n}'[\\s\\S]*?summary_only:\\s*z\\.boolean\\(\\)\\.default\\(false\\)`).test(route))
  ? ok(`summary_only ${SUM_TOOLS.length}종 선언(Code Execution 요약 · 기본 false)`) : bad(`summary_only 누락: ${SUM_TOOLS.filter((n) => !new RegExp(`server\\.tool\\('${n}'[\\s\\S]*?summary_only:\\s*z\\.boolean\\(\\)\\.default\\(false\\)`).test(route)).join(',')}`);
route.includes("server.tool('search_tools'") && route.includes('formatSearchResult(query, category, limit)') ? ok('search_tools → formatSearchResult') : bad('search_tools 미연결');
new Set(names).size === names.length ? ok('도구 이름 고유') : bad('도구 이름 중복');
names.includes('curation_lacuna') ? ok('curation_lacuna 포함') : bad('curation_lacuna 없음');
// 도구 annotation — readOnly/idempotent 는 전 도구 true, openWorld 는 aks_*(실시간 자료관 조회) 3종만 true
const staticBlock = route.match(/const STATIC = new Set\(\[([\s\S]*?)\]\)/);
const staticNames = staticBlock ? [...staticBlock[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) : [];
const annOk = /readOnlyHint: true/.test(route) && /idempotentHint: true/.test(route)
  && /openWorldHint: !STATIC\.has\(name\)/.test(route)
  && staticNames.length === names.filter((n) => !n.startsWith('aks_')).length
  && names.filter((n) => !n.startsWith('aks_')).every((n) => staticNames.includes(n));
annOk
  ? ok(`readOnly · idempotent · openWorld=aks_* ${names.filter((n) => n.startsWith('aks_')).length}종만`)
  : bad(`도구 annotation 불일치(openWorld=aks_*만 해당 — 정적 ${staticNames.length}종)`);
/instructions:/.test(route) ? ok('서버 instructions 있음') : bad('instructions 없음');
!route.includes('quested-With') ? ok('X-Requested-With 미사용(방화벽 예절)') : bad('X-Requested-With 사용');

// 5-b) 빈칸(□) 추정 — 규칙 사전 동기화(lacuna_rules.js = patterns.md) · 실측 고정값
const patternsMd = readFileSync(join(REPO, 'plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md'), 'utf8');
const ruleBlock = patternsMd.match(/<!--\s*RULES-JSON-BEGIN\s*-->([\s\S]*?)<!--\s*RULES-JSON-END\s*-->/);
const patternsInMd = ruleBlock ? JSON.parse(ruleBlock[1].trim().replace(/^```(?:json)?\s*|\s*```$/g, '').trim()) : null;
patternsInMd && JSON.stringify(patternsInMd) === JSON.stringify(LACUNA_PATTERNS)
  ? ok(`빈칸 규칙 사전 동기화(규칙 ${LACUNA_PATTERNS.rules.length} · 전거 ${LACUNA_PATTERNS.citations.length})`)
  : bad('mcp/lib/lacuna_rules.js 가 patterns.md 와 다릅니다 — python3 mcp/scripts/sync_lacuna_rules.py');
const lk = (d) => (d.ep ? `${d.ep}#${d.o}` : `${d.slug}#${d.o}`);
const lacunaCorpus = buildCorpus(docs, lk);
const lacunaCites = buildCitationCorpus();
const lacunaPools = buildTermPools(docs, lk, data.episodes || []); // core.js 를 쓰지 않는다 — 그것은 process.cwd()/data 를 읽는다
const docsBefore = JSON.stringify(docs.map((d) => [d.original, d.read]));
const lacunaTop = (ref) => {
  const d = docs.find((x) => lk(x) === ref);
  if (!d) return null;
  const it = analyzeDocument({ doc: d, key: ref, field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools })[0];
  return it && it.candidates[0] ? it : null;
};
const l1 = lacunaTop('EP.02#2');
l1 && l1.candidates[0].text === '日' && l1.candidates[0].confidence === '높음' && l1.snippet.includes('二十⟦□⟧行')
  ? ok('curation_lacuna("EP.02#2") → 日(높음)')
  : bad(`빈칸 추정 실측 불일치(${l1 ? `${l1.candidates[0].text}/${l1.candidates[0].confidence}` : '없음'})`);
const l2 = lacunaTop('EP.145#1');
l2 && l2.candidates[0].text === '防禦' && l2.run === 2
  ? ok('curation_lacuna("EP.145#1") → 防禦(높음)')
  : bad(`EP.145#1 추정 불일치(${l2 ? `${l2.candidates[0].text}/${l2.candidates[0].confidence}` : '없음'})`);
JSON.stringify(docs.map((d) => [d.original, d.read])) === docsBefore
  ? ok('빈칸 추정이 데이터를 고치지 않음(원문 불변)')
  : bad('빈칸 추정이 원문을 고쳤음');

// 5-b-2) ⑧ 동일 편·문서 교차(v1.5.0) — 같은 문서 반복어가 빈칸을 풀고, 서식만 같은 문서는 쓰지 않는지
const l3 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.20#4');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.20#4', field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools });
})();
const l3item = l3 && l3.find((it) => it.snippet.includes('⟦□□⟧松楸'));
const l3c = l3item && l3item.candidates[0];
l3c && l3c.text === '亂斫' && (l3c.cross || []).some((x) => x.source === '같은 문서')
  ? ok('⑧ 같은 문서 반복어 — EP.20#4 □□松楸 → 亂斫')
  : bad(`⑧ 실측 불일치(${l3c ? `${l3c.text}/${JSON.stringify(l3c.cross)}` : '없음'})`);
const l4 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.160#4');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.160#4', field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools });
})();
const l4cross = (l4 || []).flatMap((it) => (it.candidates || []).flatMap((c) => c.cross || []));
!l4cross.length
  ? ok('⑧ 서식만 같고 상전이 다른 문서(養奴□□處 ↔ 養奴海金處)는 쓰지 않음')
  : bad(`⑧ 오답 유도 방어 실패(${JSON.stringify(l4cross).slice(0, 120)})`);
/⑧ 동일 편·문서 교차/.test(route) && /ids: listSchema\(/.test(route) && /max_docs: numSchema\(/.test(route)
  ? ok('curation_lacuna 입력에 ids · max_docs 선언 · ⑧ 설명')
  : bad('curation_lacuna 스키마에 ids · max_docs 또는 ⑧ 설명 없음');

// 5-c) 임의 텍스트(text=) — 코퍼스 748건을 기준으로 같은 엔진이 즉시 추론한다
const tq = analyzeQuery({ text: '兼□□使爲差定事', docType: '전령', corpus: lacunaCorpus, cites: lacunaCites });
const t0 = tq[0] && tq[0].candidates[0];
t0 && t0.text === '防禦' && t0.confidence === '높음' && t0.corpus.length >= 4
  ? ok(`curation_lacuna(text="兼□□使爲差定事") → 防禦(높음) · 코퍼스 ${t0.corpus.length}건`)
  : bad(`text= 추론 실측 불일치(${t0 ? `${t0.text}/${t0.confidence}/${t0.corpus.length}건` : '없음'})`);
const tBad = [textArgProblem(''), textArgProblem('陰曆八月二十行'), textArgProblem('□'.repeat(2001))];
tBad[0].includes('비었습니다') && tBad[1].includes('□(빈칸)가 없습니다') && tBad[2].includes('2,000자까지')
  ? ok('text 인자 안내(빈 값 · □ 없음 · 2,000자 초과)')
  : bad(`text 인자 안내 누락: ${tBad.map((x) => x.slice(0, 24)).join(' | ')}`);
// 5-c-2) v1.6.0 — ⑦-d 괄호 판독 보조 · ⑨ 미해결 이유
const l5 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.132#1');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.132#1', field: 'read', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools })[0];
})();
(l5 && l5.candidates[0] && l5.candidates[0].text === '三'
  && (l5.candidates[0].internal || []).some((x) => x.source === '판독 보조'))
  ? ok('⑦-d 괄호 판독 보조 — EP.132#1 판독문 康熙□(三)十八年 → 三')
  : bad(`⑦-d 실측 불일치(${l5 && l5.candidates[0] ? l5.candidates[0].text : '없음'})`);
const l6 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.100#1');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.100#1', field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools })[0];
})();
const reasons = new Set(['hangul', 'name', 'form', 'damage', 'anchor', 'sparse']);
(l6 && !l6.candidates.length && l6.unresolved_reason && reasons.has(l6.unresolved_reason.code))
  ? ok(`⑨ 미해결 이유 — EP.100#1 → ${l6.unresolved_reason.code}`)
  : bad(`⑨ 이유 분류 실패(${l6 ? JSON.stringify(l6.unresolved_reason) : '없음'})`);
/⑨/.test(route) && /후보를 내지 않은 자리 — 이유/.test(route)
  ? ok('방법론 리소스에 ⑨ 절이 있다')
  : bad('방법론 리소스에 ⑨ 설명 없음');

// 5-c-3) v1.7.0 — ⑩ 국역·해제 대조 (문서의 국역 문구가 있을 때만 걸린다)
const l7 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.144#4');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.144#4', field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools })[0];
})();
const l7c = l7 && l7.candidates[0];
l7c && l7c.text === '爲' && (l7c.rules || []).some((r) => r.evidence_type === 'translation' && r.id === 'trans-gye')
  ? ok('⑩ 국역 대조 — EP.144#4 植松□界 → 爲 (낮음)')
  : bad(`⑩ 실측 불일치(${l7c ? `${l7c.text}/${JSON.stringify(l7c.rules)}` : '없음'})`);
const l8 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.16#4');
  if (!d) return null;
  const it = analyzeDocument({ doc: d, key: 'EP.16#4', field: 'read', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools });
  return it.find((x) => (x.snippet || '').includes('猝然⟦□⟧發')) || null;
})();
const l8c = l8 && l8.candidates[0];
l8c && l8c.text === '復' ? ok('⑩ 국역 대조 — EP.16#4 판독문 猝然□發 → 復') : bad(`⑩ 판독문 실측 불일치(${l8c ? l8c.text : '없음'})`);
const l9 = (() => {
  const d = docs.find((x) => lk(x) === 'EP.31#2');
  if (!d) return null;
  return analyzeDocument({ doc: d, key: 'EP.31#2', field: 'original', corpus: lacunaCorpus, cites: lacunaCites, iiif: '', pools: lacunaPools })
    .find((x) => (x.snippet || '').includes('⟦□⟧死眞僞')) || null;
})();
const l9c = l9 && l9.candidates[0];
l9c && l9c.text === '其' && l9.candidates.length === 2
  ? ok('⑩ 국역 대조 — EP.31#2 □死眞僞 → 其·幾 (둘을 내고 확정하지 않음)')
  : bad(`⑩ 2후보 실측 불일치(${l9 ? JSON.stringify((l9.candidates || []).map((c) => c.text)) : '없음'})`);
/⑩ 국역·해제 대조/.test(route)
  ? ok('방법론 리소스에 ⑩ 절이 있다')
  : bad('방법론 리소스에 ⑩ 설명 없음');

/text: z\.string\(\)/.test(route) && /doc_type: z\.string\(\)/.test(route)
  ? ok('curation_lacuna 입력에 text · doc_type 선언')
  : bad('curation_lacuna 스키마에 text · doc_type 없음');

// 5-d) 잔획·부수 단서(partial_clue) — 부수 사전 동기화 · 단서 일치/불일치 실측
const radicals = readJson(join(REPO, 'plugins/lacuna-inference/skills/lacuna-inference/references/radicals.json'));
const radicalsJs = readFileSync(join(ROOT, 'lib/lacuna_radicals.js'), 'utf8');
const radicalsInJs = radicalsJs.match(/export const LACUNA_RADICALS = ([\s\S]*);\s*$/);
let radicalsSame = false;
try {
  radicalsSame = !!radicalsInJs && JSON.stringify(JSON.parse(radicalsInJs[1])) === JSON.stringify(radicals);
} catch { radicalsSame = false; }
radicalsSame
  ? ok(`부수 사전 동기화(radicals.json = lacuna_radicals.js · 단서 ${radicals.clues.length}종 · 글자 ${Object.keys(radicals.chars).length.toLocaleString('en-US')}자)`)
  : bad('mcp/lib/lacuna_radicals.js 가 radicals.json 과 다릅니다 — python3 mcp/scripts/build_lacuna_radicals.py --unihan Unihan.zip');
const cWater = parseClue('氵');
const cName = parseClue('삼수변');
const cStroke = parseClue('1획');
const cBad = parseClue('가');
cWater.ok && cWater.radical === 85 && cName.ok && cName.radical === 85 && cStroke.ok && cStroke.strokes === 1 && !cBad.ok
  ? ok(`partial_clue 해석(氵=삼수변=${cWater.radical} · 1획 · 모르는 값 안내)`)
  : bad(`partial_clue 해석 불일치(${JSON.stringify([cWater, cName, cStroke, cBad])})`);
const cDay = analyzeQuery({ text: '陰曆八月二十□行 景孝殿忌辰祭', docType: '', corpus: lacunaCorpus, cites: lacunaCites, clue: cWater });
const cDayOk = analyzeQuery({ text: '陰曆八月二十□行 景孝殿忌辰祭', docType: '', corpus: lacunaCorpus, cites: lacunaCites, clue: parseClue('日') });
const cd0 = cDayOk[0].candidates[0];
cDay[0].clue_mismatch === true && cDay[0].candidates.every((x) => x.clue_match !== true)
  && cd0.clue_match === true && cd0.text === '日' && cd0.score > 0.62
  ? ok(`partial_clue 재정렬(日 단서 → 日 ${cd0.score} · 氵 단서 → 불일치 ${cDay[0].candidates.length}건 그대로)`)
  : bad(`partial_clue 재정렬 실패(${cDay[0].clue_mismatch}/${cd0.text}/${cd0.score})`);
/partial_clue: z\.string\(\)/.test(route)
  ? ok('curation_lacuna 입력에 partial_clue 선언')
  : bad('curation_lacuna 스키마에 partial_clue 없음');
LACUNA_PATTERNS.rules.length >= 50
  ? ok(`빈칸 규칙 ${LACUNA_PATTERNS.rules.length}종(50 이상)`)
  : bad(`빈칸 규칙 ${LACUNA_PATTERNS.rules.length}종(50 미만)`);

// 5-c) 프롬프트·리소스 — 정적 선언(route.js)이 서버 계약과 같고, 도구 13종은 그대로인지
const promptDecl = [...route.matchAll(/server\.prompt\('([^']+)'/g)].map((m) => m[1]);
const resourceDecl = [...route.matchAll(/server\.resource\('[^']+',\s*'(archive:\/\/[^']+)'/g)].map((m) => m[1]);
const wantPrompts = ['lacuna-verify', 'episode-curation', 'lineage-trace', 'archive-cross-check'];
const wantResources = ['archive://corpus/overview', 'archive://lacuna/methodology', 'archive://skills/index', 'archive://harness/contract'];
const skillPromptLoop = /for \(const s of SKILLS\) \{\s*\n\s*server\.prompt\(`skill-\$\{s\.id\}`/.test(route);
JSON.stringify(promptDecl) === JSON.stringify(wantPrompts) && skillPromptLoop
  ? ok(`MCP 프롬프트 ${promptDecl.length}+${SKILLS.length}종 선언(고정 ${promptDecl.length} + skill-<id> ${SKILLS.length})`)
  : bad(`프롬프트 선언 불일치: ${JSON.stringify(promptDecl)} · skill 루프 ${skillPromptLoop}`);
JSON.stringify(resourceDecl) === JSON.stringify(wantResources)
  ? ok(`MCP 리소스 ${resourceDecl.length}종 선언(${resourceDecl.join(', ')})`)
  : bad(`리소스 선언 불일치: ${JSON.stringify(resourceDecl)}`);
const PROMPTS_DECL = (route.match(/const PROMPTS = \[([^\]]+)\]/) || [])[1] || '';
const RESOURCES_DECL = (route.match(/const RESOURCES = \[([^\]]+)\]/) || [])[1] || '';
wantPrompts.every((n) => PROMPTS_DECL.includes(`'${n}'`)) && wantResources.every((u) => RESOURCES_DECL.includes(`'${u}'`))
  ? ok('health가 알리는 프롬프트·리소스 목록이 실제 선언과 같음')
  : bad('PROMPTS / RESOURCES 상수가 실제 등록과 어긋남');
/server\.prompt\(/.test(route) && !/server\.resourceTemplate\(/.test(route)
  ? ok('프롬프트·리소스는 정적 안내문만(리소스 템플릿 없음)')
  : bad('리소스 템플릿 또는 프롬프트 경로 점검 필요');

// 5-d) 스킬 · 스크립트 · 하네스 세 계층 — 정의·모듈·연결이 모두 있는가
SKILLS.length === 12 && SKILL_IDS.join(',') === 'doc-read,lacuna-restore,exhibit-plan,lesson-plan,rights-check,cross-check,docent_script,academic_citation,bilingual_edition,quiz_worksheet,rights_clearance_letter,timeline_chronology'
  ? ok(`스킬 ${SKILLS.length}종 정의(${SKILL_IDS.join(' · ')})`)
  : bad(`스킬 정의 불일치: ${SKILL_IDS.join(',')}`);
SKILLS.every((s) => s.id && s.name && s.when && (s.inputs || []).length && (s.chain || []).length >= 3
  && (s.output.sections || []).length >= 3 && (s.rules || []).length >= 3 && (s.checks || []).length >= 2)
  ? ok('스킬 여섯 칸(입력·체인·출력·금지·점검) 완비')
  : bad('스킬 정의에 빈 칸이 있음');
const chainTools = [...new Set(SKILLS.flatMap((s) => s.chain.map((c) => c.tool)))];
chainTools.every((t) => names.includes(t)) ? ok(`스킬 체인 도구 실재(${chainTools.length}종)`) : bad(`없는 도구를 부르는 스킬: ${chainTools.filter((t) => !names.includes(t)).join(',')}`);
const scriptMods = ['normalize', 'score', 'cite', 'provenance', 'era', 'entity', 'crossdoc', 'bundle', 'doc'];
const missingMods = scriptMods.filter((m) => {
  try { statSync(join(ROOT, 'scripts/ops', `${m}.mjs`)); return false; } catch { return true; }
});
missingMods.length === 0 ? ok(`스크립트 모듈 ${scriptMods.length}종(scripts/ops)`) : bad(`스크립트 모듈 없음: ${missingMods.join(',')}`);
registerLayersWired ? ok('라우트가 계층 3도구를 등록(registerLayers)') : bad('route.js 에 registerLayers 연결 없음');
const gateSrc = readFileSync(join(ROOT, 'harness/gate.mjs'), 'utf8');
/hex64/.test(gateSrc) && /scanEcho/.test(gateSrc) && /scanSensitive/.test(gateSrc)
  ? ok('안전 게이트 규칙(64자리 16진 · 입력 반사 · 민감 패턴)')
  : bad('안전 게이트 규칙 누락');
try {
  statSync(join(ROOT, 'harness/selftest.mjs')) && statSync(join(ROOT, 'harness/engine.mjs'))
    && statSync(join(ROOT, 'harness/register.mjs')) && statSync(join(ROOT, 'harness/batch.mjs'))
    && statSync(join(ROOT, 'harness/gate.mjs'))
    ? ok('하네스 모듈 5종(engine · batch · register · gate · selftest)')
    : bad('하네스 모듈 누락');
} catch { bad('하네스 모듈 누락'); }
const goldenCases = (() => {
  try { return JSON.parse(readFileSync(join(ROOT, 'tests/harness-golden/cases.json'), 'utf8')); } catch { return []; }
})();
goldenCases.length >= 20 && goldenCases.every((c) => c.id && c.kind && c.expect)
  ? ok(`골든 벤치마크 ${goldenCases.length}문항(cases.json)`)
  : bad(`골든 벤치마크 문항 없음/불완전(${goldenCases.length})`);
(() => { try { statSync(join(ROOT, 'tests/harness-golden/run.mjs')); return true; } catch { return false; } })()
  ? ok('골든 실행기(tests/harness-golden/run.mjs)')
  : bad('골든 실행기 없음');
/era_calendar_convert/.test(readFileSync(join(ROOT, 'harness/register.mjs'), 'utf8'))
  && /multi_doc_cross_check/.test(readFileSync(join(ROOT, 'harness/register.mjs'), 'utf8'))
  ? ok('스크립트 8종 연결(신규 4종 포함)')
  : bad('신규 스크립트 연결 누락');

// 6) 예절 — 브라우저 위장 UA 금지(정직 UA)
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (f === 'node_modules' || f === '.next' || f === '.vercel' || f === 'data') return [];
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const srcFiles = walk(ROOT).filter((p) => /\.(js|mjs|jsx|json|py|md)$/.test(p));
const masked = srcFiles.filter((p) => /Mozilla\/5\.0|AppleWebKit\/|Gecko\/2/.test(readFileSync(p, 'utf8')));
masked.length ? bad(`브라우저 위장 UA ${masked.map((p) => relative(REPO, p)).join(', ')}`) : ok(`정직 UA(${srcFiles.length}개 파일 검사)`);

// 7) 데이터 집합의 지문을 출력 — 배포·재현 확인용
const sha = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 16);
ok(`데이터 지문 sha256 ${sha}`);

for (const m of oks) console.log('  ✓ ' + m);
for (const m of fails) console.log('  ✗ ' + m);
console.log(fails.length ? `\n실패 ${fails.length}건 / 통과 ${oks.length}건` : `\n전부 통과 ${oks.length}건`);
process.exit(fails.length ? 1 : 0);
