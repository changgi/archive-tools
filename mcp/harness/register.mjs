// 세 계층(스킬 · 스크립트 · 하네스)을 MCP 도구 3종으로 등록한다.
//
//   curation_skill   — 스킬 목록/정의(입력 → 도구 체인 → 출력 규격 → 금지 사항)
//   curation_script  — 결정론 스크립트 실행(정규화 · 교차 채점 · 인용 검증 · 출처 생성)
//   curation_harness — 전 기능 통합 오케스트레이션(단계 강제 · 3중 게이트 · 미검토 고지 · 커버리지)
//
// 이 파일은 **등록만** 한다. 로직은 skills/index.mjs · scripts/ops/* · harness/engine.mjs 에 있고,
// Vercel 라우트(app/api/[transport]/route.js)와 플랫폼 판(lib/register.mjs, 브랜치 bemyagent-platform-mcp-v130)이
// 같은 함수를 부른다 — 한 정의, 여러 실행 입구.
import { z } from 'zod';
import { text, clamp, cut } from '../lib/text.js';
import { SKILLS, SKILL_IDS, skillById, skillText } from '../skills/index.mjs';
import { hanjaInventory, hunEumNotes, parseHunEum, parseHanjaNote } from '../scripts/ops/normalize.mjs';
import { scoreItems, rankTable } from '../scripts/ops/score.mjs';
import { convertText } from '../scripts/ops/era.mjs';
import { entityReport } from '../scripts/ops/entity.mjs';
import { crossCheck } from '../scripts/ops/crossdoc.mjs';
import { bundleReport, buildBundle } from '../scripts/ops/bundle.mjs';
import { DOCS, findDoc, docRef, episodeOf, DATA } from '../lib/core.js';
import { formatCitation, checkCitation, checkQuotes } from '../scripts/ops/cite.mjs';
import { provenanceBlock, sourceLine, iiif, ris } from '../scripts/ops/provenance.mjs';
import { placeOf, reviewOf } from '../scripts/ops/doc.mjs';
import { runHarness, analyzeItems, HARNESS_VERSION, STAGES, TOOL_NAMES } from './engine.mjs';
import { runSafetyGate, gateLine } from './gate.mjs';

const SCRIPT_NAMES = ['normalize', 'score', 'cite', 'provenance', 'era_calendar_convert', 'entity_alias_normalize', 'multi_doc_cross_check', 'export_bundle_check'];
const listSchema = (desc, def = '') => z.union([z.string(), z.array(z.string())]).default(def).describe(desc);
const numSchema = (desc) => z.union([z.number(), z.string()]).optional().describe(desc);

const skillIndex = () => SKILLS.map((s, i) => `${String(i + 1).padStart(2, ' ')}. \`${s.id}\` — ${s.name}\n    언제: ${s.when}`).join('\n');

