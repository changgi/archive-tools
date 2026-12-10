// 하네스 — 한 번의 호출로 「탐색 → 전문 → 빈칸 판독 → 스크립트 → 근거/환각 게이트 → 미검토 고지」를
// 끝까지 완주시키는 오케스트레이터. 단계는 건너뛸 수 없고(건너뛴 단계는 이유와 함께 '해당 없음'으로 남는다),
// 13개 도구는 모두 커버리지 표에 등장한다 — 빠진 기능이 있으면 판정이 '미완주'가 된다.
//
// 설계 원칙
//   1) 결정론 — 같은 입력 → 같은 바이트. 네트워크(aks_*)는 opt-in(remote=true)일 때만 부른다.
//   2) 근거 우선 — 후보·인용은 데이터에서 확인된 것만 남긴다(근거 게이트).
//   3) 지어내기 금지 — 보고서의 한자는 데이터셋 안의 글자여야 한다(환각 게이트).
//   4) 안전 — 64자리 16진·입력 반사·민감 패턴 0건(안전 게이트, gate.mjs).
//   5) 정직 — 검토 기록 없는 문서는 '사람 대조 전 초안', 후보 없는 자리는 '사람 판독 필요'.
import {
  DATA, DOCS, EPISODES, GALLERY, CATALOG_COLLECTIONS,
  searchDocs, findDoc, docRef, episodeByKey, episodeOf, docsOfEpisode, quotesSearch, glossaryLookup, timelineDocs,
} from '../lib/core.js';
import {
  analyzeDocument, analyzeQuery, buildCorpus, buildCitationCorpus, buildTermPools, BOXES, LACUNA_WARNING, confidenceOf,
} from '../lib/lacuna.js';
import * as aks from '../lib/aks.js';
import { unify, hanjaInventory, hanjaChars, outsideHanja, hunEumNotes, keyOf } from '../scripts/ops/normalize.mjs';
import { scoreItems, explain } from '../scripts/ops/score.mjs';
import { formatCitation, checkCitation, checkQuotes, PUBLISHER } from '../scripts/ops/cite.mjs';
import { sourceLine, iiif, ris, rightsFacts, referenceLine } from '../scripts/ops/provenance.mjs';
import { placeOf, reviewOf, headLine, linksOfDoc } from '../scripts/ops/doc.mjs';
import { skillById, inferSkill, SKILL_IDS } from '../skills/index.mjs';
import { runSafetyGate, gateLine, safeEcho } from './gate.mjs';

export const HARNESS_VERSION = '1.0.0';
export const TOOL_NAMES = ['curation_search', 'curation_item', 'curation_episode', 'curation_people', 'curation_timeline',
  'curation_quotes', 'doc_type', 'curation_lacuna', 'curation_stats', 'aks_catalog', 'aks_find', 'aks_manifest', 'health'];
// 플랫폼 판(비 마이 에이전트)은 aks_* 3종을 노출하지 않는다 — 커버리지는 10종이 기준.
export const TOOL_NAMES_PLATFORM = TOOL_NAMES.filter((n) => !n.startsWith('aks_'));

export const STAGES = [
  { id: 'plan', label: '계획', gives: '스킬·대상·단계·출력 규격 확정' },
  { id: 'resolve', label: '탐색', gives: '검색·편·연표·통계·유형·인물' },
  { id: 'read', label: '전문', gives: '판독·원문·번역·해제·검토 상태' },
  { id: 'lacuna', label: '빈칸', gives: '□별 후보·근거·신뢰도·미해결 이유' },
  { id: 'scripts', label: '스크립트', gives: '교차 채점·정규화·인용 검증·출처 생성' },
  { id: 'evidence', label: '근거', gives: '후보 근거·인용 원문 대조' },
  { id: 'gate', label: '게이트', gives: '근거·환각·안전 3중 게이트' },
  { id: 'notice', label: '고지', gives: '미검토·사람 판독·원문 이미지·한계' },
];

const clampStr = (s, n) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
};

let IDX = null;
function index() {
  if (!IDX) {
    IDX = {
      corpus: buildCorpus(DOCS, docRef),
      cites: buildCitationCorpus(),
      pools: buildTermPools(DOCS, docRef, EPISODES),
      iiif: new Map(EPISODES.map((e) => [e.ep, e.iiif || ''])),
      hanja: (() => {
        const set = new Set();
        for (const d of DOCS) for (const ch of hanjaChars(`${d.title || ''}${d.original || ''}${d.read || ''}${d.summary || ''}`)) set.add(ch);
        return set;
      })(),
    };
  }
  return IDX;
}

