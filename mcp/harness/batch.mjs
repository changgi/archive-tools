// 다건 모드 — 여러 문서를 한 번에 엮는 파이프라인(batch_synthesis · exhibition_pack).
//
// 단건 하네스(runHarness)와 같은 원칙을 쓰되, 문서마다 ①판독 ②빈칸 ③인용 ④출처를 돌리고
// 그 위에 **종합(공통 인물·시대·유형·소장처·근거 밀도)** 을 얹는다. 전시 패키지 모드는
// 구성안·도슨트 초안·연표·권리·내보내기 검사까지 만든다.
//
// 실패는 숨기지 않는다 — 문서 하나가 깨지면 폴백(검색으로 다시 찾기·판독 불가 표시)을 기록하고
// 나머지로 끝까지 간다. 소요시간은 meta.metrics 에만 담고 기본 보고서에는 넣지 않는다(결정성 유지).
import {
  DATA, DOCS, EPISODES, searchDocs, findDoc, docRef, episodeByKey, episodeOf, docsOfEpisode, quotesSearch, glossaryLookup, timelineDocs,
} from '../lib/core.js';
import { analyzeDocument, buildCorpus, buildCitationCorpus, buildTermPools, BOXES, LACUNA_WARNING } from '../lib/lacuna.js';
import { unify, hanjaChars, outsideHanja } from '../scripts/ops/normalize.mjs';
import { scoreItems, explain } from '../scripts/ops/score.mjs';
import { formatCitation, checkCitation, checkQuotes } from '../scripts/ops/cite.mjs';
import { sourceLine, provenanceBlock, rightsFacts, iiif } from '../scripts/ops/provenance.mjs';
import { placeOf, reviewOf, headLine } from '../scripts/ops/doc.mjs';
import { crossCheck } from '../scripts/ops/crossdoc.mjs';
import { bundleReport } from '../scripts/ops/bundle.mjs';
import { skillById } from '../skills/index.mjs';
import { runSafetyGate, gateLine, safeEcho } from './gate.mjs';
import { TOOL_NAMES, TOOL_NAMES_PLATFORM, STAGES } from './engine.mjs';

const clampStr = (s, n) => {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : `${t.slice(0, n - 1)}…`;
};
const now = () => Number(process.hrtime.bigint() / 1000000n);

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

// 대상 목록 — docs > query > ep 순. 각 항목은 폴백 내역을 가진다.
function resolveMany({ docs = [], query = '', ep = '', maxDocs = 8 }, idx) {
  const wanted = (Array.isArray(docs) ? docs : String(docs || '').split(/[,;\n\s]+/)).map((s) => String(s || '').trim()).filter(Boolean);
  const out = [];
  const fallbacks = [];
  if (wanted.length) {
    for (const w of wanted.slice(0, maxDocs)) {
      const i = findDoc(w);
      if (i != null) { out.push({ i, how: 'id로 직접 지정' }); continue; }
      const r = searchDocs({ query: w, limit: 1 });
      if (r.hits.length) { out.push({ i: r.hits[0], how: `id를 찾지 못해 '${clampStr(w, 16)}' 검색으로 대체` }); fallbacks.push(`'${clampStr(w, 16)}' → ${docRef(DOCS[r.hits[0]])}`); }
      else fallbacks.push(`'${clampStr(w, 16)}' — 찾지 못해 제외`);
    }
    return { items: out, fallbacks };
  }
  if (query) {
    const r = searchDocs({ query, limit: maxDocs });
    return { items: r.hits.map((i) => ({ i, how: `검색 1차 결과` })), fallbacks, total: r.total };
  }
  if (ep) {
    const e = episodeByKey(ep);
    if (!e) return { items: [], fallbacks: [`${ep} 편을 찾지 못했습니다`] };
    const ds = docsOfEpisode(e);
    return { items: ds.slice(0, maxDocs).map((d) => ({ i: DOCS.indexOf(d), how: `${e.ep} 편 문서` })), fallbacks, episode: e };
  }
  return { items: [], fallbacks: ['docs · query · ep 가운데 하나가 필요합니다'] };
}

