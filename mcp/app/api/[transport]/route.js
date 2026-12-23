// archive-tools 원격 MCP 서버 — Streamable HTTP(stateless), 프로토콜 2025-06-18.
//   큐레이션: curation_* — 「고문서 한 장」 200편 · 문서 726건 · 인용 763곳 · 인물 258명(오프라인 데이터셋)
//             curation_lacuna — 훼손 빈칸(□) 추정 후보(관용구·정형·전거·코퍼스 교차·원문 이미지)
//   실시간  : aks_*       — 한국고문서자료관(archive.aks.ac.kr) 소장처·문서 트리 읽기
//   도구 13종 · 전 도구 readOnly / idempotent · openWorld는 aks_*(실시간 자료관 조회) 3종만 · 응답 24KB 한도 · 같은 입력 → 같은 바이트
//   프롬프트 4종(lacuna-verify · episode-curation · lineage-trace · archive-cross-check) ·
//   리소스 2종(archive://corpus/overview · archive://lacuna/methodology) — 둘 다 정적 안내문이고 도구를 대신 실행하지 않는다.
//
// v1.3.0 — MCP 가 스킬 · 스크립트 · 하네스 세 계층을 스스로 갖는다(하네스/register.mjs 가 등록).
//   도구 +3: curation_skill(플레이북 6종) · curation_script(결정론 스크립트 4종) · curation_harness(전 기능 오케스트레이터)
//   프롬프트 +6(skill-<id>) · 리소스 +2(archive://skills/index · archive://harness/contract)
import { z } from 'zod';
import { createMcpHandler } from 'mcp-handler';
import {
  DATA, DOCS, EPISODES, DATASET_SHA256, GALLERY, CATALOG_COLLECTIONS, CATALOG,
  searchDocs, findDoc, docRef, episodeByKey, episodeOf, docsOfEpisode, linksOf,
  peopleSearch, timelineDocs, quotesSearch, glossaryLookup, examplesOfType,
} from '../../../lib/core.js';
import { text, clamp, cut, oneLine, excerpt } from '../../../lib/text.js';
import {
  buildCorpus, buildCitationCorpus, buildTermPools, lacunaToolText, lacunaPositions, isLegend, BOXES,
} from '../../../lib/lacuna.js';
import { formatSearchResult } from '../../../lib/tool_index.js';
import { countBy, distLine, savingsLine, sampleLines, summarizeTextBlock, oneLine as sumLine } from '../../../lib/exec_summary.js';
import * as aks from '../../../lib/aks.js';
import { registerLayers } from '../../../harness/register.mjs';
import { SKILLS, SKILL_IDS, skillText } from '../../../skills/index.mjs';
import { STAGES, TOOL_NAMES, HARNESS_VERSION } from '../../../harness/engine.mjs';

export const maxDuration = 60;
export const preferredRegion = 'icn1'; // 국내 공공 사이트(archive.aks.ac.kr) 접근 — 해외 IP 차단 회피가 아니라 정상 접근을 위한 고정
export const dynamic = 'force-dynamic';

const VERSION = '1.3.1';
const C = DATA.counts;

// ── 입력 다듬기 ────────────────────────────────────────────────────────
// 스키마는 느슨하게 받고 여기서 한국어로 안내한다. 모델이 "EP.999"·"ALL"·1500.5 같은 값을
// 보내도 영어 검증 오류(zod) 대신 무엇을 고쳐야 하는지 바로 알 수 있는 답을 준다.
const YEAR_MIN = 1000;
const YEAR_MAX = 2100;
const intArg = (v, { min, max, fallback = null, label = '값' } = {}) => {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) return { value: fallback, note: '' };
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,_\s]/g, ''));
  if (!Number.isFinite(n)) return { error: `${label}을(를) 숫자로 읽을 수 없습니다('${v}'). 예: 1592` };
  if (!Number.isInteger(n)) return { error: `${label}은(는) 정수로 주세요(받은 값 ${v}). 예: 1592` };
  if (min != null && n < min) return { value: min, note: `${label} ${n}이(가) 범위를 벗어나 최소값(${min})으로 맞췄습니다` };
  if (max != null && n > max) return { value: max, note: `${label} ${n}이(가) 범위를 벗어나 최대값(${max})으로 맞췄습니다` };
  return { value: n, note: '' };
};
const yearArg = (v, label) => intArg(v, { min: YEAR_MIN, max: YEAR_MAX, fallback: null, label });
const pickPart = (v, allowed, fallback) => {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s) return { value: fallback, note: '' };
  if (allowed.includes(s)) return { value: s, note: '' };
  return { error: `part는 ${allowed.map((x) => `"${x}"`).join(' · ')} 가운데 하나입니다(받은 값 '${v}').`
    + `\n- all: 전문 · ${allowed.filter((x) => x !== 'all').join(' · ')}: 그 부분만`
    + '\n- 24KB를 넘으면 part로 나눠 받으세요(예: part="reading" → part="story")' };
};
const numSchema = (desc) => z.union([z.number(), z.string()]).optional().describe(desc);
const looseSchema = (desc, def) => z.union([z.string(), z.number()]).default(def).describe(desc);
// 배열도 문자열도 받는다 — 여러 문서를 한 번에 볼 때(ids) 모델이 둘 다 보내기 때문이다.
const listSchema = (desc, def = '') => z.union([z.string(), z.array(z.string())]).default(def).describe(desc);
// 받은 값을 문서 ID 목록으로 — 쉼표·세마포·공백·줄바꿈 어느 것으로 나눠도 된다.
const idList = (v) => (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,;\n\s]+/))
  .map((x) => String(x || '').trim()).filter(Boolean);
const withNotes = (s, notes) => (notes.filter(Boolean).length ? `${s}\n\n※ ${notes.filter(Boolean).join(' · ')}` : s);

const TOOLS = [
  'curation_search', 'curation_item', 'curation_episode', 'curation_people', 'curation_timeline',
  'curation_quotes', 'doc_type', 'curation_lacuna', 'curation_stats', 'aks_catalog', 'aks_find', 'aks_manifest', 'health',
  'curation_skill', 'curation_script', 'curation_harness', 'search_tools',
];

const linkBlock = (d, ep) => {
  const L = linksOf(d);
  const rows = [
    L.viewer ? `- 원본 뷰어(한국고문서자료관): ${L.viewer}` : '',
    `- 전시 웹페이지: ${L.exhibit}`,
    `- 수업 활동지: ${L.handout}`,
    `- 카드뉴스: ${L.cards}`,
    `- 검토지(원문 대조): ${L.proof}`,
    `- 기록 꾸러미(출처·고정값): ${L.record}`,
    L.iiif ? `- IIIF 캔버스 원문 이미지(캔버스 ${d.o}): ${L.iiif}` : '',
    L.iiifManifest ? `- 편 매니페스트(IIIF Presentation 3): ${L.iiifManifest}` : '',
    ep ? `- 편 전체: ${GALLERY}/${ep.slug}/ · 소장처: ${ep.collection}` : '',
  ];
  return rows.filter(Boolean).join('\n');
};

// 소장처 — 문서의 편 메타데이터에서 그대로 가져온다(지어내지 않는다). 빠지면 첫 줄에도 함께 실어,
// 도구 응답을 짧게 줄여 읽어도 소장처가 사라지지 않게 한다.
const placeOf = (d, ep) => {
  const e = ep || episodeOf(d);
  const parts = [];
  if (e && e.collection) parts.push(e.collection);
  if (e && e.kind) parts.push(e.kind);
  if (e && e.region) parts.push(e.region);
  if (parts.length) return parts.join(' · ');
  if (d.place) return d.place;
  return '한국고문서자료관(한국학중앙연구원) 수집 자료 — 세부 소장 문중 미기재';
};

const head = (d) => {
  const ep = episodeOf(d);
  const where = ep ? ep.ep : `${d.slug}(번호 전 예시)`;
  return `[${docRef(d)}] ${where} · ${d.year || '연도 미상'} · ${d.type || '유형 미상'}${d.persons.length ? ' · ' + d.persons.join(', ') : ''}`
    + (ep && ep.collection ? ` · 소장처 ${ep.collection}` : '');
};

function itemBody(d, part, maxChars) {
  const ep = episodeOf(d);
  const rows = [];
  rows.push(head(d));
  rows.push(`문서명: ${d.title}`);
  rows.push(`소장처: ${placeOf(d, ep)}`);
  if (d.persons.length) rows.push(`인물: ${d.persons.join('; ')}`);
  if (d.tdesc) rows.push(`유형 설명: ${d.tdesc}`);
  if (d.shared) rows.push(`※ ${d.shared}`);
  if (d.review) rows.push(`검토: ${d.review}(사람이 원본과 대조했다고 기록된 문서)`);
  else rows.push('검토: 미검토 — 아래 판독·번역은 사람 대조 전 초안입니다');
  const sec = (label, body, hard = maxChars) => {
    const b = String(body || '').trim();
    if (!b) return;
    const s = cut(b, hard);
    rows.push('');
    rows.push(`■ ${label}`);
    rows.push(s + (s.length < b.length ? `\n…(${label} ${b.length}자 중 ${s.length}자까지 — part="all"이면 24KB 한도까지 더 나옵니다)` : ''));
  };
  if (part !== 'meta') {
    if (part !== 'reading') sec('이야기 — 왜 이 문서인가', d.story);
    if (part !== 'story') {
      sec('해제 — 어떤 문서인가', d.note);
      sec('내용 요약', d.summary);
      sec('판독 — 이미지에서 읽은 글자', d.read);
      sec('원문 — 판독한 원문 그대로', d.original, Math.max(1200, maxChars));
      sec('번역 — 현대 한국어', d.translation, Math.max(1600, maxChars));
    }
    if (d.caption && part !== 'reading') sec('캡션', d.caption);
  }
  rows.push('');
  rows.push('■ 링크');
  rows.push(linkBlock(d, ep));
  if (ep) {
    rows.push('');
    rows.push(`■ 이어서 — curation_episode(episode="${ep.ep}") 로 이 편의 다른 문서 ${ep.docs - 1}건, curation_quotes(query="…") 로 원문 인용 검색`);
  }
  return rows.join('\n');
}

// ── 빈칸(□) 추정 — 코퍼스·전거 색인은 처음 부를 때 한 번만 만든다 ──────────
let _lacuna = null;
function lacunaIndex() {
  if (!_lacuna) {
    _lacuna = {
      corpus: buildCorpus(DOCS, docRef),
      cites: buildCitationCorpus(),
      pools: buildTermPools(DOCS, docRef, EPISODES),
      iiif: new Map(EPISODES.map((e) => [e.ep, e.iiif || ''])),
    };
  }
  return _lacuna;
}

const LACUNA_FIELD_HELP = 'field는 "original" · "read" · "all" 가운데 하나입니다'
  + '\n- original: 판독 전 원문(기본) · read: 판독문 · all: 둘을 함께';
const pickField = (v) => {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s) return { value: 'original' };
  if (['original', 'read', 'all'].includes(s)) return { value: s };
  return { error: `${LACUNA_FIELD_HELP}(받은 값 '${v}').` };
};

// ── 프롬프트·리소스 — MCP 풀스펙(prompts/list · prompts/get · resources/list · resources/read) ──
// mcp-handler 1.1.0은 @modelcontextprotocol/sdk 1.26.0의 McpServer를 그대로 넘겨 주므로
// server.prompt(name, description, argsSchema, cb) · server.resource(name, uri, metadata, cb) 를
// 쓸 수 있다(초기화 응답의 capabilities 에 prompts·resources 가 자동으로 붙는다).
// 도구 13종의 계약(24KB 한도·바이트 결정성·readOnly/idempotent/openWorld)은 건드리지 않고,
// 프롬프트는 "어떤 순서로 도구를 부르면 되는가"를 알려 주는 안내문만 돌려 준다(자동 실행 없음).
const PROMPTS = ['lacuna-verify', 'episode-curation', 'lineage-trace', 'archive-cross-check',
  ...SKILL_IDS.map((id) => `skill-${id}`)];