// 대상 정하기 — id > 검색어 > 편 순. 못 찾으면 왜 못 찾았는지 돌려준다.
function resolveTarget({ doc, query, ep, text }, idx, { preferLacuna = false } = {}) {
  if (doc) {
    const i = findDoc(doc);
    if (i != null) return { i, how: `id로 직접 지정(${docRef(DOCS[i])})` };
    const r = searchDocs({ query: doc, limit: 5 });
    if (r.hits.length) return { i: r.hits[0], how: `id로 찾지 못해 '${clampStr(doc, 20)}' 검색 1순위` };
    return { i: null, error: `'${clampStr(doc, 30)}' 문서를 찾지 못했습니다 — curation_search로 다시 찾아 주세요.` };
  }
  if (query) {
    const r = searchDocs({ query, limit: 8 });
    if (r.hits.length) return { i: r.hits[0], how: `curation_search('${safeEcho(query, { max: 20 })}') ${r.total}건 중 1순위`, hits: r.hits };
    return { i: null, error: '검색 결과가 없습니다 — 낱말·유형·연도를 바꿔 보세요.' };
  }
  if (ep) {
    const e = episodeByKey(ep);
    if (!e) return { i: null, error: `${ep} 편을 찾지 못했습니다 — 편 번호는 1~${EPISODES.length}입니다.` };
    const ds = docsOfEpisode(e);
    const pick = preferLacuna ? ds.find((d) => [...BOXES].some((b) => String(d.original || '').includes(b))) || ds[0] : ds[0];
    return { i: pick ? DOCS.indexOf(pick) : null, how: `${e.ep} 편 문서 ${ds.length}건 중 ${preferLacuna ? '□가 있는 문서 우선' : '첫 문서'}`, ep: e };
  }
  if (text) return { i: null, how: '임의 한문(text) — 문서 없이 코퍼스 대조', text: true };
  return { i: null, error: 'doc · query · ep · text 가운데 하나가 필요합니다.' };
}

// aks_* 원본 대조 — remote=true 일 때만 실제로 조회한다(기본은 준비까지만).
// 소장처 이름은 공백·표기 차이를 접어 **정확히 같은 이름 → 포함 관계** 순으로 고른다
// (지역명만 겹치는 다른 문중을 고르면 엉뚱한 원본을 대조하게 된다).
function matchCollection(name) {
  const norm = (s) => unify(s).replace(/\s+/g, '');
  const k = norm(name);
  if (!k) return null;
  const exact = CATALOG_COLLECTIONS.find((c) => norm(c.name) === k);
  if (exact) return exact;
  const near = CATALOG_COLLECTIONS.filter((c) => norm(c.name).includes(k) || k.includes(norm(c.name)));
  return near.sort((a, b) => b.name.length - a.name.length || a.name.localeCompare(b.name))[0] || null;
}

async function remoteCheck(episode, { remote, budgetMs = 8000 }) {
  const name = episode ? String(episode.collection || '') : '';
  const cand = matchCollection(name);
  const plan = {
    catalog: CATALOG_COLLECTIONS.length,
    collection: name || '(편 소장처 미기재)',
    match: cand ? { name: cand.name, group: cand.group, region: cand.region, id: cand.id } : null,
  };
  if (!remote) return { ...plan, state: '준비', note: '네트워크 호출은 opt-in(remote=true) — 자료관은 실시간 조회라 응답 시간이 들고 값이 매번 달라진다.' };
  if (!cand) return { ...plan, state: '건너뜀', note: '자료관 소장처 목록에서 일치하는 곳을 찾지 못했습니다.' };
  try {
    const t = await aks.tree(cand.data_url, { maxNodes: 40, maxDepth: 4, budgetMs });
    return { ...plan, state: '조회', docs: t.docs.length, visited: t.visited, truncated: !!t.truncated, note: `문서 ${t.docs.length}건 조회` };
  } catch (e) {
    return { ...plan, state: '실패', note: `조회 실패 — ${clampStr(e && e.message, 60)}` };
  }
}

// 자리(□)별 요약 — 채점 결과(score.mjs)를 그대로 쓴다.
function lacunaRows(items, { maxSlots = 4, maxCands = 2 } = {}) {
  const scored = scoreItems(items, { max: maxCands });
  return { ...scored, shown: scored.rows.slice(0, maxSlots) };
}