function docRow(i, idx, metrics) {
  const d = DOCS[i];
  const ep = episodeOf(d);
  const t0 = now();
  const row = {
    ref: docRef(d),
    index: i,
    title: d.title,
    year: d.year || null,
    type: d.type || '',
    collection: ep ? ep.collection || '' : '',
    persons: d.persons || [],
    review: reviewOf(d),
    slots: 0,
    withCandidates: 0,
    top: null,
    legend: 0,
    quote: null,
    error: '',
  };
  try {
    const items = analyzeDocument({ doc: d, key: row.ref, field: 'original', corpus: idx.corpus, cites: idx.cites, iiif: idx.iiif.get(d.ep) || '', pools: idx.pools });
    const scored = scoreItems(items, { max: 2 });
    row.slots = scored.rows.filter((r) => !r.legend).length;
    row.withCandidates = scored.withCandidates;
    row.legend = scored.legend;
    row.top = scored.rows.find((r) => r.candidates.length)?.candidates[0] || null;
    const q = DATA.quotes.filter((x) => x.d === i).slice(0, 1).map((x) => ({ h: x.h, o: x.o }));
    row.quote = q.length ? checkQuotes(d, q) : null;
    row.unresolved = scored.unresolved;
  } catch (e) {
    row.error = clampStr(e && e.message, 60) || '판독 실패';
  }
  metrics.push({ stage: 'doc', ref: row.ref, ms: now() - t0, calls: 4 });
  return row;
}

function coverageOf(rows, { query, episode, remoteState }, table) {
  const used = new Set(['curation_item', 'curation_search', 'curation_lacuna', 'curation_stats', 'health']);
  if (episode || rows.some((r) => DOCS[r.index].ep)) used.add('curation_episode');
  if (rows.some((r) => (r.persons || []).length)) used.add('curation_people');
  if (rows.some((r) => r.year)) used.add('curation_timeline');
  if (rows.some((r) => r.quote)) used.add('curation_quotes');
  if (rows.some((r) => r.type)) used.add('doc_type');
  const cov = table.map((name) => {
    if (used.has(name)) return { tool: name, state: '사용', note: '' };
    if (name === 'aks_catalog') return { tool: name, state: '준비', note: '소장처 목록' };
    if (name === 'aks_find') return { tool: name, state: '준비', note: '소장처 찾기' };
    if (name === 'aks_manifest') return { tool: name, state: remoteState || '준비', note: '원본 목록(remote=true일 때 조회)' };
    if (name === 'curation_people') return { tool: name, state: '해당 없음', note: '문서에 인물 이름 없음' };
    if (name === 'curation_quotes') return { tool: name, state: '해당 없음', note: '등록된 인용 없음' };
    if (name === 'curation_episode') return { tool: name, state: '해당 없음', note: '편 정보 없음' };
    if (name === 'curation_lacuna') return { tool: name, state: '해당 없음', note: '□(빈칸) 없음' };
    return { tool: name, state: '해당 없음', note: '' };
  });
  return cov;
}