const RESOURCES = ['archive://corpus/overview', 'archive://lacuna/methodology', 'archive://skills/index', 'archive://harness/contract'];

// 빈칸 현황은 데이터셋을 한 번만 훑어 센다(엔진 분석 없이 자리·글자만 세므로 차갑게 시작해도 빠르다)
let _overview = null;
function lacunaOverview() {
  if (_overview) return _overview;
  let docs = 0;
  let slots = 0;
  let boxes = 0;
  let legend = 0;
  for (const d of DOCS) {
    let n = 0;
    let b = 0;
    for (const f of ['original', 'read']) {
      const t = d[f] || '';
      if (!t || !/[□▢]/.test(t)) continue;
      for (const pos of lacunaPositions(t, BOXES)) {
        if (isLegend(t, pos)) { legend += 1; continue; }
        n += 1;
        b += pos.run;
      }
    }
    if (n) {
      docs += 1;
      slots += n;
      boxes += b;
    }
  }
  _overview = { docs, slots, boxes, legend };
  return _overview;
}

const promptsFor = (lines) => ({
  messages: [{ role: 'user', content: { type: 'text', text: lines.filter((x) => x !== '').join('\n') } }],
});

const RESOURCE_OVERVIEW = () => {
  const ov = lacunaOverview();
  return [
    '# 「고문서 한 장」 코퍼스 개요 — archive-tools MCP',
    '',
    `- 편 ${C.episodes}편 · 문서 ${C.docs}건(번호 전 기획 예시 ${C.episodes_pre_series}편 ${C.docs_pre_series}건 별도) · 소장처 ${C.collections}곳 · 연대 ${C.span[0]}–${C.span[1]}년`,
    `- 판독 한자 ${C.hanja.toLocaleString('en-US')}자 · 원문 인용 ${C.quotes_series}곳 · 인물 ${C.people}명 · 문서 유형 ${C.types}개`,
    `- 읽지 못한 글자(□)가 있는 문서 ${ov.docs}건 · 본문 빈칸 ${ov.slots}자리(${ov.boxes}자) · 해설·범례 문구 속 기호 ${ov.legend}자리(추정 대상 아님)`,
    `- 데이터 지문 sha256 ${DATASET_SHA256}`,
    `- 출처: ${DATA.source.archive} · 갤러리 ${GALLERY} · 이용: ${DATA.source.license}`,
    '',
    '## 도구 17종',
    '- `curation_search` — 낱말·한자·인물·유형·연도·편으로 문서 찾기(첫 관문)',
    '- `curation_item` — 문서 한 건의 판독·원문·번역·해제·이야기·링크(part=reading|story|meta)',
    '- `curation_episode` — 한 편의 구성·기획 의도·문서 목록·산출물 링크',
    '- `curation_people` — 문서에 적힌 인물 258명',
    '- `curation_timeline` — 연도 범위로 시간순 보기',
    '- `curation_quotes` — 문서 위 문장 763곳(현대어 풀이 + 原文)',
    '- `doc_type` — 고문서 유형 사전(고신·교지·홍패·호구단자·분재기…)',
    '- `curation_lacuna` — 훼손 빈칸(□) 추정 후보(근거·신뢰도·출처·원문 이미지)',
    '- `curation_stats` — 규모·분포·데이터 지문',
    '- `aks_catalog` · `aks_find` · `aks_manifest` — 한국고문서자료관 소장처·문서 목록 실시간 조회',
    '- `health` — 서버 상태(도구·프롬프트·리소스·지문)',
    '- `search_tools` — 도구 검색(Tool Search) — 전체 스키마 대신 경량 인덱스에서 질문에 맞는 도구를 찾는다',
    `- \`curation_skill\` — 과업별 표준 스킬 ${SKILLS.length}종(${SKILL_IDS.join(' · ')}) — 입력·도구 체인·출력 규격·금지 사항`,
    '- `curation_script` — 결정론 스크립트 4종(normalize · score · cite · provenance)',
    `- \`curation_harness\` — ${STAGES.length}단계 전 기능 오케스트레이터(3중 게이트 · 도구 ${TOOL_NAMES.length}종 커버리지)`,
    '',
    '## 부르는 순서',
    '1. 찾기: `curation_search` → 결과의 id로 `curation_item`(전문) / `curation_episode`(편 단위).',
    '2. 빈칸: `curation_lacuna`(id·ep·text) → 같은 문서의 `curation_item`(원문 문맥) → 소장처 원본(`curation_item`의 뷰어·IIIF 링크, 자료관이면 `aks_manifest`).',
    '3. 원본 대조: 소장처를 모르면 `aks_find` → `aks_manifest`(match로 문서명 좁히기).',
    '4. 한 번에 끝내기: `curation_harness(doc=…, skill=…)` — 위 순서를 단계로 강제하고 게이트까지 통과시킨다.',
    '',
    '## 지켜야 할 것',
    '- 판독·번역·해제는 데이터에 있는 문자열만 인용한다. 새 한자를 지어내지 않는다.',
    '- 원문의 `□`는 지우거나 덮어쓰지 않는다. `curation_lacuna`의 후보는 늘 “미확정 참고용 가설”이다.',
    '- 검토 칸이 빈 문서는 “사람 대조 전 초안”이라고 밝힌다.',
    '- 응답은 한 번에 24KB까지다 — `limit`·`max_chars`·`part`로 나눠 받는다.',
    '- 고문서 이미지의 이용·재배포는 소장처 동의가 필요하다(응답의 링크 안내).',
    '',
    '## 프롬프트',
    `- ${PROMPTS.join(' · ')} — 위 순서를 상황별 워크플로로 묶은 안내문(도구를 대신 실행하지 않음)`,
  ].join('\n');
};

const RESOURCE_METHODOLOGY = () => [
  '# 빈칸(□) 추정 방법론 — archive-tools `curation_lacuna` v1.7.0',
  '',
  '## 절대 원칙',
  '1. **원문 불변** — `original`·`read`의 `□`는 지우지도 덮어쓰지도 않는다. 서버는 읽기 전용이고 되쓰기 경로가 없다.',
  '2. **항상 경고와 함께** — 후보에는 근거 유형·신뢰도·출처(편#순서)·원문 이미지 주소가 붙고, “미확정 참고용 가설” 문구가 따라간다.',
  '3. **높음도 확정이 아니다** — 전시·간행·연구 인용 전에는 원문 이미지 대조와 사람 검토가 필요하다.',
  '4. **모르면 비워 둔다** — 근거가 없으면 `자동 후보 없음`으로 남긴다. 그럴듯한 글자를 지어내지 않는다.',
  '',
  '## 아홉 가지 근거',
  '- ① 관용구·서간 투식 — 伏惟·謹拜·右謹言·兒郞偉拋樑東 같은 정형구',
  '- ② 날짜·간지·관직·수량·문서 정형 — 연호·간지·육조·품계·단위·“依法典追贈”·“先破□方” 같은 서식',
  '- ③ 경전·고전 인용 — 中庸·論語·大學·千字文 등 인용문 안의 글자(전거 사전 13구절)',
  '- ④ 코퍼스 교차 — 같은 코퍼스 748건에서 앞뒤 문맥이 일치하는 구절(2-gram 색인)',
  '- ⑤ 원문 이미지 — 사람이 IIIF 캔버스·자료관 뷰어에서 남은 필획을 본다(스크립트는 대신하지 않는다)',
  '- ⑥ 잔획·부수 단서 — 보이는 부수·변방(氵·亻·訁·辶)이나 총획으로 후보를 재정렬(부수 사전 20,990자). 맞는 후보가 없으면 끼워 맞추지 않고 불일치를 알린다.',
  '- ⑦ 문서 내부 대조 — 같은 문서의 판독문이 그 자리를 적었는지, 국역이 같은 날짜를 숫자로 풀었는지, 연호 원년+문서 연도로 연수를 셀 수 있는지 본다(예: `光緖□年`·문서 연도 1880 → 六). 근거끼리 어긋나면 후보를 내지 않고, 국역이 `2○일`처럼 스스로 비워 둔 자리는 채우지 않는다. ⑦-d는 빈칸 바로 뒤에 전사자가 적어 둔 괄호 읽기 `(三)`을 그의 판독으로 쓴다(`(?)`·`(…)`는 쓰지 않는다).',
  '- ⑧ 동일 편·문서 교차 — 빈칸을 품은 한자 덩어리 전체(예: `養奴□□處`)가 같은 문서 다른 곳·같은 편 다른 문서·편 해제에 **글자 그대로** 있는지 본다. 단, 같은 편은 2건 이상의 문서가 같은 용어를 쓸 때만, 수량·날짜 글자는 후보로 쓰지 않는다(양안·배지 서식의 빈 자리는 항목마다 값이 다르다).',
  '- ⑩ 국역·해제 대조 — 문서의 국역·해제가 그 자리를 어떤 말로 옮겼는지 보고, 그 말에 해당하는 한자 정형이 있을 때만 후보를 낸다(예: 국역 “소나무를 심어 경계로 삼게 했으나” → `植松□界` = 爲). 국역이 `…`로 비워 둔 자리나 국역이 없는 문서에는 걸리지 않는다.',
  '',
  '## 신뢰도',
  '- `높음`(점수 0.62 이상) — 정형(high) 하나 또는 문맥 근거가 겹칠 때. 그래도 가설이다.',
  '- `중간`(0.38 이상) — 폐쇄집합(육조·12지·품계 등)이나 코퍼스 일치 1건.',
  '- `낮음`(0 이상) — 한쪽 문맥만 맞거나 어휘·투식 하나에만 기댈 때.',
  '- `없음` — 근거 없음. 사람이 원문 이미지를 보고 판독해야 한다.',
  '',
  '## 규칙 사전(단일 출처)',
  '- 규칙 86종·전거 13구절은 저장소 `plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md` 한 곳에 있고, 서버의 `mcp/lib/lacuna_rules.js`는 그 사본이다(CI가 동기화를 검사).',
  '- 파이썬 판(`lacuna_infer.py`)과 자바스크립트 판이 같은 코퍼스 748건 전 자리에서 같은 결과를 낸다(불일치 0건).',
  '',
  '## 쓰는 법 — 한 번에 여러 문서',
  '- `curation_lacuna(ids="EP.02#2,EP.39#1,EP.184#1")` — 문서마다 빈칸·최우선 후보를 한 줄로, 끝에 합계(후보 있음/없음·신뢰도 분포)를 낸다. 한 번에 20건까지(`max_docs`).',
  '',
  '',
  '## 후보를 내지 않은 자리 — 이유를 함께 적는다 (⑨)',
  '- `hangul` 초서·한글 편지 · `name` 인명·지명 · `form` 수량·서식 · `damage` 훼손 과다 · `anchor` 앵커 없음 · `sparse` 근거 부족.',
  '- 이 이유는 후보를 만들지 않는다. 사람이 원문 이미지 한 장으로 확인할 자리와 기계가 손대지 말아야 할 자리를 가르는 표지다.',
  '',
  '## 알려진 한계',
  '- 초서·흘림이 심한 언간, 인명, 지번, 가림(마스킹) 자리는 후보가 잡히지 않는다. 비워 두는 것이 정답이다.',
  '- 연호 연수(`康熙□年`)는 ⑦이 문서 연도로 계산해 준다(문서 연도 − 연호 원년 + 1). 계산이 날짜틀의 남은 글자와 어긋나면 후보를 내지 않는다.',
  '- `(?)`가 붙은 자리는 판독자도 확신하지 못한 글자다 — 후보를 그대로 확정하지 않는다.',
].join('\n');