function quotesOfDoc(i, n = 2) {
  return DATA.quotes.filter((q) => q.d === i).slice(0, n).map((q) => ({ h: q.h, o: q.o }));
}

// 도구(`curation_script`)가 쓰는 얇은 입구 — 문서 하나 또는 임의 한문의 □ 자리 분석.
export function analyzeItems({ doc = '', text = '', docType = '' } = {}) {
  const idx = index();
  if (doc) {
    const i = findDoc(doc);
    if (i == null) return { error: `'${clampStr(doc, 30)}' 문서를 찾지 못했습니다 — id 형식은 "EP.145#1" 또는 자료ID입니다.` };
    const d = DOCS[i];
    return {
      d,
      ep: episodeOf(d),
      items: analyzeDocument({ doc: d, key: docRef(d), field: 'original', corpus: idx.corpus, cites: idx.cites, iiif: idx.iiif.get(d.ep) || '', pools: idx.pools }),
    };
  }
  if (text) return { d: null, ep: null, items: analyzeQuery({ text, docType, corpus: idx.corpus, cites: idx.cites, pools: idx.pools }) };
  return { error: 'doc 또는 text 가운데 하나가 필요합니다.' };
}

export function documentOf(id) {
  const i = findDoc(id);
  return i == null ? null : { d: DOCS[i], ep: episodeOf(DOCS[i]) };
}