// 스크립트 한 번 실행 — 결과 문자열만 돌려준다.
function runScript(name, { id = '', text: raw = '', docType = '', quotes = [], field = '', ids = [], value = '', near = '', format = '' } = {}) {
  const key = String(name || '').trim().toLowerCase();
  if (!SCRIPT_NAMES.includes(key)) {
    return `'${cut(String(name || ''), 40)}' 스크립트가 없습니다. 다음 넷 가운데 하나입니다 — ${SCRIPT_NAMES.join(' · ')}\n`
      + '- normalize: 한자·훈음 표기 정규화(문서 한자 인벤터리)\n- score: 빈칸 후보 교차 채점\n'
      + '- cite: 인용 형식·원문 대조\n- provenance: 출처·IIIF·RIS 생성';
  }
  const parsed = analyzeItems({ doc: id, text: raw, docType });
  const needDoc = () => parsed.error || null;

  if (key === 'normalize') {
    if (parsed.error) return parsed.error;
    const source = parsed.d ? `${parsed.d.original || ''}\n${parsed.d.read || ''}\n${parsed.d.summary || ''}` : raw;
    const inv = hanjaInventory([source]);
    const notes = hunEumNotes(source);
    const rows = [
      `normalize${parsed.d ? ` — ${id}` : ' — 임의 한문'} · 한자 ${inv.reduce((s, [, n]) => s + n, 0)}자 · 서로 다른 글자 ${inv.length}종`,
      inv.length ? `상위: ${inv.slice(0, 12).map(([c, n]) => `${c}${n}`).join(' ')}` : '한자 없음',
      `훈음 표기 ${notes.length}건${notes.length ? `: ${notes.slice(0, 4).map((n) => `${n.char}=${n.note}`).join(' · ')}` : ' (한자(훈 음) 꼴 없음)'}`,
      '※ 비교 키용 정규화입니다 — 원문 문자열은 바뀌지 않습니다(이체자·호환 한자는 대조할 때만 접습니다).',
    ];
    if (field) {
      const p = parseHunEum(field) || {};
      rows.push(p.ok ? `- '${cut(field, 30)}' → 훈 ${p.hun} · 음 ${p.eum} (${p.form})` : `- '${cut(field, 30)}' → ${p.reason || '읽지 못함'}`);
      const n = parseHanjaNote(field);
      if (n.ok) rows.push(`- 한자 표기 → ${n.char} · ${n.form}`);
    }
    return rows.join('\n');
  }

  if (key === 'score') {
    if (parsed.error) return parsed.error;
    if (!parsed.items.length) return `${parsed.d ? id : '임의 한문'}에는 □(빈칸)가 없습니다 — 채점할 자리가 없습니다.`;
    const result = scoreItems(parsed.items, { max: 3 });
    return `교차 채점 — ${parsed.d ? id : '임의 한문'}\n${rankTable(result)}`;
  }

  if (key === 'cite') {
    if (parsed.error) return parsed.error;
    if (!parsed.d) return 'cite 스크립트는 문서가 필요합니다 — id를 주세요(임의 한문은 인용 대조 대상이 아닙니다).';
    const d = parsed.d;
    const line = formatCitation(d, parsed.ep);
    const format = checkCitation(line);
    const qs = [].concat(Array.isArray(quotes) ? quotes : String(quotes || '').split(/\n+/)).map((s) => String(s).trim()).filter(Boolean);
    const check = checkQuotes(d, qs);
    const rows = [
      `cite — ${id}`,
      `- 표준 인용: ${line}`,
      `- 형식: ${format.ok ? '통과(5요소)' : `누락 — ${format.missing.join(', ')}`}`,
    ];
    if (qs.length) {
      rows.push(`- 원문 대조: ${check.found}/${check.total}건 확인`);
      for (const r of check.rows) {
        rows.push(r.found ? `  · "${cut(r.quote, 40)}" — ${r.field}에서 확인: ${cut(r.snippet, 60)}` : `  · "${cut(r.quote, 40)}" — 문서에서 찾지 못함(인용 금지)`);
      }
    } else {
      rows.push('- 원문 대조: 인용문을 주면 그 문장이 문서 안에 있는지 글자로 대조합니다(quotes).');
    }
    return rows.join('\n');
  }

  if (key === 'era_calendar_convert') {
    const years = DOCS.map((d) => d.year).filter((y) => Number.isInteger(y));
    return convertText(value || raw || id, { near: Number(near) || null, dataYears: years });
  }

  if (key === 'entity_alias_normalize') {
    const idx = {
      people: DATA.people.map(([n]) => n),
      collections: [...new Set(DATA.episodes.map((e) => e.collection).filter(Boolean))],
      types: DATA.docs.map((d) => d.type).filter(Boolean),
    };
    if (raw) return entityReport(raw, idx);
    if (!parsed.d) return 'entity_alias_normalize 는 text(이름·직함·지명) 또는 id 가 필요합니다.';
    const d = parsed.d;
    const rows = [entityReport(`${(d.persons || []).join(' · ') || d.title}`, idx)];
    rows.push('', `- 문서 ${docRef(d)}의 인물 ${(d.persons || []).length}명 · 소장처 ${placeOf(d, parsed.ep)}`);
    return rows.join('\n');
  }

  if (key === 'multi_doc_cross_check') {
    const list = [].concat(ids && ids.length ? ids : [], id ? [id] : []).map((x) => String(x).trim()).filter(Boolean);
    if (list.length < 2) return 'multi_doc_cross_check 는 문서 2건 이상이 필요합니다 — ids="EP.145#1,EP.145#2" 또는 id + ids.';
    return crossCheck(list).text;
  }

  if (key === 'export_bundle_check') {
    if (parsed.d) {
      const bundles = buildBundle(parsed.d, parsed.ep);
      const parts = [`export_bundle_check — ${docRef(parsed.d)} · 3형식`];
      for (const [k, v] of Object.entries(bundles)) {
        const r = bundleReport(v, { format: k === 'json' ? 'json' : k === 'html' ? 'html' : 'markdown' });
        parts.push(`\n[${k}] ${r.ok ? '통과' : '보완 필요'} — ${r.bytes}B · ${r.lines}줄 · 한글 ${r.lang.koRatio}%`
          + (r.issues.length ? `\n- ${r.issues.join('\n- ')}` : ''));
      }
      return parts.join('\n');
    }
    if (!raw) return 'export_bundle_check 는 id(문서를 3형식으로 만들어 검사) 또는 text(검사할 산출물) 가 필요합니다.';
    return bundleReport(raw, { format }).text;
  }

  // provenance
  if (parsed.error) return needDoc();
  if (!parsed.d) return 'provenance 스크립트는 문서가 필요합니다 — id를 주세요.';
  const d = parsed.d;
  const review = reviewOf(d);
  const rows = [
    `provenance — ${id} · 소장처 ${placeOf(d, parsed.ep)}`,
    `- ${review.text}`,
    provenanceBlock(d, parsed.ep),
  ];
  return rows.join('\n');
}

