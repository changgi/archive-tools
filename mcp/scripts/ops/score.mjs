// 빈칸 후보 교차 스코어링 — 엔진(`lib/lacuna.js`)이 낸 후보를 **근거 채널별로 분해해** 다시 채점한다.
//
// 왜 따로 채점하나: 엔진 점수는 한 숫자(0~1)라 "왜 이 후보가 앞서는가"가 보이지 않는다. 이 모듈은
// 근거 채널 8개(①② 정형 · ③ 전거 · ④ 코퍼스 · ⑦ 문서 내부 · ⑧ 같은 편 · ⑫ 병렬 줄 · ⑥ 잔획 · ④-b 느슨함)로
// 나눠 가중 합(**교차지수**, 0~1)을 내고, 자리 안에서의 근거 비중과 엔진 점수를 나란히 보여 준다.
//
// **후보를 새로 만들지 않는다** — 엔진이 낸 글자만 채점한다(지어내기 금지).
// 교차지수는 확률이 아니고 등급 판정의 기준은 엔진 점수다(임계값 0.62/0.38 — 엔진과 같은 값).
// 같은 입력 → 같은 출력.
import { LACUNA_PATTERNS } from '../../lib/lacuna_rules.js';
import { confidenceOf } from '../../lib/lacuna.js';

// 채널 가중치 — 합 1.00. 정형(①②)과 코퍼스(④)를 가장 무겁게, 보조 근거는 가볍게.
export const CHANNELS = [
  { id: 'rule', label: '①② 정형·투식', weight: 0.30 },
  { id: 'corpus', label: '④ 코퍼스 교차', weight: 0.18 },
  { id: 'internal', label: '⑦ 문서 내부', weight: 0.16 },
  { id: 'citation', label: '③ 전거', weight: 0.12 },
  { id: 'cross', label: '⑧ 같은 편·문서', weight: 0.10 },
  { id: 'parallel', label: '⑫ 병렬 줄', weight: 0.06 },
  { id: 'clue', label: '⑥ 잔획·부수', weight: 0.05 },
  { id: 'loose', label: '④-b 느슨한 일치', weight: 0.03 },
];

const STRENGTH = { high: 1, medium: 0.72, low: 0.45 };
const RULE_IDS = new Set((LACUNA_PATTERNS.rules || []).map((r) => r.id));

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const round3 = (n) => Math.round(n * 1000) / 1000;
const arr = (v) => (Array.isArray(v) ? v : []);

// 한 후보의 채널별 원값(0~1) — 근거의 '개수'와 '질'만 본다.
export function channelRaw(cand) {
  const rules = arr(cand.rules);
  const corpus = arr(cand.corpus);
  const internal = arr(cand.internal);
  const cross = arr(cand.cross);
  const cites = arr(cand.citations);
  const parallel = arr(cand.parallel);
  const loose = arr(cand.loose);
  const bestRule = rules.reduce((best, r) => Math.max(best, STRENGTH[r.strength] || STRENGTH.low), 0);
  return {
    rule: clamp01(bestRule - 0.04 * Math.max(0, rules.length - 1)),
    corpus: clamp01(corpus.length * 0.45 + (corpus.length ? 0.2 : 0)),
    internal: clamp01(internal.length * 0.65),
    citation: clamp01(cites.length * 0.6),
    cross: clamp01(cross.length * 0.6),
    parallel: clamp01(parallel.length * 0.8),
    clue: cand.clue_match === true ? 1 : cand.clue_match === false ? 0 : 0.5,
    loose: loose.length ? 0.5 : 0,
  };
}

// 채널 분해 + 교차지수. 등급은 엔진 점수에서 온다(없으면 교차지수로 같은 임계값 적용).
export function scoreCandidate(cand) {
  const raw = channelRaw(cand);
  const breakdown = CHANNELS.map((ch) => ({
    id: ch.id,
    label: ch.label,
    weight: ch.weight,
    raw: round3(raw[ch.id]),
    weighted: round3(ch.weight * raw[ch.id]),
  }));
  const total = round3(breakdown.reduce((s, b) => s + b.weighted, 0));
  const engine = typeof cand.score === 'number' ? round3(cand.score) : null;
  return {
    text: String(cand.text || ''),
    index: total,
    engine,
    grade: engine == null ? confidenceOf(total) : confidenceOf(engine),
    gradeSource: engine == null ? '교차지수' : '엔진',
    breakdown,
    share: 0,
    clueMatch: cand.clue_match,
    ruleIds: arr(cand.rules).map((r) => r.id).filter((id) => RULE_IDS.has(id)),
  };
}

