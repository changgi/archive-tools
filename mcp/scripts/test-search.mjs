#!/usr/bin/env node
// test-search.mjs — Tool Search(search_tools·tool_index.js) + Code Execution 요약(exec_summary.js) 시험
//
//   node mcp/scripts/test-search.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOOL_INDEX, CATEGORIES, searchTools, formatSearchResult, SAMPLE_QUERIES } from '../lib/tool_index.js';
import { countBy, estTokens, savingsLine, summarizeTextBlock, oneLine } from '../lib/exec_summary.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const route = readFileSync(join(ROOT, 'app/api/[transport]/route.js'), 'utf8');
const layerSrc = readFileSync(join(ROOT, 'harness/register.mjs'), 'utf8');

const checks = [];
const check = (label, ok, detail = '') => checks.push([label, !!ok, detail]);

check('TOOL_INDEX 17종', TOOL_INDEX.length === 17, String(TOOL_INDEX.length));
const idxNames = TOOL_INDEX.map((e) => e.name);
const routeNames = [...route.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
const layerNames = [...layerSrc.matchAll(/server\.tool\('([a-z_]+)'/g)].map((m) => m[1]);
const allNames = [...routeNames, ...layerNames];
check('TOOL_INDEX 이름 == route(+계층) server.tool 이름', JSON.stringify([...idxNames].sort()) === JSON.stringify([...allNames].sort()),
  `index만: ${idxNames.filter((n) => !allNames.includes(n))} · route만: ${allNames.filter((n) => !idxNames.includes(n))}`);
check('이름 고유', new Set(idxNames).size === idxNames.length);
check('분류가 CATEGORIES 안', TOOL_INDEX.every((e) => CATEGORIES.includes(e.category)));
check('엔트리마다 summary(≤160자)·keywords(3~32)·args 배열',
  TOOL_INDEX.every((e) => typeof e.summary === 'string' && e.summary.length >= 10 && e.summary.length <= 160
    && Array.isArray(e.keywords) && e.keywords.length >= 3 && e.keywords.length <= 32
    && new Set(e.keywords.map((k) => String(k).toLowerCase())).size === e.keywords.length
    && Array.isArray(e.args)));
check('search_tools 가 인덱스에 있음', idxNames.includes('search_tools'));

const exact = searchTools('curation_lacuna', { limit: 3 });
check('이름 정확 일치가 1순위', exact.hits[0] && exact.hits[0].name === 'curation_lacuna' && exact.hits[0].score >= 5);
check('히트에 inputSchema 없음·schema_loaded=false', exact.schema_loaded === false
  && exact.hits.every((h) => !('inputSchema' in h) && !('input_schema' in h) && !('parameters' in h)));
check('한국어 키워드 검색', searchTools('빈칸 추정').hits.some((h) => h.name === 'curation_lacuna'));
const cat = searchTools('', { category: 'aks', limit: 10 });
check('분류 필터(aks 3종)', cat.hits.length === 3 && cat.hits.every((h) => h.category === 'aks'), String(cat.hits.length));
check('빈 질의는 이름순', JSON.stringify(cat.hits.map((h) => h.name)) === JSON.stringify([...cat.hits.map((h) => h.name)].sort()));
check('limit 상한', searchTools('', { limit: 2 }).hits.length === 2);
const clamped = searchTools('', { limit: 999 });
check('limit 999 → 20 로 자름', clamped.limit === 20 && clamped.hits.length === 17, String(clamped.limit));
check('모르는 분류는 오류 안내', !!searchTools('', { category: 'nope' }).error);
const none = searchTools('존재하지않는낱말xyz');
check('없는 낱말 → 0 히트', none.hits.length === 0 && none.matched === 0);
const a = searchTools('원문 인용', { limit: 5 });
check('결정론 — 같은 질의 같은 순위', JSON.stringify(a.hits) === JSON.stringify(searchTools('원문 인용', { limit: 5 }).hits));
check('점수 비증가·동점 이름순', a.hits.every((h, i) => i === 0 || a.hits[i - 1].score > h.score || (a.hits[i - 1].score === h.score && a.hits[i - 1].name < h.name)));
check('대표 질의가 모두 1건 이상 찾음', SAMPLE_QUERIES.every((q) => searchTools(q).hits.length > 0),
  SAMPLE_QUERIES.filter((q) => !searchTools(q).hits.length).join(','));
const txt = formatSearchResult('빈칸 추정');
check('formatSearchResult — 카드 + 활성화 안내', txt.includes('curation_lacuna') && txt.includes('schema_loaded=false') && txt.includes('summary_only=true'));

const g = countBy(['b', 'a', 'b', 'c', 'b', 'a', 'd', 'e', 'f', 'g'], 4);
check('countBy — 건수 내림차순·(기타) 접기', g.some((x) => x.value === 'b' && x.count === 3) && g.some((x) => x.value === '(기타)' && x.count === 4)
  && g.every((x, i) => i === 0 || g[i - 1].count >= x.count));
check('countBy — 합 == 입력 수', g.reduce((s, x) => s + x.count, 0) === 10);
check('estTokens = ceil(byte/4)', estTokens('가나다') === Math.ceil(Buffer.byteLength('가나다', 'utf8') / 4));
check('savingsLine — 절감률 표기', /원문 약 [\d,]+토큰 → 요약 약 \d+토큰 \(\d+(\.\d+)?% 절감/.test(savingsLine('x'.repeat(4000), 'short')));
check('summarizeTextBlock — 레코드 수·분포·표본', summarizeTextBlock('- [tna] 하나\n- [aks] 둘\n- [tna] 셋', { title: '시험' }).includes('레코드 줄 3건'));
check('oneLine — 길이 제한', oneLine('가'.repeat(300), 50).length === 50);

const SUMMARY_TOOLS = ['curation_search', 'curation_people', 'curation_timeline', 'curation_quotes', 'doc_type',
  'curation_lacuna', 'aks_catalog', 'aks_find', 'aks_manifest'];
const hasSummary = (n) => new RegExp(`server\\.tool\\('${n}'[\\s\\S]*?summary_only:\\s*z\\.boolean\\(\\)\\.default\\(false\\)`).test(route);
check('summary_only 9종 도구에 선언', SUMMARY_TOOLS.every(hasSummary), SUMMARY_TOOLS.filter((n) => !hasSummary(n)).join(','));
check('summary_only 기본 false 반환 경로(원문 유지)', route.includes('if (!summary_only) return text(raw);'));
check('search_tools 가 formatSearchResult 를 호출', route.includes("server.tool('search_tools'") && route.includes('formatSearchResult(query, category, limit)'));

let failed = 0;
for (const [label, ok, detail] of checks) {
  if (!ok) { failed += 1; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); } else console.log(`  ✓ ${label}`);
}
console.log(`\nRESULT: ${failed ? 'FAIL' : 'PASS'} — ${checks.length - failed}/${checks.length}`);
process.exit(failed ? 1 : 0);