export function registerLayers(server, { platform = false } = {}) {
  // 플랫폼 판(비 마이 에이전트)은 설명을 '무엇을 돌려주는가'로 줄인다 — 사용 예·호출 순서 문구는
  // 자동 안전 검수(AI Safe Evaluator)가 Agent를 향한 지시로 읽을 수 있기 때문(v1.0.x 반려 교훈).
  const desc = (d) => {
    if (!platform) return d;
    let t = String(d);
    const ex = t.indexOf('예:');
    if (ex > 40) t = t.slice(0, ex);
    t = t.replace(/\s*→\s*/g, ' · ').replace(/\s+/g, ' ').trim();
    if (t.length <= 320) return t;
    const cut = t.slice(0, 320);
    const end = Math.max(cut.lastIndexOf('다. '), cut.lastIndexOf('. '), cut.lastIndexOf(' · '));
    return (end > 120 ? cut.slice(0, end + 2) : cut).trim();
  };
  // ── 14. 스킬 ──────────────────────────────────────────────────────────
  server.tool('curation_skill',
    desc(`과업별 표준 실행 스킬(플레이북) ${SKILLS.length}종을 보여 준다 — 입력 · 도구 체인(순서와 인자) · 출력 규격 · 금지 사항 · 자기 점검. `
    + `스킬: ${SKILL_IDS.join(' · ')}. skill을 비우면 목록, skill을 주면 그 스킬의 전문. `
    + '예: curation_skill() → 목록 · curation_skill(skill="lacuna-restore") → 빈칸 복원 절차. '
    + '하네스(curation_harness)가 이 정의대로 단계를 실행하므로, 먼저 스킬을 읽고 무엇을 받을지 알 수 있다. 안내문만 돌려주며 도구를 대신 실행하지 않는다.'),
    {
      skill: z.string().default('').describe(`스킬 id (${SKILL_IDS.join(' · ')}) — 비우면 전체 목록`),
    },
    async ({ skill }) => {
      const id = String(skill || '').trim().toLowerCase();
      if (!id) {
        const rows = [
          `archive-tools MCP — 스킬 ${SKILLS.length}종`,
          '',
          skillIndex(),
          '',
          `→ 전문: curation_skill(skill="${SKILL_IDS[0]}")`,
          '→ 실행: curation_harness(doc="EP.145#1", skill="lacuna-restore") — 스킬의 도구 체인을 하네스가 순서대로 완주한다.',
          `→ 스크립트 ${SCRIPT_NAMES.length}종: curation_script(name="${SCRIPT_NAMES[0]}", id="EP.02#2")`,
        ];
        return text(rows.join('\n'));
      }
      const s = skillById(id);
      if (!s) {
        return text(`'${cut(id, 30)}' 스킬이 없습니다 — 다음 가운데 하나입니다.\n${skillIndex()}`);
      }
      return text(skillText(s));
    });

  // ── 15. 스크립트 ─────────────────────────────────────────────────────
  server.tool('curation_script',
    desc(`결정론 스크립트 ${SCRIPT_NAMES.length}종을 직접 실행한다. normalize(한자·훈음 정규화) · score(빈칸 후보를 근거 채널 8개로 교차 채점) · cite(인용 5요소 형식 + 원문 대조) · provenance(출처·참고문헌·IIIF·RIS) · `
    + 'era_calendar_convert(연호·간지 ↔ 서기) · entity_alias_normalize(인명·관직·지명 이칭 정규화) · multi_doc_cross_check(문서 2~6건 연도·인물·소장처·인용 교차) · export_bundle_check(마크다운·JSON·HTML 내보내기 무결성·한글/영문 혼재). '
    + '예: curation_script(name="score", id="EP.145#1") · curation_script(name="era_calendar_convert", value="康熙四十四年") · curation_script(name="multi_doc_cross_check", ids="EP.145#1,EP.145#2") · curation_script(name="export_bundle_check", id="EP.145#1"). 같은 입력 → 같은 출력.'),
    {
      name: z.string().describe(`스크립트 이름 (${SCRIPT_NAMES.join(' · ')})`),
      id: z.string().default('').describe('문서 ID (예: "EP.145#1") — text와 함께 쓰지 않는다'),
      text: z.string().default('').describe('임의 한문(□ 포함 가능, 2,000자 이하) — normalize·score에서 문서 없이 실행'),
      doc_type: z.string().default('').describe('text의 문서 유형(선택) — 예: 간찰, 전령, 차첩'),
      quotes: listSchema('cite에서 대조할 인용문 — 문자열 배열 또는 줄바꿈으로 구분'),
      field: z.string().default('').describe('normalize에서 훈음 표기로 읽어 볼 값 (예: "날 일", "날(일)", "日(날 일)")'),
      ids: listSchema('multi_doc_cross_check에서 교차할 문서 ID 2~6건 (쉼표 또는 배열)'),
      value: z.string().default('').describe('era_calendar_convert에 넣을 표기 (예: "康熙四十四年", "乙酉", "1705")'),
      near: numSchema('era_calendar_convert에서 간지를 좁힐 기준 연도 (예: 1700)'),
      format: z.string().default('').describe('export_bundle_check에서 검사할 형식(json · html · markdown) — 비우면 자동 판별'),
    },
    async ({ name, id, text: raw, doc_type, quotes, field, ids, value, near, format }) => {
      const q = typeof quotes === 'string' ? quotes.split(/\n+/) : quotes;
      const list = typeof ids === 'string' ? ids.split(/[,;\n\s]+/).filter(Boolean) : ids;
      return text(runScript(name, { id, text: raw, docType: doc_type, quotes: q, field, ids: list, value, near, format }));
    });

  // ── 16. 하네스 ───────────────────────────────────────────────────────
  server.tool('curation_harness',
    desc(`전 기능 오케스트레이터 — 한 번의 호출로 ${STAGES.length}단계(${STAGES.map((s) => s.label).join(' → ')})를 강제 실행한다. `
    + `탐색(검색·편·연표·통계·유형·인물) → 전문(판독·번역·해제·검토 상태) → 빈칸(□ 후보·근거·신뢰도) → 스크립트(교차 채점·정규화·인용·출처) → 근거 게이트(후보·인용 원문 대조) → 환각 게이트(보고서 한자가 데이터셋 안인지) → 안전 게이트(64자리 16진·입력 반사·민감 패턴 0건) → 미검토 고지. `
    + `도구 ${TOOL_NAMES.length}종 커버리지를 표로 남겨 빠진 기능이 없음을 보이고, 하나라도 빠지면 판정이 '미완주'가 된다. `
    + 'stage로 한 단계만 볼 수 있다(plan·resolve·read·lacuna·scripts·evidence·gate·notice). 다건은 mode="batch_synthesis"(여러 문서 종합) · mode="exhibition_pack"(전시 패키지). aks_* 원본 대조는 remote=true일 때만 실제 조회(기본은 준비). '
    + '예: curation_harness(doc="EP.145#1", skill="lacuna-restore") · curation_harness(ep="145") · curation_harness(text="兼□□使爲差定事") · curation_harness(query="혼인 납폐서", stage="gate").'),
    {
      task: z.string().default('').describe('사용자의 요청 한 줄(선택) — 보고서 머리에 안전하게 정리해 싣는다'),
      doc: z.string().default('').describe('문서 ID (예: "EP.145#1") 또는 자료ID'),
      query: z.string().default('').describe('문서를 모를 때 찾을 낱말'),
      ep: z.string().default('').describe('편 번호 (예: "145") — 그 편에서 문서를 골라 시작'),
      text: z.string().default('').describe('임의 한문(□ 포함, 2,000자 이하) — 문서 없이 코퍼스 대조'),
      skill: z.string().default('').describe(`스킬 id (${SKILL_IDS.join(' · ')}) — 비우면 대상에서 추론`),
      mode: z.enum(['single', 'batch_synthesis', 'exhibition_pack']).default('single').describe('single=문서 한 건 · batch_synthesis=여러 문서를 엮어 종합 · exhibition_pack=전시 패키지(구성안·도슨트·연표·권리·내보내기 검사)'),
      docs: listSchema('다건 모드에서 엮을 문서 ID 2~8건 (쉼표 또는 배열)'),
      max_docs: numSchema('다건 모드 문서 상한 (1~12, 기본 6)'),
      timing: z.boolean().default(false).describe('true면 단계별 소요시간을 붙인다(시각 값 — 실행마다 달라짐). 기본은 끔(결정성 유지)'),
      stage: z.string().default('').describe('한 단계만 보기: plan·resolve·read·lacuna·scripts·evidence·gate·notice · 비우면 전 단계'),
      remote: z.boolean().default(false).describe('true면 aks_*(한국고문서자료관) 원본 목록을 실제 조회 — 값이 매번 달라지고 느려진다'),
      max_slots: numSchema(`보여 줄 빈칸 자리 수 (1~12, 기본 ${4})`),
      max_candidates: numSchema('자리마다 보여 줄 후보 수 (1~3, 기본 2)'),
    },
    async ({ task, doc, docs, query, ep, text: raw, skill, stage, remote, mode, max_docs, timing, max_slots, max_candidates }) => {
      const nSlots = Math.min(12, Math.max(1, Number(max_slots) || 4));
      const nCand = Math.min(3, Math.max(1, Number(max_candidates) || 2));
      const nDocs = Math.min(12, Math.max(1, Number(max_docs) || 6));
      const docList = typeof docs === 'string' ? docs.split(/[,;\n\s]+/).filter(Boolean) : docs;
      const r = await runHarness({
        task, doc, docs: docList, query, ep, text: raw, skill, stage, remote: !!remote, maxSlots: nSlots, maxCands: nCand,
        mode: mode || 'single', timing: !!timing, maxDocs: nDocs, platform,
      });
      return text(r.text);
    });
}

export { runHarness, runScript, HARNESS_VERSION, STAGES, TOOL_NAMES, SCRIPT_NAMES, SKILL_IDS };
export default registerLayers;