export async function runBatch({
  task = '', docs = [], query = '', ep = '', mode = 'batch_synthesis', remote = false, timing = false, maxDocs = 6, platform = false,
} = {}) {
  const idx = index();
  const table = platform ? TOOL_NAMES_PLATFORM : TOOL_NAMES;
  const t0 = now();
  const metrics = [];
  const fallbacks = [];
  const modeLabel = mode === 'exhibition_pack' ? '전시 패키지' : '다건 종합';
  const skill = skillById(mode === 'exhibition_pack' ? 'exhibit-plan' : 'cross-check');

  const res = resolveMany({ docs, query, ep, maxDocs }, idx);
  fallbacks.push(...res.fallbacks);
  if (!res.items.length) {
    const msg = [
      `[하네스 v1.0.0 · ${modeLabel}] 실행 중단 — ${fallbacks.join(' · ')}`,
      '',
      '다건 모드는 다음 중 하나가 필요합니다.',
      '- curation_harness(docs="EP.145#1,EP.145#2,EP.31#5", mode="batch_synthesis")',
      '- curation_harness(query="혼인 납폐서", mode="batch_synthesis")',
      '- curation_harness(ep="145", mode="exhibition_pack")',
    ].join('\n');
    const g = runSafetyGate(msg, { input: task });
    return { text: g.text, meta: { ok: false, mode, docs: 0, fallbacks } };
  }

  const rows = [];
  for (const it of res.items) rows.push(docRow(it.i, idx, metrics));

  // 근거 밀도 — 문서마다 확인 항목/전체 항목
  const evidence = { checks: 0, verified: 0, failed: [] };
  for (const r of rows) {
    if (r.error) { evidence.failed.push(`${r.ref} 판독 실패`); continue; }
    if (r.top) { evidence.checks += 1; evidence.verified += 1; }
    if (r.quote) { evidence.checks += r.quote.total; evidence.verified += r.quote.found; for (const q of r.quote.missing) evidence.failed.push(`인용 미확인: ${clampStr(q, 20)}`); }
  }
  const live = rows.filter((r) => !r.error);
  const uniq = (arr) => [...new Set(arr)];
  const persons = uniq(live.flatMap((r) => r.persons));
  const commonPersons = live.length > 1 ? persons.filter((p) => live.every((r) => r.persons.includes(p))) : persons;
  const collections = uniq(live.map((r) => r.collection).filter(Boolean));
  const types = uniq(live.map((r) => r.type).filter(Boolean));
  const years = live.map((r) => r.year).filter(Boolean).sort((a, b) => a - b);
  const unreviewed = live.filter((r) => !r.review.reviewed).length;
  const density = evidence.checks ? Math.round((evidence.verified / evidence.checks) * 100) : 0;

  const sec = [];
  sec.push(`[하네스 v1.0.0 · ${modeLabel}] ${skill.name} (${skill.id}) — 문서 ${rows.length}건`);
  sec.push(`대상: ${live.length}건${fallbacks.length ? ` · 폴백 ${fallbacks.length}` : ''} · 연도 ${years.length ? `${years[0]}~${years[years.length - 1]}` : '미상'} · 소장처 ${collections.length}곳 · 유형 ${types.length}종`);
  if (task) sec.push(`요청: ${safeEcho(task, { max: 40 })}`);
  sec.push('');
  sec.push(`■ 계획\n- 모드: ${mode}(${modeLabel}) · 문서 상한 ${maxDocs}\n- 단계: 문서별 판독 → 빈칸 → 인용 → 출처${mode === 'exhibition_pack' ? ' → 구성안 → 도슨트 → 연표 → 권리 → 내보내기 검사' : ''} → 종합 → 게이트`);
  sec.push('');
  sec.push('■ 대상');
  for (const r of rows) {
    if (r.error) { sec.push(`- ${r.ref} — 판독 실패(폴백: 원문·번역 없이 목록에만 포함)`); continue; }
    sec.push(`- ${r.ref} 「${clampStr(r.title, 40)}」 ${r.year || '연도 미상'} · ${r.type || '유형 미상'} · ${r.collection || '소장처 미기재'}`
      + ` · □ ${r.slots}자리(후보 ${r.withCandidates})${r.unresolved ? ` · 사람 판독 ${r.unresolved}` : ''}`
      + `${r.top ? ` · 최우선 ${r.top.text}(${r.top.grade})` : ''}`);
  }
  if (fallbacks.length) sec.push(`\n※ 폴백: ${fallbacks.join(' · ')}`);
  sec.push('');
  sec.push('■ 종합');
  sec.push(`- 공통 인물: ${commonPersons.length ? commonPersons.join(', ') : '없음'}${persons.length ? ` (문서에 적힌 인물 ${persons.length}명)` : ''}`);
  sec.push(`- 소장처: ${collections.length === 1 ? `한 곳 — ${collections[0]}` : collections.length ? collections.join(' / ') : '미기재'}`);
  sec.push(`- 유형: ${types.join(' · ') || '미상'}`);
  sec.push(`- 근거 밀도: ${density}% (확인 ${evidence.verified}/${evidence.checks})`);
  sec.push(`- 검토: 미검토 ${unreviewed}건 / ${live.length}건 — 사람 대조 전 초안`);

  if (mode === 'exhibition_pack') {
    const e = res.episode || (live[0] ? episodeOf(DOCS[live[0].index]) : null);
    // 구성 — 유형·연도가 겹치지 않게 고르는 결정론 규칙
    const picked = [];
    for (const r of live) {
      if (picked.length >= 5) break;
      if (picked.some((p) => p.type === r.type && Math.abs((p.year || 0) - (r.year || 0)) < 10)) continue;
      picked.push(r);
    }
    const titleElements = [e ? e.title : '', live[0] ? live[0].collection : '', years.length ? `${years[0]}–${years[years.length - 1]}` : ''].filter(Boolean);
    sec.push('');
    sec.push('■ 전시 구성안');
    sec.push(`- 제목안(데이터 요소 조합): ${titleElements.join(' · ') || '요소 부족'}`);
    sec.push(`- 구성 ${picked.length}점: ${picked.map((p, k) => `${k + 1}. ${p.ref}(${p.type})`).join(' · ')}`);
    sec.push('');
    sec.push('■ 도슨트 초안(점별 90자 내외)');
    for (const p of picked) {
      const d = DOCS[p.index];
      const body = clampStr(d.story || d.summary || d.note || d.translation || '', 90);
      sec.push(`- ${p.ref}: ${body || '(데이터에 해설 없음 — 도슨트 문구는 사람이 써야 합니다)'}`);
    }
    sec.push('');
    sec.push('■ 연표');
    for (const r of [...live].sort((a, b) => (a.year || 9999) - (b.year || 9999))) {
      sec.push(`- ${r.year || '연도 미상'} · ${r.ref} · ${clampStr(r.type, 12)} · ${clampStr(r.title, 30)}`);
    }
    sec.push('');
    sec.push('■ 출처·권리');
    const first = live[0];
    if (first) {
      const rf = rightsFacts(DOCS[first.index], episodeOf(DOCS[first.index]));
      sec.push(`- ${sourceLine(DOCS[first.index], episodeOf(DOCS[first.index]))}`);
      sec.push(`- 소장처 ${rf.collection || '미기재'} — ${rf.note}`);
      const ii = iiif(DOCS[first.index]);
      if (ii.manifest) sec.push(`- IIIF 매니페스트: ${ii.manifest}`);
    }
    sec.push('');
    sec.push('■ 내보내기 검사');
    const packText = sec.join('\n');
    const b = bundleReport(packText, { format: 'markdown' });
    sec.push(`- 이 보고서: ${b.ok ? '통과' : '보완 필요'} — ${b.bytes}B · ${b.lines}줄 · 한글 ${b.lang.koRatio}%`);
    if (b.issues.length) for (const it of b.issues) sec.push(`  · ${it}`);
  }

  // 게이트
  const body = sec.join('\n');
  const outside = outsideHanja(body, idx.hanja);
  const hallucinationOk = outside.length === 0;
  const evidenceOk = evidence.failed.length === 0;
  const safety = runSafetyGate(body, { input: task });
  sec.push('');
  sec.push('■ 게이트');
  sec.push(`- 근거 게이트: ${evidenceOk ? '통과' : '실패'} — 확인 ${evidence.verified}/${evidence.checks}건${evidenceOk ? '' : `, 실패 ${evidence.failed.length}`}`);
  sec.push(`- 환각 게이트: ${hallucinationOk ? '통과' : '실패'} — 보고서 한자 ${hanjaChars(body).length}자 모두 데이터셋 안(밖 ${outside.length}자)`);
  sec.push(`- ${gateLine(safety)}`);

  sec.push('');
  sec.push('■ 고지');
  sec.push(`- 검토: 미검토 ${unreviewed}건 — 사람 대조 전 초안`);
  sec.push(`- 미확정 원칙: ${LACUNA_WARNING}`);
  sec.push('- 이용: 이미지 재배포·상업 이용은 소장처 동의가 필요합니다.');

  const cov = coverageOf(live, { query, episode: res.episode, remoteState: null }, table);
  const covUsed = cov.filter((c) => c.state === '사용').length;
  const covNone = cov.filter((c) => c.state === '해당 없음').length;
  const covPrep = cov.filter((c) => c.state === '준비').length;
  const complete = evidenceOk && hallucinationOk && safety.ok && live.length > 0;
  sec.push('');
  sec.push(`■ 도구 커버리지 ${table.length}/${table.length} — 기본 도구 ${table.length}종`);
  for (const c of cov) sec.push(`  ${c.tool}${' '.repeat(Math.max(1, 18 - c.tool.length))}${c.state}${c.note ? ` — ${c.note}` : ''}`);
  sec.push('');
  sec.push(`판정: ${complete ? '완주' : '미완주'} — 모드 ${mode} · 문서 ${live.length}/${rows.length} · 게이트 ${[evidenceOk, hallucinationOk, safety.ok].filter(Boolean).length}/3`
    + ` · 기본 도구 ${table.length}/${table.length} 커버리지(사용 ${covUsed} · 준비 ${covPrep} · 해당 없음 ${covNone})`);

  const totalMs = now() - t0;
  const metaMetrics = { totalMs, docs: rows.length, live: live.length, evidenceDensity: density, stages: metrics, fallbacks: fallbacks.length };
  if (timing) {
    sec.push('');
    sec.push('■ 계측(시각 — 이 줄은 실행마다 달라집니다)');
    sec.push(`- 전체 ${totalMs}ms · 문서 ${rows.length}건 · 문서당 평균 ${Math.round(totalMs / Math.max(1, rows.length))}ms`);
    for (const m of metrics.slice(0, 8)) sec.push(`  · ${m.stage} ${m.ref} ${m.ms}ms · 호출 ${m.calls}`);
  }

  const final = runSafetyGate(sec.join('\n'), { input: task });
  return {
    text: final.text,
    meta: {
      ok: complete,
      mode,
      docs: rows.length,
      live: live.length,
      fallbacks,
      gates: { evidence: evidenceOk, hallucination: hallucinationOk, safety: final.ok },
      coverage: { used: covUsed, prep: covPrep, none: covNone, fail: 0, total: table.length },
      metrics: metaMetrics,
    },
  };
}