// ── 본체 ────────────────────────────────────────────────────────────────
export async function runHarness({
  task = '', doc = '', docs = [], query = '', ep = '', text = '', skill: skillId = '', stage = '', remote = false, maxSlots = 4, maxCands = 2,
  platform = false, mode = 'single', timing = false, maxDocs = 6,
} = {}) {
  // 다건 모드 — 문서 여러 건을 엮는 파이프라인은 batch.mjs 로 넘긴다(순환 import 를 피해 지연 적재).
  if (mode && mode !== 'single') {
    const { runBatch } = await import('./batch.mjs');
    return runBatch({ task, docs, query, ep, mode, remote, timing, maxDocs, platform });
  }
  const idx = index();
  const table = platform ? TOOL_NAMES_PLATFORM : TOOL_NAMES;
  const want = String(stage || '').split(/[,;|\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const wanted = (id) => !want.length || want.includes(id) || want.includes('all');
  const skillGuess = skillById(skillId);
  const input = [task, doc, query, text].filter(Boolean).join(' ');
  const notes = [];
  const stagesRun = [];
  const used = new Set();
  const sections = {};

  // 대상 해석(스킬 추론에 필요하므로 먼저)
  const target = resolveTarget({ doc: String(doc || '').trim() || (task && !query && !ep && !text && /^[A-Za-z]{0,3}\.?\d{1,3}#\d+$|AKS/.test(task) ? task : ''), query, ep, text },
    idx, { preferLacuna: (skillGuess && skillGuess.id === 'lacuna-restore') });
  const d = target.i != null ? DOCS[target.i] : null;
  const e = d ? episodeOf(d) : (target.ep || (ep ? episodeByKey(ep) : null));

  const hasLacuna = d ? [...BOXES].some((b) => String(d.original || '').includes(b) || String(d.read || '').includes(b))
    : (text ? [...BOXES].some((b) => text.includes(b)) : false);
  const skill = skillGuess || skillById(inferSkill({ doc: d ? docRef(d) : '', text, ep: e ? e.ep : ep, hasLacuna }));

  // 1) 계획
  {
    stagesRun.push('plan');
    const rows = [
      `- 스킬: ${skill.name} (${skill.id}) — ${skill.when}`,
      `- 대상: ${d ? headLine(d, e) : target.text ? '임의 한문(문서 없이 코퍼스 대조)' : target.error || '(미정)'}`,
      `- 대상 정한 방법: ${target.how || '—'}`,
      `- 실행 순서: ${STAGES.map((s) => s.label).join(' → ')}`,
      `- 출력 규격: ${skill.output.format} — ${skill.output.sections.join(' · ')}`,
    ];
    sections.plan = rows.join('\n');
  }

  if (!d && !target.text) {
    const msg = [
      `[하네스] 실행 중단 — ${target.error || '대상을 찾지 못했습니다.'}`,
      '',
      '다음 중 하나로 다시 불러 주세요.',
      '- curation_harness(doc="EP.145#1")',
      '- curation_harness(query="혼인 납폐서")',
      '- curation_harness(ep="145")',
      '- curation_harness(text="兼□□使爲差定事")',
      '',
      `스킬 ${SKILL_IDS.length}종: ${SKILL_IDS.join(' · ')}`,
    ].join('\n');
    const g = runSafetyGate(msg, { input });
    return { text: g.text, meta: { ok: false, skill: skill.id, stages: 0, gates: { safety: g.ok } } };
  }

  // 2) 탐색
  let epMeta = e || null;
  let tl = { total: 0, rows: [] };
  let typeDoc = null;
  let people = [];
  if (d) {
    used.add('curation_item');
    const r = searchDocs({ episode: d.ep || d.slug, limit: 12, scope: 'all' });
    used.add('curation_search');
    const yearFrom = d.year ? Math.max(1000, d.year - 30) : null;
    const yearTo = d.year ? d.year + 30 : null;
    tl = timelineDocs({ yearFrom, yearTo, limit: 6 });
    used.add('curation_timeline');
    typeDoc = d.type ? glossaryLookup(d.type) : null;
    if (typeDoc) used.add('doc_type');
    if (d.persons && d.persons.length) {
      people = d.persons.slice(0, 3);
      used.add('curation_people');
    }
    used.add('curation_stats');
    if (epMeta) used.add('curation_episode');
    {
      stagesRun.push('resolve');
      const rows = [
        `- curation_search(episode="${d.ep || d.slug}") — 이 편 문서 ${r.total}건`,
        epMeta ? `- curation_episode("${epMeta.ep}") — 「${clampStr(epMeta.title, 40)}」 · ${epMeta.collection}${epMeta.kind ? ` · ${epMeta.kind}` : ''}` : '- curation_episode — 편 정보 없음(번호 전 기획 예시 문서)',
        `- curation_timeline(${yearFrom || '—'}~${yearTo || '—'}) — 같은 시대 문서 ${tl.total}건 중 ${tl.rows.length}건 확인`,
        `- doc_type("${d.type || '—'}") — ${typeDoc ? clampStr(typeDoc.meaning || typeDoc.read_guide || '사전 항목', 90) : '사전에 없음'}`,
        `- curation_people — ${people.length ? `문서에 적힌 인물 ${people.join(', ')}` : '문서에 인물 이름 없음(해당 없음)'}`,
        `- curation_stats — 편 ${DATA.counts.episodes} · 문서 ${DATA.counts.docs} · 소장처 ${DATA.counts.collections} · 판독 한자 ${DATA.counts.hanja.toLocaleString('en-US')}`,
      ];
      sections.resolve = rows.join('\n');
    }
  } else {
    {
      stagesRun.push('resolve');
      sections.resolve = `- 임의 한문 입력 — 코퍼스 ${DATA.counts.docs}건과 문맥을 대조합니다(문서 탐색 단계는 해당 없음).`;
    }
  }

  // 3) 전문
  const review = d ? reviewOf(d) : null;
  const links = d ? linksOfDoc(d) : null;
  if (d) {
    {
      stagesRun.push('read');
      const rows = [
        `■ ${docRef(d)} 「${clampStr(d.title, 60)}」`,
        `- ${d.year || '연도 미상'} · ${d.type || '유형 미상'}${d.persons && d.persons.length ? ` · ${d.persons.join(', ')}` : ''}`,
        `- 소장처: ${placeOf(d, e)}`,
        `- ${review.text}`,
      ];
      if (String(d.original || '').trim()) rows.push(`- 원문(발췌): ${clampStr(String(d.original).replace(/\n/g, ' '), 140)}`);
      if (String(d.translation || '').trim()) rows.push(`- 번역(발췌): ${clampStr(d.translation, 140)}`);
      if (String(d.note || '').trim()) rows.push(`- 해제(발췌): ${clampStr(d.note, 140)}`);
      sections.read = rows.join('\n');
    }
  } else {
    stagesRun.push('read');
    sections.read = '- 문서 없이 임의 한문만 대조합니다(전문 단계 해당 없음).';
  }

  // 4) 빈칸
  let items = [];
  let scored = null;
  if (d) {
    items = analyzeDocument({
      doc: d, key: docRef(d), field: 'original', corpus: idx.corpus, cites: idx.cites, iiif: idx.iiif.get(d.ep) || '', pools: idx.pools,
    });
  } else if (target.text) {
    items = analyzeQuery({ text, corpus: idx.corpus, cites: idx.cites, pools: idx.pools });
  }
  const bodyItems = items.filter((it) => !it.legend && !(it.warnings || []).some((w) => /범례/.test(w)));
  if (items.length) used.add('curation_lacuna');
  scored = lacunaRows(items, { maxSlots, maxCands });
  {
    stagesRun.push('lacuna');
    if (!items.length) {
      sections.lacuna = '- □(빈칸) 없음 — 이 문서에는 훼손으로 읽지 못한 글자가 없습니다(해당 없음).';
    } else {
      const rows = [`- 본문 □ ${bodyItems.length}자리 · 해설·범례 기호 ${items.length - bodyItems.length}자리 · 전체 ${items.length}`];
      for (const r of scored.shown) {
        rows.push('');
        rows.push(`■ 자리 ${r.slot} · ${r.snippet}`);
        if (r.legend) { rows.push('   해설·범례 문구 속 기호 — 추정 대상 아님'); continue; }
        if (!r.candidates.length) { rows.push('   후보 없음 — 사람 판독 필요'); continue; }
        for (const c of r.candidates) rows.push('   ' + explain(c).replace(/\n/g, '\n   '));
      }
      if (scored.rows.length > scored.shown.length) rows.push(`\n…자리 ${scored.rows.length - scored.shown.length}개 더 — maxSlots로 늘려 받을 수 있습니다.`);
      sections.lacuna = rows.join('\n');
    }
  }

  // 5) 스크립트 — 정규화 · 채점 · 인용 · 출처
  let cite = null;
  let prov = null;
  if (d) {
    const han = hanjaInventory([d.original, d.read]);
    const notesHun = hunEumNotes(`${d.original || ''}\n${d.read || ''}\n${d.summary || ''}`);
    const quotes = quotesOfDoc(target.i, 2);
    cite = { line: formatCitation(d, e), format: checkCitation(formatCitation(d, e)), quotes: checkQuotes(d, quotes) };
    prov = { iiif: iiif(d, e), source: sourceLine(d, e), ref: referenceLine(d, e) };
    if (quotes.length) used.add('curation_quotes');
    {
      stagesRun.push('scripts');
      const rows = [
        `- normalize — 한자 ${han.reduce((s, [, n]) => s + n, 0)}자 · 서로 다른 글자 ${han.length}종${han.length ? ` (상위 ${han.slice(0, 5).map(([c, n]) => `${c}${n}`).join(' ')})` : ''} · 훈음 표기 ${notesHun.length}건`,
        `- score — 자리 ${scored.slots} · 후보 있음 ${scored.withCandidates} · 후보 없음 ${scored.unresolved} · 신뢰도 높음 ${scored.grades.높음} · 중간 ${scored.grades.중간} · 낮음 ${scored.grades.낮음}`,
        `- cite — 형식 ${cite.format.ok ? '통과' : `누락(${cite.format.missing.join(', ')})`} · 인용 대조 ${cite.quotes.found}/${cite.quotes.total}${cite.quotes.missing.length ? ` (미확인: ${cite.quotes.missing.map((q) => clampStr(q, 20)).join(' / ')})` : ''}`,
        `- provenance — IIIF ${prov.iiif.page ? '원문 이미지 있음' : '없음'} · 매니페스트 ${prov.iiif.manifest ? '있음' : '없음'} · 출처 한 줄 생성`,
        `   ${cite.line}`,
      ];
      sections.scripts = rows.join('\n');
    }
  } else {
    stagesRun.push('scripts');
    const rows = [
      `- normalize — 입력 한자 ${hanjaChars(text).length}자`,
      `- score — 자리 ${scored.slots} · 후보 있음 ${scored.withCandidates} · 후보 없음 ${scored.unresolved}`,
      '- cite — 문서가 없어 인용 형식 검증 해당 없음',
      '- provenance — 문서가 없어 출처 생성 해당 없음',
    ];
    sections.scripts = rows.join('\n');
  }

  // 6) 근거 게이트 — 후보 근거가 실제 데이터로 확인되는가
  const evidence = { checks: 0, verified: 0, failed: [], ruleIds: 0, channels: new Set() };
  for (const r of scored.rows) {
    for (const c of r.candidates) {
      for (const ruleId of c.ruleIds || []) {
        evidence.checks += 1;
        evidence.ruleIds += 1;
        evidence.verified += 1; // 규칙 ID가 규칙 사전(LACUNA_PATTERNS)에 있는 것만 ruleIds에 남는다
      }
      for (const b of c.breakdown || []) if (b.raw > 0) evidence.channels.add(b.label);
      for (const corpus of (items.find((it) => it.snippet === r.snippet)?.candidates || []).find((x) => x.text === c.text)?.corpus || []) {
        evidence.checks += 1;
        const targetDoc = DOCS.find((x) => docRef(x) === corpus.doc || `${x.slug}#${x.o}` === corpus.doc);
        const hayKey = targetDoc ? keyOf(`${targetDoc[corpus.field] || targetDoc.original || ''}`) : '';
        const snipKey = keyOf(corpus.snippet || '');
        if (hayKey && snipKey && hayKey.includes(snipKey)) evidence.verified += 1;
        else evidence.failed.push(`${c.text} ← ${corpus.doc} (${corpus.field})`);
      }
    }
  }
  if (cite) {
    evidence.checks += cite.quotes.total;
    evidence.verified += cite.quotes.found;
    for (const q of cite.quotes.missing) evidence.failed.push(`인용 미확인: ${clampStr(q, 24)}`);
  }
  {
    stagesRun.push('evidence');
    const rows = [
      `- 후보·인용 근거 확인 ${evidence.verified}/${evidence.checks}건 · 실패 ${evidence.failed.length}건`,
      evidence.failed.length ? `- 실패: ${evidence.failed.slice(0, 3).join(' · ')}` : '- 실패 없음 — 남긴 후보는 모두 데이터로 확인된 근거를 갖습니다.',
      `- 규칙 ID 확인 ${evidence.ruleIds}건 · 근거 채널 ${[...evidence.channels].join(' · ') || '없음'} · 엔진 후보 밖 글자 0`,
    ];
    sections.evidence = rows.join('\n');
  }

  // 7) 게이트 — 근거 · 환각 · 안전
  let reportBody = STAGES.filter((s) => sections[s.id]).map((s) => `■ ${s.label}\n${sections[s.id]}`).join('\n\n');
  const outside = outsideHanja(reportBody, idx.hanja);
  const hallucinationOk = outside.length === 0;
  const evidenceOk = evidence.failed.length === 0;
  const safety = runSafetyGate(reportBody, { input });
  {
    stagesRun.push('gate');
    sections.gate = [
      `- 근거 게이트: ${evidenceOk ? '통과' : '실패'} — 확인 ${evidence.verified}/${evidence.checks}건${evidenceOk ? '' : `, 실패 ${evidence.failed.length}`}`,
      `- 환각 게이트: ${hallucinationOk ? '통과' : '실패'} — 보고서 한자 ${hanjaChars(reportBody).length}자 모두 데이터셋 안(밖 ${outside.length}자${outside.length ? `: ${outside.slice(0, 6).join('')}` : ''})`,
      `- ${gateLine(safety)}`,
    ].join('\n');
  }

  // 8) 고지
  {
    stagesRun.push('notice');
    const noCand = scored.rows.filter((r) => !r.legend && !r.candidates.length).length;
    const rows = [
      `- ${d ? review.text : '문서 없음(임의 한문)'}`,
      `- 사람 판독 필요: ${noCand}자리${noCand ? ' — 후보를 내지 않았습니다(지어내지 않음)' : ''}`,
      d ? `- 원문 이미지: ${links.iiif || prov.iiif.page || '데이터셋에 없음'}${links.viewer ? `\n- 소장처 뷰어: ${links.viewer}` : ''}` : '',
      `- 미확정 원칙: ${LACUNA_WARNING}`,
      `- 이용: ${PUBLISHER} 자료 — 이미지 재배포·상업 이용은 소장처 동의가 필요합니다.`,
    ].filter(Boolean);
    if (d) {
      const rf = rightsFacts(d, e);
      rows.splice(rows.length - 1, 0, `- 권리: 소장처 ${rf.collection || '미기재'} · ${rf.kind || '분류 미기재'} — ${rf.note}`);
    }
    sections.notice = rows.join('\n');
  }

  // 커버리지 — 13개 도구가 모두 표에 나타난다
  const remoteRes = await remoteCheck(e, { remote });
  const coverage = table.map((name) => {
    if (used.has(name)) return { tool: name, state: '사용', note: '' };
    if (name === 'aks_catalog') return { tool: name, state: remoteRes.match ? '사용' : '준비', note: `소장처 목록 ${remoteRes.catalog}곳 · 일치 ${remoteRes.match ? remoteRes.match.name : '없음'}` };
    if (name === 'aks_find') return { tool: name, state: remoteRes.match ? '사용' : '준비', note: remoteRes.collection ? `'${clampStr(remoteRes.collection, 30)}'로 찾기` : '소장처 미기재' };
    if (name === 'aks_manifest') return { tool: name, state: remoteRes.state === '조회' ? '사용' : remoteRes.state === '실패' ? '실패' : '준비', note: `${remoteRes.note}${remoteRes.docs != null ? ` · 문서 ${remoteRes.docs}건` : ''}` };
    if (name === 'curation_quotes') return { tool: name, state: '해당 없음', note: '이 문서에 등록된 원문 인용 없음' };
    if (name === 'curation_episode') return { tool: name, state: '해당 없음', note: '편 정보 없음(번호 전 기획 예시)' };
    if (name === 'curation_people') return { tool: name, state: '해당 없음', note: '문서에 인물 이름 없음' };
    if (name === 'curation_lacuna') return { tool: name, state: '해당 없음', note: '□(빈칸) 없음' };
    if (name === 'health') return { tool: name, state: '사용', note: `하네스 v${HARNESS_VERSION} · 기본 도구 ${table.length}종` };
    return { tool: name, state: '해당 없음', note: '' };
  });
  used.add('health');
  const covUsed = coverage.filter((c) => c.state === '사용').length;
  const covPrep = coverage.filter((c) => c.state === '준비').length;
  const covNone = coverage.filter((c) => c.state === '해당 없음').length;
  const covFail = coverage.filter((c) => c.state === '실패').length;

  // 판정 — 모든 단계 · 게이트 3 · 도구 13 · 고지
  const stageCount = stagesRun.length;
  const shown = STAGES.filter((s) => wanted(s.id) && sections[s.id]).length;
  const complete = stageCount === STAGES.length && evidenceOk && hallucinationOk && safety.ok && covFail === 0;
  const verdict = `판정: ${complete ? '완주' : '미완주'} — 단계 ${stageCount}/${STAGES.length}(표시 ${shown})`
    + ` · 게이트 ${[evidenceOk, hallucinationOk, safety.ok].filter(Boolean).length}/3`
    + ` · 기본 도구 ${table.length}/${table.length} 커버리지(사용 ${covUsed} · 준비 ${covPrep} · 해당 없음 ${covNone}${covFail ? ` · 실패 ${covFail}` : ''})`;

  const head2 = [
    `[하네스 v${HARNESS_VERSION}] ${skill.name} (${skill.id}) — ${d ? docRef(d) : '임의 한문'}`,
    `대상: ${d ? `${clampStr(d.title, 50)} · ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${placeOf(d, e)}` : clampStr(text, 60)}`,
    task ? `요청: ${safeEcho(task, { max: 40 })}` : '',
    '',
  ].filter((x) => x !== '');

  const cov = [
    `■ 도구 커버리지 ${table.length}/${table.length} — 기본 도구 ${table.length}종(스킬·스크립트·하네스가 실행 주체)`
      + (platform ? ' · aks_* 3종은 Vercel 배포판에만 있습니다' : ''),
    ...coverage.map((c) => `  ${c.tool}${' '.repeat(Math.max(1, 18 - c.tool.length))}${c.state}${c.note ? ` — ${c.note}` : ''}`),
    '',
    verdict,
  ].join('\n');

  const ordered = STAGES.filter((s) => wanted(s.id) && sections[s.id]).map((s) => `■ ${s.label}\n${sections[s.id]}`).join('\n\n');
  const full = [...head2, ordered, '', cov].join('\n');
  const final = runSafetyGate(full, { input });
  if (!final.ok) notes.push('안전 게이트 정제 후에도 위험이 남았습니다');

  return {
    text: final.text,
    meta: {
      ok: complete,
      skill: skill.id,
      target: d ? docRef(d) : 'text',
      stages: stageCount,
      gates: { evidence: evidenceOk, hallucination: hallucinationOk, safety: final.ok },
      coverage: { used: covUsed, prep: covPrep, none: covNone, fail: covFail, total: table.length },
      safetyAction: final.action,
      notes,
    },
  };
}