const RESOURCE_SKILLS = () => [
  `# 스킬 목록 — archive-tools MCP (${SKILLS.length}종)`,
  '',
  ...SKILLS.map((s) => [`## \`${s.id}\` — ${s.name}`, `언제: ${s.when}`, `체인: ${s.chain.map((c) => c.tool).join(' → ')}`, ''].join('\n')),
  '전문은 `curation_skill(skill="<id>")` 로, 실행은 `curation_harness(doc=…, skill="<id>")` 로 합니다.',
].join('\n');

const RESOURCE_HARNESS = () => [
  `# 하네스 계약 — archive-tools MCP (v${HARNESS_VERSION})`,
  '',
  '## 단계(건너뛸 수 없음 — 건너뛴 단계는 이유와 함께 “해당 없음”으로 남는다)',
  ...STAGES.map((s, i) => `${i + 1}. \`${s.id}\` ${s.label} — ${s.gives}`),
  '',
  '## 게이트 3종(모두 통과해야 판정 “완주”)',
  '- 근거 게이트: 후보의 규칙 ID·코퍼스 인용·인용문이 데이터에서 확인되는가',
  '- 환각 게이트: 보고서의 한자가 데이터셋 안의 글자인가(밖의 글자 0)',
  '- 안전 게이트: 64자리 16진 0 · 입력 반사 0 · 민감 패턴 0 · 역할 표기 0',
  '',
  '## 커버리지',
  `- 도구 ${TOOL_NAMES.length}종(${TOOL_NAMES.join(', ')})이 모두 표에 나타나야 하며, “실패”가 하나라도 있으면 미완주다.`,
  '- aks_* 3종은 기본이 “준비”다 — remote=true일 때만 한국고문서자료관을 실제로 조회한다(값이 매번 달라진다).',
  '',
  '## 정직 원칙',
  '- 검토 기록이 없는 문서는 “사람 대조 전 초안”으로 밝힌다.',
  '- 후보가 없는 자리는 “후보 없음 — 사람 판독 필요”로 남긴다(지어내지 않는다).',
  '- 후보는 언제나 “미확정 참고용 가설”이다.',
].join('\n');