// 후보 묶음 → (교차지수 내림, 같으면 엔진 점수 내림, 같으면 글자순) — 결정적 정렬.
export function rankCandidates(cands, { max = 3 } = {}) {
  const rows = arr(cands)
    .filter((c) => c && c.text)
    .map(scoreCandidate)
    .sort((a, b) => b.index - a.index || (b.engine || 0) - (a.engine || 0) || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
    .slice(0, Math.max(1, max));
  const sum = rows.reduce((s, r) => s + r.index, 0);
  if (sum > 0) {
    // 비중은 반올림 오차 없이 합 100% — 내림한 뒤 남은 1%p를 큰 후보부터 채운다.
    let left = 100;
    for (const r of rows) { r.share = Math.floor((r.index / sum) * 100); left -= r.share; }
    for (const r of rows) { if (left <= 0) break; r.share += 1; left -= 1; }
  } else for (const r of rows) r.share = 0;
  return rows;
}

// 분석 결과(items = analyzeDocument/analyzeQuery 반환) 전체를 자리별로 채점.
export function scoreItems(items, { max = 3 } = {}) {
  const rows = arr(items).map((it, i) => {
    const isLegend = !!it.legend || (it.warnings || []).some((w) => /범례|해설/.test(w));
    return {
      slot: i + 1,
      run: it.run,
      offset: it.offset,
      field: it.field || '',
      snippet: it.snippet || '',
      legend: isLegend,
      candidates: isLegend ? [] : rankCandidates(it.candidates, { max }),
      unresolved: !isLegend && !arr(it.candidates).length,
      reason: (it.warnings || []).filter((w) => !/미확정|원문의 □/.test(w))[1] || '',
    };
  });
  const cands = rows.flatMap((r) => r.candidates);
  const top = rows.filter((r) => r.candidates.length).map((r) => r.candidates[0]);
  return {
    slots: rows.length,
    withCandidates: rows.filter((r) => r.candidates.length).length,
    unresolved: rows.filter((r) => r.unresolved).length,
    legend: rows.filter((r) => r.legend).length,
    grades: {
      높음: top.filter((c) => c.grade === '높음').length,
      중간: top.filter((c) => c.grade === '중간').length,
      낮음: top.filter((c) => c.grade === '낮음').length,
    },
    rows,
  };
}

export function explain(cand) {
  const parts = cand.breakdown.filter((b) => b.raw > 0).map((b) => `${b.label} ${b.weighted.toFixed(3)}`);
  const clue = cand.clueMatch === true ? ' · 단서 일치' : cand.clueMatch === false ? ' · 단서 불일치' : '';
  const eng = cand.engine == null ? '' : ` · 엔진 ${cand.engine.toFixed(3)}(${confidenceOf(cand.engine)})`;
  return `${cand.text} — 교차지수 ${cand.index.toFixed(3)} · 근거 비중 ${cand.share}%${eng} · 등급 ${cand.grade}${clue}`
    + (parts.length ? `\n   근거: ${parts.join(' · ')}` : '')
    + (cand.ruleIds.length ? `\n   규칙: ${cand.ruleIds.slice(0, 4).join(', ')}` : '');
}

export function rankTable(result) {
  const lines = [`자리 ${result.slots} · 후보 있음 ${result.withCandidates} · 후보 없음 ${result.unresolved} · 범례 기호 ${result.legend}`,
    `신뢰도 분포(자리별 1순위) — 높음 ${result.grades.높음} · 중간 ${result.grades.중간} · 낮음 ${result.grades.낮음}`];
  for (const r of result.rows) {
    lines.push('');
    lines.push(`■ 자리 ${r.slot} · ${r.snippet}`);
    if (r.legend) { lines.push('   해설·범례 문구 속 기호 — 추정 대상 아님'); continue; }
    if (!r.candidates.length) { lines.push(`   후보 없음 — 사람 판독 필요${r.reason ? ` (${r.reason})` : ''}`); continue; }
    for (const c of r.candidates) lines.push('   ' + explain(c).replace(/\n/g, '\n   '));
  }
  return lines.join('\n');
}