const handler = createMcpHandler(
  (server) => {
    const _tool = server.tool.bind(server);
    // 정적 데이터셋(curation_* · doc_type · health)은 외부 세계를 건드리지 않는다 — aks_* 3종만 openWorld
    const STATIC = new Set(['curation_search', 'curation_item', 'curation_episode', 'curation_people',
      'curation_timeline', 'curation_quotes', 'doc_type', 'curation_lacuna', 'curation_stats', 'health',
      'curation_skill', 'curation_script', 'curation_harness', 'search_tools']);
    server.tool = (name, desc, schema, cb) => _tool(name, desc.slice(0, 1024), schema, {
      title: name, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: !STATIC.has(name),
    }, async (args) => clamp(await cb(args)));

    // ── 1. 큐레이션 검색 ──────────────────────────────────────────────
    server.tool('curation_search',
      '「고문서 한 장」 큐레이션 데이터셋(200편 · 문서 726건 — 판독 · 번역 · 해제 · 이야기 전문)에서 낱말 · 한자 · 인물 · 문서유형 · 연대로 찾는다. 조선시대 고문서(고신 · 교지 · 홍패 · 호구단자 · 명문 · 편지 …)를 원문과 함께 읽고 싶을 때 첫 도구. 결과의 id로 curation_item을 부르면 판독·번역 전문이 나온다. 예: query="이언적", query="혼인 납폐서", type="홍패", year_from=1800.',
      {
        query: z.string().default('').describe('찾을 낱말 — 한국어 · 한자 · 이름 · 문서명 일부. 여러 낱말이면 모두 들어간 문서를 먼저 찾고, 없으면 하나라도 들어간 문서를 보여 준다. 비우면 필터만 적용'),
        type: z.string().default('').describe('문서유형 (예: 고신, 교지, 홍패, 호구단자, 명문, 분재기, 편지, 유서)'),
        person: z.string().default('').describe('인물 이름 (예: 이언적, 최진립)'),
        year_from: numSchema('시작 연도 (1000~2100)'),
        year_to: numSchema('끝 연도 (1000~2100)'),
        episode: z.string().default('').describe('편 번호 또는 폴더 이름 (예: "17", "EP.17", "dongnakdang")'),
        scope: z.enum(['series', 'all']).default('series').describe('series=정식 200편(726건)만 · all=번호 전 기획 예시 3편(22건) 포함'),
        limit: numSchema('보여 줄 문서 수 (1~20, 기본 8)'),
        summary_only: z.boolean().default(false).describe('true면 원문 목록 대신 집계 요약(유형·연대·편 분포·표본 3건·절감률)만 돌려준다(Code Execution 요약)'),
      },
      async ({ query, type, person, year_from, year_to, episode, scope, limit, summary_only }) => {
        const notes = [];
        const yf = yearArg(year_from, '시작 연도(year_from)');
        const yt = yearArg(year_to, '끝 연도(year_to)');
        if (yf.error) return text(yf.error);
        if (yt.error) return text(yt.error);
        if (yf.note) notes.push(yf.note);
        if (yt.note) notes.push(yt.note);
        if (yf.value != null && yt.value != null && yf.value > yt.value) {
          return text(`연도 범위가 거꾸로입니다 — year_from=${yf.value}, year_to=${yt.value}.\n`
            + `두 값을 바꿔 다시 불러 주세요(예: year_from=${yt.value}, year_to=${yf.value}).\n`
            + '범위 없이 찾으려면 두 값을 모두 비우면 됩니다.');
        }
        const lim = intArg(limit, { min: 1, max: 20, fallback: 8, label: 'limit' });
        if (lim.error) return text(lim.error);
        if (lim.note) notes.push(lim.note);
        if (episode && !episodeByKey(episode)) {
          return text(`'${episode}' 편을 찾지 못했습니다.\n`
            + `- 편 번호는 1~${C.episodes} 사이입니다(예: "17", "EP.17").\n`
            + `- 번호 전 기획 예시 ${C.episodes_pre_series}편은 폴더 이름으로만 찾을 수 있습니다(scope="all").\n`
            + '- 편 번호 없이 찾으려면 episode를 비우고 query·type·person을 쓰세요.');
        }
        if (String(query || '').trim().length > 60) notes.push(`질의가 깁니다(${String(query).trim().length}자) — 낱말 하나로 줄이면 결과가 더 정확합니다`);
        let r = searchDocs({ query, type, person, yearFrom: yf.value, yearTo: yt.value, episode: episode || null, scope, limit: lim.value });
        let widened = false;
        if (!r.hits.length && scope === 'series') { // 정식 200편에 없으면 번호 전 기획 예시까지 넓혀 본다(숨기지 않고 알린다)
          const w = searchDocs({ query, type, person, yearFrom: yf.value, yearTo: yt.value, episode: episode || null, scope: 'all', limit: lim.value });
          if (w.hits.length) {
            r = w;
            widened = true;
          }
        }
        if (!r.hits.length) {
          return text(withNotes(`큐레이션에서 '${query || '(필터)'}'에 맞는 문서가 없습니다(편 ${C.episodes} · 문서 ${C.docs}).\n`
            + '- 표기·연도를 바꿔 보세요(예: "고신" → "교지", "유관순" → "판결문").\n'
            + '- 데이터셋에 없을 수 있습니다 — 이 데이터셋은 사람이 고른 726건입니다(자료관 전체가 아님).\n'
            + '- 자료관 원본을 직접 훑으려면 aks_catalog → aks_manifest.\n- 문서 유형 이름이 낯설면 doc_type(query="고신")으로 사전을 보세요.', notes));
        }
        const toks = String(query || '').split(/\s+/).filter(Boolean);
        const lines = r.hits.map((i, k) => {
          const d = DOCS[i];
          const ep = episodeOf(d);
          const ex = excerpt(d.story || d.summary || d.translation, toks[0] || '', 150);
          return `${k + 1}. [${docRef(d)}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${d.title}`
            + (ep && ep.collection ? `\n   소장처: ${ep.collection}` : `\n   소장처: ${placeOf(d, ep)}`)
            + (ex ? `\n   ${ex}` : '');
        });
        const modeNote = (r.mode === 'any' ? '\n※ 모든 낱말이 함께 든 문서가 없어, 하나라도 든 문서를 보여 줍니다.' : '')
          + (widened ? `\n※ 정식 200편에는 없고, 번호 전 기획 예시 ${C.episodes_pre_series}편에서 찾았습니다(scope="all").` : '');
        const raw = `「고문서 한 장」 큐레이션 검색 — '${query || '(필터)'}' ${r.total}건 중 ${r.hits.length}건`
          + ` (전체 ${C.episodes}편 · 문서 ${C.docs}건)` + modeNote + '\n\n' + lines.join('\n\n')
          + `\n\n→ 전문(판독·번역·해제·링크): curation_item(id="${docRef(DOCS[r.hits[0]])}")`
          + '\n→ 원문 인용 검색: curation_quotes(query="…") · 인물: curation_people · 연표: curation_timeline';
        if (!summary_only) return text(withNotes(raw, notes));
        const hd = r.hits.map((i) => DOCS[i]);
        const sm = [
          `■ 큐레이션 검색 요약 '${query || '(필터)'}' — ${r.total}건 중 표시 ${r.hits.length}건(전체 ${C.episodes}편 · 문서 ${C.docs}건)`,
          `문서유형 분포: ${distLine(countBy(hd.map((d) => d.type || '유형 미상'), 6))}`,
          `연대 분포: ${distLine(countBy(hd.map((d) => d.year ? `${Math.floor((d.year - 1) / 100) + 1}세기` : '연도 미상'), 5))}`,
          `편 상위: ${distLine(countBy(hd.map((d) => d.ep || episodeOf(d)?.key || '(번호 전)'), 5))}`,
          '표본:', ...sampleLines(hd.map((d) => `[${docRef(d)}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${d.title}`), 3),
          '→ 전문: curation_item(id=…) · 전체 목록: summary_only=false',
        ].join('\n');
        return text(withNotes(sm + '\n' + savingsLine(raw, sm), notes));
      });

    // ── 2. 문서 상세 ─────────────────────────────────────────────────
    server.tool('curation_item',
      '큐레이션 문서 한 건의 전문 — 소장처(문중·기관 · 유형 · 지역) · 판독(이미지에서 읽은 글자) · 원문 · 번역 · 해제 · 요약 · 이야기와 전시 웹페이지 · 수업 활동지 · 카드뉴스 · IIIF · 원본 뷰어 링크까지. id는 자료ID 또는 "EP.17#3"(편#순서). part로 읽기/이야기/메타만 골라 받을 수 있다.',
      {
        id: z.string().describe('자료ID(G002+AKS+…) 또는 "EP.17#3" · "dongnakdang#2"'),
        part: looseSchema('all=전문 · reading=판독·원문·번역·해제 · story=이야기·캡션 · meta=머리 정보와 링크만', 'all'),
        max_chars: numSchema('항목별 글자 상한 400~6000(기본 3000, 원문·번역은 더 넉넉)'),
      },
      async ({ id, part, max_chars }) => {
        const p = pickPart(part, ['all', 'reading', 'story', 'meta'], 'all');
        if (p.error) return text(p.error);
        const mc = intArg(max_chars, { min: 400, max: 6000, fallback: 3000, label: 'max_chars' });
        if (mc.error) return text(mc.error);
        const i = findDoc(id);
        if (i == null) {
          const ep = String(id || '').match(/^\s*(?:EP\.?)?\s*(\d{1,4})\s*#/i);
          const hint = ep && Number(ep[1]) > C.episodes ? `\n- ${ep[1]}편은 없습니다 — 편 번호는 1~${C.episodes} 사이입니다.` : '';
          return text(`'${id}' 문서를 찾지 못했습니다. 자료ID 전체 또는 "EP.17#3" 형식으로 주세요.${hint}\n찾는 법: curation_search(query="…")`);
        }
        return text(withNotes(itemBody(DOCS[i], p.value, mc.value), [mc.note]));
      });

    // ── 3. 편 상세 ───────────────────────────────────────────────────
    server.tool('curation_episode',
      '「고문서 한 장」 한 편(회차)의 구성 — 제목 · 소장처 · 시대 · 기획 의도 · 큐레이터 노트 · 문서 목록과 이 편의 산출물 링크(전시 웹페이지 · 수업 활동지 · 카드뉴스 · IIIF · 기록 꾸러미). 200편 모두 같은 구조.',
      {
        episode: z.string().describe('편 번호 또는 폴더 이름 (예: "17", "EP.17", "dongnakdang")'),
        part: looseSchema('all=전부 · list=문서 목록만 · meta=기획 의도와 링크만', 'all'),
      },
      async ({ episode, part }) => {
        const p = pickPart(part, ['all', 'list', 'meta'], 'all');
        if (p.error) return text(p.error);
        const ep = episodeByKey(episode);
        if (!ep) return text(`'${episode}' 편을 찾지 못했습니다.\n- 편 번호는 1~${C.episodes} 사이입니다(예: "17", "EP.17").\n- 번호 전 기획 예시 ${C.episodes_pre_series}편은 폴더 이름으로만 찾을 수 있습니다(예: "dongchundang-marriage").`);
        const docs = docsOfEpisode(ep);
        const rows = [`[${ep.ep}] ${ep.title}`, `소장처: ${ep.collection}${ep.kind ? ` · ${ep.kind}` : ''}${ep.region ? ` · ${ep.region}` : ''}`,
          `문서 ${ep.docs}건 · 연도 ${ep.years.length ? `${ep.years[0]}~${ep.years[ep.years.length - 1]}` : '미상'}${ep.emotion ? ` · 정서: ${ep.emotion}` : ''}`];
        if (p.value !== 'list') {
          if (ep.purpose) rows.push('', '■ 기획 의도', ep.purpose);
          if (ep.message) rows.push('', '■ 전하고 싶은 것', ep.message);
          if (ep.wish && ep.wish !== ep.message) rows.push('', '■ 큐레이터 노트 — 전하고 싶은 것', ep.wish);
          if (ep.backstage) rows.push('', '■ 만들며 있었던 일', ep.backstage);
          if (ep.question) rows.push('', '■ 남겨 둔 질문', ep.question);
        }
        if (p.value !== 'meta') {
          rows.push('', '■ 문서 목록');
          for (const d of docs) rows.push(`${d.o}. [${docRef(d)}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${d.title}${d.persons.length ? ` (${d.persons.join(', ')})` : ''}`);
        }
        rows.push('', '■ 이 편의 산출물');
        rows.push(`- 갤러리: ${GALLERY}/${ep.slug}/`);
        rows.push(`- 전시 웹페이지: ${GALLERY}/${ep.slug}/exhibit.html`);
        rows.push(`- 수업 활동지: ${GALLERY}/${ep.slug}/handout.html`);
        rows.push(`- 카드뉴스: ${GALLERY}/${ep.slug}/cards/00_표지.jpg (문서별 01~${String(ep.docs).padStart(2, '0')})`);
        rows.push(`- 기록 꾸러미: ${GALLERY}/${ep.slug}/record.json · 검토지: ${GALLERY}/${ep.slug}/proof.html`);
        if (ep.iiif) rows.push(`- IIIF 매니페스트: ${ep.iiif}manifest.json`);
        if (docs[0]) rows.push('', `→ 전문: curation_item(id="${docRef(docs[0])}")`);
        return text(rows.join('\n'));
      });

    // ── 4. 인물 ─────────────────────────────────────────────────────
    server.tool('curation_people',
      '큐레이션에 나오는 인물 258명 찾아보기 — 이름으로 찾으면 그 사람이 적힌 문서와 편을 보여 준다(여러 편에 걸친 인물 포함). 문서에 적힌 이름만 세며, 같은 이름이 같은 사람인지는 문서로 확인해야 한다.',
      {
        query: z.string().default('').describe('이름 일부 (예: "이언적", "최진립", "김씨")'),
        limit: numSchema('보여 줄 인물 수 (1~60, 기본 15)'),
        summary_only: z.boolean().default(false).describe('true면 원문 목록 대신 집계 요약(인물 수·문서 수 분포·표본 3명)만 돌려준다'),
      },
      async ({ query, limit, summary_only }) => {
        const lim = intArg(limit, { min: 1, max: 60, fallback: 15, label: 'limit' });
        if (lim.error) return text(lim.error);
        const r = peopleSearch(query, lim.value);
        if (!r.total) return text(`'${query}' 이름을 찾지 못했습니다. 성 없이 이름만(예: "관순") 또는 다른 표기로 시도해 보세요.`);
        const lines = r.rows.map(([name, idx]) => {
          const eps = [...new Set(idx.map((i) => DOCS[i].ep).filter(Boolean))];
          const refs = idx.slice(0, 4).map((i) => `${docRef(DOCS[i])} ${DOCS[i].year || ''} ${oneLine(DOCS[i].title, 46)}`);
          return `- ${name} — 문서 ${idx.length}건${eps.length > 1 ? ` · ${eps.length}편` : ''}\n  ${refs.join('\n  ')}${idx.length > 4 ? `\n  …외 ${idx.length - 4}건` : ''}`;
        });
        const first = r.rows[0][1][0];
        const raw = `인물 ${r.total}명 중 ${r.rows.length}명 (문서에 적힌 이름 기준)\n\n` + lines.join('\n')
          + `\n\n→ 그 사람 문서 전문: curation_item(id="${docRef(DOCS[first])}") · 이름이 본문에 나오는 곳: curation_search(query="${r.rows[0][0]}")`;
        if (!summary_only) return text(raw);
        const sm = [
          `■ 인물 검색 요약 '${query}' — ${r.total}명 중 ${r.rows.length}명 표시(문서에 적힌 이름 기준)`,
          `문서 수 상위: ${distLine(countBy(r.rows.map(([name, idx]) => `${name} ${idx.length}건`), 6))}`,
          `여러 편에 걸친 인물: ${r.rows.filter(([, idx]) => new Set(idx.map((i) => DOCS[i].ep).filter(Boolean)).size > 1).length}명`,
          '표본:', ...sampleLines(r.rows.map(([name, idx]) => `${name} — 문서 ${idx.length}건 · ${docRef(DOCS[idx[0]])} ${DOCS[idx[0]].year || ''} ${oneLine(DOCS[idx[0]].title, 50)}`), 3),
          '→ 인물별 문서 목록: summary_only=false',
        ].join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 5. 연표 ─────────────────────────────────────────────────────
    server.tool('curation_timeline',
      '큐레이션 문서 726건의 연표 — 연도 범위로 그 시대 문서를 시간순으로 본다(연대 미상 52건 제외). 연도는 문서명·연호에서 읽은 값이고, 추정·자료관 연대는 데이터에 근거가 표시돼 있다.',
      {
        year_from: numSchema('시작 연도 (예: 1592)'),
        year_to: numSchema('끝 연도 (예: 1700)'),
        episode: z.string().default('').describe('한 편 안에서만 볼 때(예: "17")'),
        limit: numSchema('보여 줄 문서 수 (1~60, 기본 25)'),
        summary_only: z.boolean().default(false).describe('true면 원문 연표 대신 집계 요약(세기·유형 분포·표본 3건)만 돌려준다'),
      },
      async ({ year_from, year_to, episode, limit, summary_only }) => {
        const notes = [];
        const yf = yearArg(year_from, '시작 연도(year_from)');
        const yt = yearArg(year_to, '끝 연도(year_to)');
        if (yf.error) return text(yf.error);
        if (yt.error) return text(yt.error);
        if (yf.note) notes.push(yf.note);
        if (yt.note) notes.push(yt.note);
        if (yf.value != null && yt.value != null && yf.value > yt.value) {
          return text(`연도 범위가 거꾸로입니다 — year_from=${yf.value}, year_to=${yt.value}. 두 값을 바꿔 다시 불러 주세요.`);
        }
        const lim = intArg(limit, { min: 1, max: 60, fallback: 25, label: 'limit' });
        if (lim.error) return text(lim.error);
        if (lim.note) notes.push(lim.note);
        const r = timelineDocs({ yearFrom: yf.value, yearTo: yt.value, episode: episode || null, limit: lim.value });
        if (!r.total) return text('그 범위에 연대가 적힌 문서가 없습니다. 범위를 넓히거나 curation_search(type=…)로 찾아보세요.');
        const lines = r.rows.map((d) => `${d.year} · [${docRef(d)}] ${d.type || '유형 미상'} · ${oneLine(d.title, 70)}`);
        const raw = `연표 ${yf.value ?? C.span[0]}~${yt.value ?? C.span[1]} — ${r.total}건 중 ${r.rows.length}건(시간순)\n\n`
          + lines.join('\n')
          + `\n\n※ 전체 연대 범위 ${C.span[0]}–${C.span[1]}년 · 연대가 적히지 않은 문서는 이 목록에서 빠집니다.`
          + `\n→ 전문: curation_item(id="${docRef(r.rows[0])}")`;
        if (!summary_only) return text(withNotes(raw, notes));
        const sm = [
          `■ 연표 요약 ${yf.value ?? C.span[0]}~${yt.value ?? C.span[1]} — ${r.total}건 중 ${r.rows.length}건(시간순)`,
          `세기 분포: ${distLine(countBy(r.rows.map((d) => `${Math.floor((d.year - 1) / 100) + 1}세기`), 6))}`,
          `문서유형: ${distLine(countBy(r.rows.map((d) => d.type || '유형 미상'), 5))}`,
          '표본:', ...sampleLines(r.rows.map((d) => `${d.year} · [${docRef(d)}] ${d.type || '유형 미상'} · ${d.title}`), 3),
          '→ 전체 연표: summary_only=false',
        ].join('\n');
        return text(withNotes(sm + '\n' + savingsLine(raw, sm), notes));
      });

    // ── 6. 인용 ─────────────────────────────────────────────────────
    server.tool('curation_quotes',
      '문서 위에 적힌 문장 763곳 — "현대어 풀이(原文)" 쌍으로 검색한다. 각주·강의·전시에 그대로 인용할 수 있는 원문과 그 뜻. 낱말 또는 한자로 찾는다.',
      {
        query: z.string().default('').describe('찾을 낱말 · 한자 (예: "농사", "課農桑", "어머니")'),
        limit: numSchema('보여 줄 인용 수 (1~30, 기본 15)'),
        summary_only: z.boolean().default(false).describe('true면 원문 인용 목록 대신 집계 요약(편 분포·표본 3곳)만 돌려준다'),
      },
      async ({ query, limit, summary_only }) => {
        const lim = intArg(limit, { min: 1, max: 30, fallback: 15, label: 'limit' });
        if (lim.error) return text(lim.error);
        const rows = quotesSearch(query, lim.value);
        if (!rows.length) return text(`'${query}'가 든 인용을 찾지 못했습니다. 더 짧은 낱말이나 한자 한두 자로 시도해 보세요.`);
        const lines = rows.map(([q, d], k) => `${k + 1}. "${q.h}" (${q.o})\n   — [${docRef(d)}] ${d.year || ''} ${oneLine(d.title, 60)}`);
        const raw = `원문 인용 ${rows.length}곳${query ? ` — '${query}'` : ''}\n\n` + lines.join('\n')
          + '\n\n※ 인용은 데이터셋의 판독 · 이야기에서 그대로 가져온 값입니다. 인용할 때 출처는 문서명과 한국학중앙연구원 한국고문서자료관입니다.'
          + `\n→ 문서 전문: curation_item(id="${docRef(rows[0][1])}")`;
        if (!summary_only) return text(raw);
        const sm = [
          `■ 원문 인용 요약${query ? ` '${query}'` : ''} — ${rows.length}곳`,
          `편 분포: ${distLine(countBy(rows.map(([, d]) => d.ep || episodeOf(d)?.key || '(번호 전)'), 5))}`,
          `문서유형: ${distLine(countBy(rows.map(([, d]) => d.type || '유형 미상'), 5))}`,
          '표본:', ...sampleLines(rows.map(([q, d]) => `"${sumLine(q.h, 60)}" (${sumLine(q.o, 40)}) — [${docRef(d)}] ${d.year || ''} ${d.title}`), 3),
          '→ 전체 인용 목록: summary_only=false',
        ].join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 7. 문서 유형 사전 ────────────────────────────────────────────
    server.tool('doc_type',
      '고문서 유형 사전 — 고신 · 교지 · 홍패 · 백패 · 호구단자 · 준호구 · 납폐서 · 명문 · 분재기 · 완문 · 소지 · 상량문 … 의 뜻과 읽는 법(서식 설명), 그리고 데이터셋에서 그 유형의 실제 문서 예. 낯선 문서 이름을 만났을 때.',
      {
        query: z.string().describe('문서 유형 이름 (예: "홍패", "준호구", "분재기") — 이름 일부로도 찾는다'),
        summary_only: z.boolean().default(false).describe('true면 사전 전문 대신 한 줄 요약·예시 문서만 돌려준다'),
      },
      async ({ query, summary_only }) => {
        const g = glossaryLookup(query);
        if (!g) {
          const near = ['고신', '교지', '홍패', '호구단자', '명문', '분재기', '유서', '소지'].join(' · ');
          return text(`'${query}' 유형을 사전에서 찾지 못했습니다. 자주 쓰는 유형: ${near}\n데이터셋 검색: curation_search(query="${query}")`);
        }
        const ex = examplesOfType(g.term, 3);
        const rows = [`■ ${g.term}`, g.meaning || ''];
        if (g.read_guide) rows.push('', '읽는 법: ' + g.read_guide);
        if (ex.length) {
          rows.push('', '■ 데이터셋의 실제 문서');
          for (const d of ex) rows.push(`- [${docRef(d)}] ${d.year || '연도 미상'} ${oneLine(d.title, 60)}`);
          rows.push(`→ 판독·번역: curation_item(id="${docRef(ex[0])}")`);
        }
        rows.push('', `※ ${C.types}개 유형이 데이터셋에 나옵니다. 유형별 검색: curation_search(type="${g.term}")`);
        const raw = rows.filter(Boolean).join('\n');
        if (!summary_only) return text(raw);
        const sm = [
          `■ 유형 사전 요약 — ${g.term}`,
          `${sumLine(g.meaning || '', 120)}`,
          g.read_guide ? `읽는 법: ${sumLine(g.read_guide, 120)}` : '',
          ex.length ? `예시 문서 ${ex.length}건: ${ex.map((d) => `[${docRef(d)}] ${d.year || ''} ${sumLine(d.title, 40)}`).join(' · ')}` : '',
          `데이터셋 유형 ${C.types}개`,
        ].filter(Boolean).join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 8. 빈칸(□) 추정 후보 ───────────────────────────────────────
    server.tool('curation_lacuna',
      '고문서 훼손 빈칸(□)의 추정 후보 — 원문은 그대로 두고 근거 · 신뢰도 · 출처(EP.xx#y) · 원문 이미지 주소를 함께 낸다. 근거는 ① 관용구·서간 투식 ② 날짜·간지·관직·수량 정형 ③ 경전 인용 ④ 같은 데이터셋 다른 문서와의 문맥 교차 ⑤ 원문 이미지(사람 확인) ⑥ 잔획·부수 단서(partial_clue) ⑦ 문서 내부 대조(같은 문서의 판독문·국역·연호+문서 연도) ⑧ 동일 편·문서 교차(같은 문서·같은 편에 그 글자가 든 구절이 글자 그대로 있는지) ⑩ 국역·해제 대조(문서의 국역·해제가 그 자리를 어떤 말로 옮겼는지 — 그 말에 맞는 한자 정형이 있을 때만, 국역이 비면 내지 않는다). id로 문서 하나("EP.02#2"), ids로 여러 문서를 한 번에("EP.02#2,EP.39#1"), ep로 편 하나("145")의 □ 있는 문서 요약, text로 임의의 한문(□ 포함, 2,000자 이하)을 즉시 추론한다 — text는 코퍼스 748건을 기준으로 대조하고 doc_type(선택)으로 규칙을 좁혀다. partial_clue로 보이는 부수·변방(氵·亻·訁·辶·日·木·心·艹 등)이나 이름(삼수변·사람인변), 총획(10획)을 주면 그 단서에 맞는 글자를 후보 앞에 놓는다 — 맞는 후보가 없으면 끼워 맞추지 않고 단서 불일치를 밝힌다. 후보를 내지 않은 자리에는 이유(⑨ 훼손 과다·인명·지명·초서·한글·수량·서식·앵커 없음·근거 부족)를 붙인다. 결과는 “미확정 참고용 가설”이며 원문 판독이 아니다. 빈칸마다 위치를 한 가지 문장으로 고정해 낸다 — `위치: 원문 31번째 글자부터 1글자 · slot_index_1based=1 (총 2자리)`(판독문이면 ‘판독문 N번째 글자부터’). 같은 자리를 다시 불러도 이 문구는 달라지지 않으니, 답에는 이 문장을 그대로 옮겨 쓴다. 예: curation_lacuna(id="EP.02#2") → 二十□行 의 후보 日(높음). curation_lacuna(ids="EP.02#2,EP.39#1") → 문서마다 최우선 후보와 합계. curation_lacuna(text="兼□□使爲差定事") → 防禦(높음). curation_lacuna(text="承□院", partial_clue="氵") → 단서 불일치 안내.',
      {
        id: z.string().default('').describe('문서 ID — 자료ID 또는 "EP.02#2"(편#순서). 비우면 ids·ep·text로 넘어간다'),
        ids: listSchema('여러 문서를 한 번에 — 쉼표로 나열("EP.02#2,EP.39#1") 또는 문자열 배열. 문서마다 빈칸·최우선 후보를 한 줄로 주고 끝에 합계(후보 있음/없음·신뢰도 분포)를 낸다. 최대 20건(max_docs)'),
        ep: z.string().default('').describe('편 번호 또는 폴더 이름 (예: "145", "EP.145") — id 없이 그 편에서 □가 있는 문서를 요약'),
        text: z.string().default('').describe('임의 텍스트 — □(빈칸)를 넣은 고문서 한문 한두 줄(최대 2,000자). id·ids·ep 없이 이것만 주면 코퍼스 748건과 대조해 즉시 추론한다'),
        doc_type: z.string().default('').describe('text의 문서 유형(선택) — 예: 간찰, 전령, 차첩, 소지. 규칙의 유형 정합(types)에 쓴다'),
        partial_clue: z.string().default('').describe('잔획·부수 단서(선택) — 보이는 부수·변방(氵 亻 訁 辶 日 木 心 艹 金 手 口 女 王 山 石 禾 竹 …)이나 이름(삼수변·사람인변·책받침·날일·나무목·초두머리), 총획(예: 10획). 맞는 후보를 앞에 놓고, 맞는 후보가 없으면 끼워 맞추지 않고 단서 불일치를 알린다'),
        field: looseSchema('original=판독 전 원문(기본) · read=판독문 · all=둘 다', 'original'),
        max_candidates: numSchema('보여 줄 후보 수 (1~5, 기본 3)'),
        max_docs: numSchema('ids 일괄 조회에서 한 번에 볼 문서 수 (1~20, 기본 12)'),
        summary_only: z.boolean().default(false).describe('true면 문서별 후보 전문 대신 집계 요약(문서 수·후보 있음/없음·신뢰도 분포·표본 3줄)만 돌려준다'),
      },
      // text 는 lib/text.js 의 응답 헬퍼 이름이기도 하다 — 인자는 query_text 로 받아 그림자를 피한다
      async ({ id, ids, ep, text: query_text, doc_type, field, max_candidates, partial_clue, max_docs, summary_only }) => {
        const f = pickField(field);
        if (f.error) return text(f.error);
        const mc = intArg(max_candidates, { min: 1, max: 5, fallback: 3, label: 'max_candidates' });
        if (mc.error) return text(mc.error);
        const md = intArg(max_docs, { min: 1, max: 20, fallback: 12, label: 'max_docs' });
        if (md.error) return text(md.error);
        const idx = lacunaIndex();
        const out = lacunaToolText({
          docs: DOCS,
          docRef,
          findDoc,
          episodeByKey,
          docsOfEpisode,
          iiifOf: (d) => idx.iiif.get(d.ep) || '',
          corpus: idx.corpus,
          cites: idx.cites,
          pools: idx.pools,
          counts: { episodes: C.episodes, episodes_pre_series: C.episodes_pre_series, docs: C.docs, docs_pre_series: C.docs_pre_series },
        }, { id, ids: idList(ids), ep, field: f.value, maxCandidates: mc.value, text: query_text, docType: doc_type, partialClue: partial_clue, maxDocs: md.value });
        if (!summary_only) return text(withNotes(out, [mc.note, md.note]));
        const sm = summarizeTextBlock(out, { title: '빈칸 추정 요약', sample: 3 });
        return text(withNotes(sm + '\n' + savingsLine(out, sm), [mc.note, md.note]));
      });

    // ── 9. 통합 통계 ────────────────────────────────────────────────
    server.tool('curation_stats',
      '「고문서 한 장」 데이터셋의 규모와 분포 — 편·문서·소장처·연대 범위·판독 한자·인용·인물 수, 문서 유형·세기·소장처 종류·지역 분포, 검토 진행 상황. 데이터의 지문(SHA-256)도 함께 준다.',
      {},
      async () => {
        const rd = DATA.reading || {};
        const byType = {};
        const byCentury = {};
        const byKind = {};
        const byRegion = {};
        const byColl = {};
        for (const d of DOCS) {
          if (!d.ep) continue; // 발행 지표(편 200 · 문서 726)와 같은 범위 — 번호 전 기획 예시는 뺀다
          byType[d.type || '미상'] = (byType[d.type || '미상'] || 0) + 1;
          if (d.year) {
            const c = `${Math.floor((d.year - 1) / 100) + 1}세기`;
            byCentury[c] = (byCentury[c] || 0) + 1;
          }
          const ep = episodeOf(d);
          if (ep) {
            byKind[ep.kind || '미상'] = (byKind[ep.kind || '미상'] || 0) + 1;
            byRegion[ep.region || '미상'] = (byRegion[ep.region || '미상'] || 0) + 1;
            byColl[ep.collection] = (byColl[ep.collection] || 0) + 1;
          }
        }
        const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n)
          .map(([k, v]) => `${k} ${v}`).join(' · ');
        const lines = [
          DATA.source.series,
          `편 ${C.episodes} · 문서 ${C.docs}건 · 소장처 ${C.collections}곳 · 연대 ${C.span[0]}–${C.span[1]}년`,
          `판독 한자 ${C.hanja.toLocaleString('en-US')}자 · 원문 인용 ${C.quotes_series}곳 · 인물 ${C.people}명 · 문서 유형 ${C.types}개`,
          `읽기: 판독 ${rd.read}건 · 번역 ${rd.translated}건 · 판독 불가 글자(□) ${rd.unknown} · 불확실(?) ${rd.unsure} · 날짜 언급 ${rd.date_mentions}`,
          rd.quote_issues && rd.quote_issues.length ? `인용 대조 불일치 ${rd.quote_issues.length}건` : '인용 대조: 763곳 전부 원문과 일치',
          rd.date_issues && rd.date_issues.length ? `날짜가 어긋난 문서: ${rd.date_issues.join(', ')}(원문 그대로 두고 해제에 밝힘)` : '',
          `이 밖에 번호 전 기획 예시 ${C.episodes_pre_series}편 · ${C.docs_pre_series}건(scope="all"로 검색)`,
          '',
          `■ 문서 유형 상위: ${top(byType, 12)}`,
          `■ 세기 분포: ${top(byCentury, 8)}`,
          `■ 소장처 종류(문서 수): ${top(byKind, 6)}`,
          `■ 지역(문서 수): ${top(byRegion, 8)}`,
          `■ 문서 많은 소장처: ${top(byColl, 5)}`,
          '',
          `■ 데이터 지문: sha256 ${DATASET_SHA256}`,
          `■ 출처: ${DATA.source.archive} · 갤러리 ${DATA.source.gallery}`,
          `■ 이용: ${DATA.source.license}`,
        ];
        return text(lines.filter((x) => x !== '').join('\n'));
      });

    // ── 10. 소장처 목록 ─────────────────────────────────────────────
    server.tool('aks_catalog',
      '한국고문서자료관(archive.aks.ac.kr) 소장처 목록 173곳 — 문중 · 서원향교 · 박물관도서관 · 공공기관 · 사찰 · 촌락 · 개인. 분류·지역·이름으로 걸러 본다. 소장처를 고르면 aks_manifest로 그 안의 문서 목록을 읽는다.',
      {
        group: z.string().default('').describe('분류 (문중 · 서원향교 · 박물관도서관 · 공공기관 · 사찰 · 촌락 · 개인 · 기타)'),
        region: z.string().default('').describe('지역 또는 지명 (예: "경상북도", "경주", "제주")'),
        query: z.string().default('').describe('소장처 이름 일부 (예: "독락당", "경성당")'),
        limit: numSchema('보여 줄 소장처 수 (1~80, 기본 30)'),
        summary_only: z.boolean().default(false).describe('true면 소장처 목록 대신 집계 요약(분류·지역 분포·표본)만 돌려준다'),
      },
      async ({ group, region, query, limit, summary_only }) => {
        const lim = intArg(limit, { min: 1, max: 80, fallback: 30, label: 'limit' });
        if (lim.error) return text(lim.error);
        const q = String(query || '').toLowerCase();
        const rows = CATALOG_COLLECTIONS.filter((c) => (!group || c.group.includes(group))
          && (!region || c.region.includes(region) || c.name.includes(region))
          && (!q || `${c.name} ${c.region}`.toLowerCase().includes(q)));
        const groups = {};
        for (const c of CATALOG_COLLECTIONS) groups[c.group] = (groups[c.group] || 0) + 1;
        if (!rows.length) {
          return text(`조건에 맞는 소장처가 없습니다. 분류: ${Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(' · ')}\n`
            + '이름 찾기는 aks_find(query="…")를 쓰세요.');
        }
        const lines = rows.slice(0, lim.value).map((c) => `[${c.id}] ${c.group} > ${c.region || '—'} > ${c.name}\n   → aks_manifest(name="${c.name}")`);
        const raw = `한국고문서자료관 소장처 ${rows.length}곳 (전체 ${CATALOG_COLLECTIONS.length}곳 · 분류: ${Object.entries(groups).map(([k, v]) => `${k} ${v}`).join(' · ')})\n\n`
          + lines.join('\n')
          + (rows.length > lim.value ? `\n…외 ${rows.length - lim.value}곳 — limit을 올리거나 group·region으로 좁히세요.` : '')
          + '\n\n※ 문서 목록은 실시간 조회입니다(사이트 응답에 따라 시간이 걸릴 수 있음).';
        if (!summary_only) return text(raw);
        const shown = rows.slice(0, lim.value);
        const sm = [
          `■ 소장처 목록 요약 — 조건에 맞는 ${rows.length}곳 중 ${shown.length}곳 표시(전체 ${CATALOG_COLLECTIONS.length}곳)`,
          `분류 분포: ${distLine(countBy(shown.map((c) => c.group), 6))}`,
          `지역 상위: ${distLine(countBy(shown.map((c) => c.region || '—'), 5))}`,
          '표본:', ...sampleLines(shown.map((c) => `[${c.id}] ${c.group} > ${c.region || '—'} > ${c.name}`), 3),
          '→ 전체 목록: summary_only=false',
        ].join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 11. 소장처 이름 찾기 ────────────────────────────────────────
    server.tool('aks_find',
      '소장처 이름으로 한국고문서자료관 찾기 — "동춘당 송준길", "독락당", "경성당"처럼 부르는 이름으로 후보와 data_url을 찾는다. aks_manifest에 이름을 그대로 넘겨도 된다.',
      {
        query: z.string().describe('소장처 이름 또는 그 일부 (지역명 · 성씨 · 인물명도 됨)'),
        limit: numSchema('보여 줄 후보 수 (1~20, 기본 8)'),
        summary_only: z.boolean().default(false).describe('true면 후보 목록 대신 요약(이름·분류·표본)만 돌려준다'),
      },
      async ({ query, limit, summary_only }) => {
        const lim = intArg(limit, { min: 1, max: 20, fallback: 8, label: 'limit' });
        if (lim.error) return text(lim.error);
        const toks = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
        const scored = CATALOG_COLLECTIONS.map((c) => {
          const hay = `${c.group} ${c.region} ${c.name}`.toLowerCase();
          const hit = toks.filter((t) => hay.includes(t)).length;
          return { c, hit };
        }).filter((x) => x.hit > 0).sort((a, b) => b.hit - a.hit || a.c.name.localeCompare(b.c.name));
        if (!scored.length) return text(`'${query}'로 찾지 못했습니다. 지역명·성씨·인물명 등 다른 낱말로 시도하거나 aks_catalog로 목록을 보세요.`);
        const full = scored.filter((x) => x.hit === toks.length);
        const rows = (full.length ? full : scored).slice(0, lim.value);
        const raw = `'${query}' — ${rows.length}곳${full.length ? '' : ' (모든 낱말이 맞는 곳은 없어 일부만 맞는 곳을 보여 줍니다)'}\n\n`
          + rows.map(({ c }) => `[${c.id}] ${c.group} > ${c.region || '—'} > ${c.name}\n   → aks_manifest(name="${c.name}")`).join('\n')
          + '\n\n※ aks_manifest는 이 소장처의 문서 트리를 실시간으로 읽습니다.';
        if (!summary_only) return text(raw);
        const sm = [
          `■ 소장처 찾기 요약 '${query}' — ${rows.length}곳${full.length ? '' : ' (일부만 맞는 곳)'}`,
          `분류 분포: ${distLine(countBy(rows.map(({ c }) => c.group), 5))}`,
          `이름: ${rows.map(({ c }) => c.name).join(' · ')}`,
          '표본:', ...sampleLines(rows.map(({ c }) => `[${c.id}] ${c.group} > ${c.region || '—'} > ${c.name}`), 3),
          '→ 전체 후보: summary_only=false',
        ].join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 12. 소장처 문서 목록(실시간) ────────────────────────────────
    server.tool('aks_manifest',
      '한국고문서자료관 소장처 안의 문서 목록을 실시간으로 읽는다 — 문서마다 자료ID · 문서명 · 페이지 수 · 원본 뷰어 링크. 정규식 match로 문서를 골라낼 수 있다(예: "유지|소지|명문"). 목록만 필요하면 pages=0(빠름), 페이지 수까지 보려면 pages=8~20.',
      {
        name: z.string().default('').describe('소장처 이름 (aks_find · aks_catalog로 확인)'),
        data_url: z.string().default('').describe('소장처 data-url (?itemId=book&…) — 이름 대신 직접 줄 때'),
        match: z.string().default('').describe('문서명 정규식 (예: "유지|소지", "상량문") — 비우면 전부'),
        limit: numSchema('보여 줄 문서 수 (1~50, 기본 20)'),
        pages: numSchema('페이지 수를 조회할 문서 수 0~20(0이면 조회 안 함 — 가장 빠름)'),
        summary_only: z.boolean().default(false).describe('true면 문서 목록 대신 집계 요약(총 건수·분류·표본 3건)만 돌려준다'),
      },
      async ({ name, data_url, match, limit, pages, summary_only }) => {
        const lim = intArg(limit, { min: 1, max: 50, fallback: 20, label: 'limit' });
        if (lim.error) return text(lim.error);
        const pg = intArg(pages, { min: 0, max: 20, fallback: 0, label: 'pages' });
        if (pg.error) return text(pg.error);
        let target = null;
        if (data_url) {
          // 이 서버는 archive.aks.ac.kr만 읽는다 — 다른 주소를 받으면 서버가 대신 요청하는 통로가 된다.
          const u = String(data_url).trim();
          let host = '';
          try {
            if (/^https?:/i.test(u)) host = new URL(u).hostname.toLowerCase();
          } catch { host = ''; }
          const pathOnly = u.startsWith('?') || (!/^https?:/i.test(u) && u.includes('itemId='));
          if (!pathOnly && host !== 'archive.aks.ac.kr') {
            return text(`data_url은 한국고문서자료관(https://archive.aks.ac.kr) 주소만 받습니다 — 받은 값: ${u.slice(0, 80)}\n`
              + '이 서버는 읽기 전용이며, 다른 주소를 대신 열지 않습니다.\n'
              + '- 소장처 이름으로 찾으려면 aks_find(query="…") → name을 주세요.\n'
              + '- 자료관 뷰어 주소라면 https://archive.aks.ac.kr/… 형태로 주세요.');
          }
          target = { name: name || '(직접 지정)', data_url, group: '', region: '' };
        } else if (name) {
          const toks = name.toLowerCase().split(/\s+/).filter(Boolean);
          const scored = CATALOG_COLLECTIONS.map((c) => {
            const hay = `${c.group} ${c.region} ${c.name}`.toLowerCase();
            return { c, hit: toks.filter((t) => hay.includes(t)).length };
          }).filter((x) => x.hit === toks.length).sort((a, b) => a.c.name.length - b.c.name.length || a.c.name.localeCompare(b.c.name));
          if (!scored.length) return text(`'${name}' 소장처를 찾지 못했습니다. aks_find(query="${name}")로 후보를 확인하거나 data_url을 직접 주세요.`);
          if (scored.length > 1 && scored[0].hit === scored[1].hit && scored[0].c.name !== scored[1].c.name) {
            return text(`'${name}'에 여러 소장처가 맞습니다 — 하나를 골라 이름을 더 구체적으로 주세요.\n`
              + scored.slice(0, 8).map(({ c }) => `- ${c.group} > ${c.region} > ${c.name} [${c.id}]`).join('\n'));
          }
          target = scored[0].c;
        } else {
          return text('name 또는 data_url 중 하나가 필요합니다. 먼저 aks_find(query="…")로 소장처를 찾으세요.');
        }
        let re = null;
        if (match) {
          try {
            re = new RegExp(match);
          } catch {
            return text(`정규식 '${match}'을 읽을 수 없습니다. 예: "유지|소지", "상량문".`);
          }
        }
        const t = await aks.tree(target.data_url, { maxNodes: 80, maxDepth: 6, budgetMs: 14000 });
        if (!t.docs.length) {
          return text(`[${target.name}] 문서를 찾지 못했습니다 — 조회한 폴더 ${t.visited}곳`
            + (t.folders.filter((f) => f.error).length ? ` · 오류 ${t.folders.filter((f) => f.error).map((f) => `${f.path.join('>') || '루트'}: ${f.error}`).join(', ')}` : '')
            + '\n※ 사이트가 응답하지 않았거나 소장처에 공개 문서가 없을 수 있습니다. 브라우저로 확인: https://archive.aks.ac.kr');
        }
        const matched = re ? t.docs.filter((d) => re.test(d.name)) : t.docs;
        const shown = matched.slice(0, lim.value);
        let pagesInfo = { rows: [], failed: 0, elapsedMs: 0 };
        if (pg.value > 0) pagesInfo = await aks.pagesFor(shown.slice(0, pg.value), { max: pg.value, concurrency: 4, budgetMs: 10000 });
        const pageOf = new Map(pagesInfo.rows.map((r) => [r.id, r.pages]));
        const lines = shown.map((d, k) => {
          const p = !pageOf.has(d.id) ? '' : pageOf.get(d.id) == null ? ' · 페이지 조회 실패' : ` · ${pageOf.get(d.id)}장`;
          return `${k + 1}. ${d.name}${p}\n   ${d.id} · ${aks.viewerLink(d.q)}`;
        });
        const folders = [...new Set(t.docs.map((d) => d.path.join(' > ')).filter(Boolean))];
        const raw = `[${target.name}]${target.group ? ` ${target.group} > ${target.region}` : ''} — 문서 ${t.docs.length}건`
          + (re ? ` 중 '${match}' ${matched.length}건` : '') + (folders.length ? ` · 분류: ${folders.slice(0, 6).join(' / ')}` : '')
          + (t.truncated ? ' · ※ 사이트 응답 한도로 일부만 읽었습니다(더 보려면 match로 좁히세요)' : '')
          + `\n\n${lines.join('\n')}`
          + (matched.length > shown.length ? `\n…외 ${matched.length - shown.length}건 — limit을 올리거나 match로 좁히세요.` : '')
          + (pg.value > 0 ? `\n※ 페이지 수 ${pagesInfo.rows.filter((r) => r.pages != null).length}건 조회${pagesInfo.failed ? ` · 실패 ${pagesInfo.failed}건` : ''} — 원본은 자료관 사이트에서 확인하세요.` : '')
          + `\n※ 수집·내려받기는 이 저장소의 harvest.py(플러그인)로 합니다. 이 도구는 읽기 전용 조회입니다.`;
        if (!summary_only) return text(raw);
        const sm = [
          `■ 소장처 문서 목록 요약 [${target.name}] — 문서 ${t.docs.length}건${re ? ` 중 '${match}' ${matched.length}건` : ''} · 표시 ${shown.length}건`,
          folders.length ? `분류 상위: ${distLine(countBy(t.docs.map((d) => d.path.join(' > ') || '(루트)'), 5))}` : '',
          `문서명 낱말 상위: ${distLine(countBy(t.docs.flatMap((d) => String(d.name || '').split(/\s+|[~-]/).filter((w) => w.length >= 2).slice(0, 3)), 5))}`,
          t.truncated ? '※ 사이트 응답 한도로 일부만 읽었습니다' : '',
          '표본:', ...sampleLines(shown.map((d) => `${d.name} · ${d.id}${pageOf.has(d.id) && pageOf.get(d.id) != null ? ` · ${pageOf.get(d.id)}장` : ''}`), 3),
          '→ 전체 목록: summary_only=false',
        ].filter(Boolean).join('\n');
        return text(sm + '\n' + savingsLine(raw, sm));
      });

    // ── 13. 헬스체크 ───────────────────────────────────────────────
    // ── 12-b. Tool Search 메타도구 — 전체 스키마 대신 경량 인덱스에서 찾는다 ──
    server.tool('search_tools',
      '도구 전체 스키마를 미리 올리지 않고 질문에 맞는 도구를 찾는 메타도구(Tool Search). 키워드·분류로 찾아 상위 limit 개의 이름·분류·한 줄 요약·필수 인자만 돌려준다(전체 inputSchema 없음) — 고른 도구만 활성화하세요. 예: query="빈칸 추정", query="소장처", category="curation".',
      {
        query: z.string().default('').describe('찾을 낱말·질문(한국어). 비우면 category 전체를 이름순으로'),
        category: z.enum(['all', 'curation', 'aks', 'harness', 'meta']).default('all').describe('분류로 좁히기'),
        limit: z.number().int().min(1).max(20).default(5),
      },
      async ({ query, category, limit }) => text(formatSearchResult(query, category, limit)));

    // ── 13. 헬스체크 ───────────────────────────────────────────────
    server.tool('health',
      '이 서버의 상태 — 버전 · 도구 목록 · 데이터셋 지문과 규모 · 프롬프트·리소스 · 자료관 실시간 접속(probe=true일 때). 심사·점검용이며, probe 없이 부르면 언제나 같은 값이 나온다.',
      {
        probe: z.boolean().default(false).describe('true면 archive.aks.ac.kr에 실제로 한 번 접속해 결과를 덧붙인다(값이 매번 달라짐)'),
      },
      async ({ probe }) => {
        const ov = lacunaOverview();
        const lines = [
          `archive-tools MCP v${VERSION} — Streamable HTTP(stateless) · protocol 2025-06-18 · region icn1`,
          `도구 ${TOOLS.length}종(readOnly · idempotent · openWorld): ${TOOLS.join(', ')}`,
          `프롬프트 ${PROMPTS.length}종: ${PROMPTS.join(', ')}`,
          `리소스 ${RESOURCES.length}종: ${RESOURCES.join(', ')}`,
          `데이터셋: 편 ${C.episodes} · 문서 ${C.docs} · 소장처 ${C.collections} · 인용 ${C.quotes_series} · 인물 ${C.people} · 판독 한자 ${C.hanja}`,
          `데이터 지문 sha256 ${DATASET_SHA256}`,
          `소장처 목록: ${CATALOG_COLLECTIONS.length}곳(archive.aks.ac.kr 실시간 트리에서 ${CATALOG.fetched} 받은 스냅숏)`,
          `빈칸(□): 본문 문서 ${ov.docs}건 · ${ov.slots}자리(${ov.boxes}자) · 해설·범례 기호 ${ov.legend}자리`,
          '데이터 상태: 큐레이션 도구는 정적 데이터만 읽어 네트워크 없이 같은 응답을 냅니다. aks_* 도구만 실시간입니다.',
        ];
        if (probe) {
          const p = await aks.probe();
          lines.push(`자료관 접속(probe): ${p.ok ? '정상' : '실패'} · HTTP ${p.status ?? '—'}${p.groups ? ` · 최상위 분류 ${p.groups}` : ''}${p.error ? ` · ${p.error}` : ''} · ${p.ms}ms`);
        }
        return text(lines.join('\n'));
      });

    // ── 14~16. 스킬 · 스크립트 · 하네스 — 세 계층을 도구로 등록한다(정의는 mcp/skills · mcp/scripts/ops · mcp/harness).
    // 이 세 도구도 readOnly·idempotent 다(데이터를 쓰지 않고, 같은 입력에 같은 응답).
    registerLayers(server);

    // ── 프롬프트 4 + 스킬 6종 — 도구를 부르는 순서를 상황별로 묶은 안내문 ─────────
    // 프롬프트는 안내문만 돌려 준다(자동 실행·외부 호출 없음). 클라이언트가 이 글을 받아
    // 스스로 도구를 부르므로, 읽기 전용·정적 계약은 그대로다.
    server.prompt('lacuna-verify',
      '훼손 빈칸(□) 추정을 기록학적으로 검증하는 4단계 — curation_lacuna → curation_item(원문 문맥) → aks_manifest(소장처 원문 대조) → 검토 표. 후보를 확정으로 쓰지 않는 규칙을 함께 준다.',
      {
        doc: z.string().optional().describe('문서 id (예: "EP.145#1", "EP.02#2") — 비우면 text로'),
        text: z.string().optional().describe('임의 한문(□ 포함, 2,000자 이하) — 문서 없이 바로 추정할 때'),
      },
      async ({ doc, text: qtext }) => promptsFor([
        '고문서의 훼손 빈칸(□) 추정을 기록학적으로 검증해 주세요. 원문의 □는 그대로 두고, 결과는 “미확정 참고용 가설”로만 다룹니다.',
        '',
        '## 대상',
        doc ? `- 문서: ${doc}` : '',
        qtext ? `- 임의 한문: ${qtext}` : '',
        !doc && !qtext ? '- 아직 지정하지 않았습니다. curation_search(type=…) 또는 사용자가 말한 편 번호로 문서를 먼저 찾아 주세요.' : '',
        '',
        '## 순서',
        '1. `curation_lacuna` — ' + (doc ? `id="${doc}"` : `text="${qtext || '□를 넣은 한문'}"`) + ' 로 후보·근거(①②③④⑥)·신뢰도·원문 이미지 주소를 받습니다. 한 문서에 빈칸이 여러 개면 part별로 나눠 받으세요(응답 24KB 한도).',
        '2. `curation_item` — 같은 문서의 원문·판독·해제를 part="reading"으로 받아 빈칸 앞뒤의 실제 문맥과 문서 성격(유형·연도)을 확인합니다.',
        '3. `aks_manifest` — 응답의 소장처를 name으로 넘겨 자료관 문서 목록을 실시간으로 읽고, 원본 뷰어 주소로 ⑤ 이미지 대조 자리를 확인합니다. 소장처 이름이 불확실하면 `aks_find`를 먼저 부릅니다.',
        '4. 정리 — 자리(줄·열)·문맥·후보·근거 번호·신뢰도·이미지 확인 여부를 표로 만들고, 확정하지 못한 자리는 "후보 없음 — 사람 판독 필요"로 남깁니다.',
        '',
        '## 규칙',
        '- 데이터에 없는 한자를 지어내지 않습니다. 후보는 도구가 준 글자만 옮겨 적습니다.',
        '- 신뢰도 `높음`도 확정이 아닙니다 — 이미지 대조와 사람 검토 없이 인용·전시·간행에 쓰지 않습니다.',
        '- 해제·번역에 반영할 때는 `[추정]` 표시와 검토자·날짜를 남깁니다.',
        '- 근거가 없으면 비워 둡니다. 그럴듯한 글자를 채우는 것이 가장 나쁩니다.',
      ]));

    server.prompt('episode-curation',
      '시대·키워드로 「고문서 한 장」 한 편을 골라 전시 페이지·3D 전시관·수업 활동지·카드뉴스까지 엮어 소개하는 큐레이션 가이드를 만든다.',
      {
        query: z.string().optional().describe('시대·주제·낱말 (예: "임진왜란", "제주", "노비", "1800년대 혼인")'),
        episode: z.string().optional().describe('편 번호 (예: "31", "EP.31") — 이미 정해져 있을 때'),
      },
      async ({ query, episode }) => promptsFor([
        '「고문서 한 장」 한 편을 골라 소개하는 큐레이션 가이드를 만들어 주세요.',
        '',
        '## 대상',
        episode ? `- 편: ${episode}` : '',
        query ? `- 주제·시대·낱말: ${query}` : '',
        !episode && !query ? '- 아직 주제가 없습니다. curation_search로 후보 문서를 먼저 훑어 주세요.' : '',
        '',
        '## 순서',
        '1. `curation_search` — ' + (query ? `query="${query}"` : 'type·person·연도 필터') + ' 로 문서를 찾고, 여러 편에 걸치면 편별로 묶어 봅니다.',
        '2. `curation_episode` — 편의 제목·소장처·기획 의도·전하고 싶은 것·문서 목록·산출물 링크를 받습니다(part="meta"로 먼저).',
        '3. `curation_timeline` — 그 시대의 다른 문서를 시간순으로 늘어놓아 맥락을 잡습니다(연대 범위 지정).',
        '4. `curation_item` — 대표 문서 1~3건의 판독·번역·해제를 받아 인용문을 고릅니다.',
        '5. `curation_quotes` — 인용할 문장을 원문과 뜻으로 확인합니다.',
        '',
        '## 결과물',
        '- 소개문(300~500자) — 왜 이 문서인가, 누가 언제 무엇을 위해 썼는가, 오늘의 독자에게 무엇을 말하는가.',
        '- 함께 볼 링크 — 전시 웹페이지, 3D 전시관(`museum.html#ep…`), 수업 활동지(handout.html), 카드뉴스(cards/), 기록 꾸러미(record.json).',
        '- 확인 표시 — 검토 칸이 빈 문서는 "사람 대조 전 초안"이라고 밝히고, 인용 출처는 문서명과 한국학중앙연구원 한국고문서자료관으로 적습니다.',
      ]));

    server.prompt('lineage-trace',
      '한 인물·가문의 고문서 흐름을 세대별로 추적한다 — curation_people로 문서를 모으고 curation_quotes·curation_search·curation_timeline으로 이어 붙인다.',
      {
        person: z.string().describe('인물 이름 (예: "이언적", "최진립", "안정복")'),
      },
      async ({ person }) => promptsFor([
        `'${person}' 한 사람(또는 그 가문)의 고문서 흐름을 세대별로 추적해 주세요.`,
        '',
        '## 순서',
        `1. \`curation_people\` — query="${person}" 으로 그 이름이 적힌 문서와 편을 모읍니다(문서에 적힌 이름 기준 — 같은 이름이 같은 사람이라는 보장은 없습니다).`,
        `2. \`curation_search\` — person="${person}" 으로 본문에 이름이 나오는 문서까지 넓히고, type·연도로 시기를 좁힙니다.`,
        `3. \`curation_timeline\` — 모인 문서를 시간순으로 늘어놓아 세대(증조–조–부–본인–자손)를 나눕니다.`,
        `4. \`curation_quotes\` — 이름·호·관직으로 그 사람을 지칭하는 문장을 찾아 근거로 붙입니다.`,
        `5. \`curation_item\` — 각 문서의 판독·해제로 관직·추증·혼인·분재 관계를 확인합니다.`,
        '',
        '## 정리 형식',
        '- 세대별 표 — 인물 / 관계 / 문서(편#순서) / 연도 / 문서 유형 / 한 줄 해설.',
        '- 같은 이름의 다른 사람이 섞이지 않았는지 표시합니다(동명이인 주의 문구).',
        '- 문서에 적혀 있지 않은 가계 관계는 추정임을 밝히고, 확인되지 않으면 "문서로 확인하지 않음"으로 남깁니다.',
        '- 원문 인용은 데이터에 있는 문장만 그대로 옮깁니다.',
      ]));

    server.prompt('archive-cross-check',
      '큐레이션 문서와 한국고문서자료관 원문 소장처를 대조한다 — curation_item의 소장처·IIIF·뷰어를 aks_find/aks_manifest로 확인하고 차이를 기록한다.',
      {
        doc: z.string().describe('문서 id (예: "EP.31#5", "EP.145#1") 또는 자료ID'),
      },
      async ({ doc }) => promptsFor([
        `문서 ${doc} 를 한국고문서자료관(archive.aks.ac.kr) 원문과 대조해 주세요.`,
        '',
        '## 순서',
        `1. \`curation_item\` — id="${doc}", part="meta" 로 제목·소장처·유형·연도·자료ID·링크(뷰어·IIIIF 캔버스·매니페스트)를 받습니다.`,
        '2. `aks_find` — 소장처 이름(문중·서원·박물관·개인)으로 자료관 후보와 data_url을 찾습니다. 애매하면 `aks_catalog`로 지역·분류를 좁힙니다.',
        '3. `aks_manifest` — name(또는 data_url)으로 문서 목록을 실시간으로 읽고, match에 문서명 일부(예: "유서|유지|상량문")를 넣어 대조할 문서를 찾습니다. 페이지 수가 필요하면 pages=8~20.',
        '4. 대조표 — 큐레이션 쪽 제목·연도·유형·자료ID와 자료관 쪽 문서명·자료ID·장수를 나란히 적고, 같음/다름/확인 불가를 표시합니다.',
        '',
        '## 주의',
        '- 자료관은 실시간 조회라 응답이 느리거나 실패할 수 있습니다. 실패하면 "조회 실패"로 남기고 추측하지 않습니다.',
        '- data_url은 archive.aks.ac.kr 주소만 받습니다(서버가 다른 주소를 대신 열지 않습니다).',
        '- 원문 이미지의 이용·재배포는 소장처 동의가 필요합니다.',
      ]));

    // ── 스킬 프롬프트 6종 — 스킬 정의(skills/index.mjs)를 그대로 안내문으로 돌려 준다 ──────
    // 하네스(curation_harness)와 같은 정의를 쓰므로, 프롬프트로 읽은 절차와 실행 결과가 어긋나지 않는다.
    for (const s of SKILLS) {
      server.prompt(`skill-${s.id}`,
        `[스킬] ${s.name} — ${s.when}`,
        {
          doc: z.string().optional().describe('문서 ID (예: "EP.145#1")'),
          ep: z.string().optional().describe('편 번호 (예: "145")'),
          query: z.string().optional().describe('찾을 낱말 — 문서를 아직 모를 때'),
        },
        async ({ doc, ep, query }) => promptsFor([
          skillText(s),
          '',
          '## 이번 요청',
          doc ? `- 문서: ${doc}` : '',
          ep ? `- 편: ${ep}` : '',
          query ? `- 낱말: ${query}` : '',
          !doc && !ep && !query ? '- 아직 대상이 없습니다. 위 입력 칸을 채우거나 doc·ep·query 중 하나를 정해 주세요.' : '',
          '',
          '## 실행',
          `- 한 번에 끝내려면 \`curation_harness\`(doc/ep/query + skill="${s.id}")를 부릅니다 — 위 체인을 순서대로 돌리고 게이트까지 통과시킵니다.`,
          `- 단계별로 보려면 stage="plan|resolve|read|lacuna|scripts|evidence|gate|notice"를 씁니다.`,
          `- 이 안내문은 도구를 대신 실행하지 않습니다 — 위 체인을 클라이언트가 직접 부릅니다.`,
        ]));
    }

    // ── 리소스 2종 — 도구를 부르기 전에 읽는 안내문(정적·결정적) ──────
    server.resource('corpus-overview', 'archive://corpus/overview',
      {
        title: '「고문서 한 장」 코퍼스 개요와 도구 사용 지침',
        description: '편 200 · 문서 726건 · 소장처 131곳 · 인용 763곳 · 빈칸(□) 현황과 13개 도구의 부르는 순서. 응답은 늘 같은 값이다.',
        mimeType: 'text/markdown',
      },
      async (uri) => ({ contents: [{ uri: String(uri), mimeType: 'text/markdown', text: RESOURCE_OVERVIEW() }] }));

    server.resource('lacuna-methodology', 'archive://lacuna/methodology',
      {
        title: '빈칸(□) 추정 방법론 — 일곱 근거와 미확정 원칙',
        description: '원문 불변·미확정 가설 원칙, 근거 ①~⑧·⑩, 신뢰도 등급, 규칙 사전의 단일 출처와 알려진 한계.',
        mimeType: 'text/markdown',
      },
      async (uri) => ({ contents: [{ uri: String(uri), mimeType: 'text/markdown', text: RESOURCE_METHODOLOGY() }] }));

    server.resource('skills-index', 'archive://skills/index',
      {
        title: '스킬 목록 — 과업별 표준 실행 스킬 6종',
        description: '고문서 판독 · 빈칸 복원 · 전시 기획 · 교사용 수업안 · 소장처 권리 확인 · 원문 대조의 입력·도구 체인·출력 규격. 응답은 늘 같은 값이다.',
        mimeType: 'text/markdown',
      },
      async (uri) => ({ contents: [{ uri: String(uri), mimeType: 'text/markdown', text: RESOURCE_SKILLS() }] }));

    server.resource('harness-contract', 'archive://harness/contract',
      {
        title: '하네스 계약 — 8단계 · 3중 게이트 · 16도구 커버리지',
        description: 'curation_harness가 강제하는 단계·게이트·커버리지 규칙과 정직 원칙. 응답은 늘 같은 값이다.',
        mimeType: 'text/markdown',
      },
      async (uri) => ({ contents: [{ uri: String(uri), mimeType: 'text/markdown', text: RESOURCE_HARNESS() }] }));
  },
  {
    instructions: '한국 기록·고문서 조사용 커넥터입니다. (1) 「고문서 한 장」 200편 · 문서 726건의 판독·번역·해제·이야기를 찾을 때는 curation_search → curation_item 순서로 부르고, 원문 인용은 curation_quotes를 쓰세요. (2) 훼손·마모로 읽지 못한 □(빈칸)은 curation_lacuna로 근거·신뢰도·출처·원문 이미지가 붙은 추정 후보를 받으세요 — 원문의 □는 그대로 두고, 후보는 “미확정 참고용 가설”로만 쓰세요. (3) 한국고문서자료관(archive.aks.ac.kr) 원본을 직접 훑을 때는 aks_find/aks_catalog로 소장처를 찾고 aks_manifest로 문서 목록을 읽으세요. (4) 판독·번역·해제는 데이터에 있는 문자열만 인용하고 새로 지어내지 마세요. 특히 한자 원문은 데이터에 있는 것만 옮기세요. (5) 검토 칸이 비어 있는 문서는 "사람 대조 전 초안"이라고 밝히세요. (6) 고문서 이미지의 이용·재배포는 소장처 동의가 필요합니다(응답의 링크 안내). (7) 응답은 24KB 한도라 limit·max_chars·part로 나눠 받으세요. (8) 같은 순서를 프롬프트(lacuna-verify · episode-curation · lineage-trace · archive-cross-check · skill-<id>)와 리소스(archive://corpus/overview · archive://lacuna/methodology · archive://skills/index · archive://harness/contract)로도 안내받을 수 있습니다 — 둘 다 안내문이며 도구를 대신 실행하지 않습니다. (9) 과업을 처음부터 끝까지 끝내야 하면 curation_harness(doc 또는 query 또는 ep 또는 text, skill=…)를 부르세요 — 탐색·전문·빈칸·스크립트·근거/환각/안전 게이트·미검토 고지를 8단계로 강제하고 도구 16종 커버리지를 표로 남깁니다. (10) 스킬 정의는 curation_skill, 결정론 스크립트(정규화·교차 채점·인용 검증·출처 생성)는 curation_script로 직접 실행할 수 있습니다. (11) 도구가 많아 헷갈리면 먼저 search_tools(query=…, category=…)로 필요한 도구를 찾고, 대용량 목록은 summary_only=true 로 집계 요약만 받으세요.',
  },
  { basePath: '/api' },
);

// ── 본문 먼저 검사 — 깨진 JSON·빈 본문은 60초 뒤 504가 되던 자리 ─────────────
// Streamable HTTP는 Accept에 text/event-stream이 있으면 응답 스트림을 연 채 본문 해석을 기다립니다.
// 본문이 비었거나 JSON으로 읽히지 않으면 그 스트림이 끝나지 않아 Vercel 함수 제한(60초)까지 붙잡혀
// 504가 났습니다(2026-12-02 퍼징 실측). 핸들러 앞에서 본문을 먼저 읽어 보고 JSON-RPC parse error로
// 곧바로 답합니다. 정상 요청은 clone()으로 읽기만 하고 그대로 핸들러에 넘깁니다.
const parseError = (detail) => new Response(
  JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${detail}` } }),
  { status: 400, headers: { 'Content-Type': 'application/json' } },
);

async function postWithBodyCheck(req) {
  let raw;
  try {
    raw = await req.clone().text();
  } catch {
    return parseError('could not read request body');
  }
  const s = raw.trim();
  if (!s) return parseError('empty request body');
  const c = s[0];
  if (c !== '{' && c !== '[') return parseError('Invalid JSON-RPC message');
  try {
    JSON.parse(s);
  } catch {
    return parseError('Invalid JSON-RPC message');
  }
  return handler(req);
}

// ── 교차 출처(브라우저) 허용 — 발표 허브의 「빈칸 추정 체험관」(presentation/lacuna.html)이
//    방문자 브라우저에서 이 엔드포인트를 직접 부른다. 읽기 전용·무인증·개인정보 없는 공개 데이터라
//    `*`로 열어도 안전하고, 쿠키·자격증명은 쓰지 않는다(Allow-Credentials 없음).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

const withCors = (res) => {
  if (!res || !res.headers) return res;
  for (const [k, v] of Object.entries(CORS)) {
    try { res.headers.set(k, v); } catch { /* 불변 헤더면 그대로 둔다 */ }
  }
  return res;
};

const getCors = async (req) => withCors(await handler(req));
const postCors = async (req) => withCors(await postWithBodyCheck(req));

const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export { getCors as GET, postCors as POST, getCors as DELETE, OPTIONS };
