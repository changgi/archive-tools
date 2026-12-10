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
import { formatCitation, checkCitation, checkQuotes } from '../scripts/ops/cite.mjs';
import { provenanceBlock, sourceLine, iiif, ris } from '../scripts/ops/provenance.mjs';
import { placeOf, reviewOf } from '../scripts/ops/doc.mjs';
import { runHarness, analyzeItems, HARNESS_VERSION, STAGES, TOOL_NAMES } from './engine.mjs';
import { runSafetyGate, gateLine } from './gate.mjs';

const SCRIPT_NAMES = ['normalize', 'score', 'cite', 'provenance'];
const listSchema = (desc, def = '') => z.union([z.string(), z.array(z.string())]).default(def).describe(desc);
const numSchema = (desc) => z.union([z.number(), z.string()]).optional().describe(desc);

const skillIndex = () => SKILLS.map((s, i) => `${String(i + 1).padStart(2, ' ')}. \`${s.id}\` — ${s.name}\n    언제: ${s.when}`).join('\n');

// 스크립트 한 번 실행 — 결과 문자열만 돌려준다.
function runScript(name, { id = '', text: raw = '', docType = '', quotes = [], field = '' } = {}) {
  const key = String(name || '').trim().toLowerCase();
  if (!SCRIPT_NAMES.includes(key)) {
    return `'${cut(String(name || ''), 40)}' 스크립트가 없습니다. 다음 넷 가운데 하나입니다 — ${SCRIPT_NAMES.join(' · ')}\n`
      + '- normalize: 한자·훈음 표기 정규화(문서 한자 인벤터리)\n- score: 빈칸 후보 교차 채점\n'
      + '- cite: 인용 형식·원문 대조\n- provenance: 출처·IIIF·RIS 생성';
  }
  const parsed = analyzeItems({ doc: id, text: raw, docType });
  if (parsed.error) return parsed.error;

  if (key === 'normalize') {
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
    if (!parsed.items.length) return `${parsed.d ? id : '임의 한문'}에는 □(빈칸)가 없습니다 — 채점할 자리가 없습니다.`;
    const result = scoreItems(parsed.items, { max: 3 });
    return `교차 채점 — ${parsed.d ? id : '임의 한문'}\n${rankTable(result)}`;
  }

  if (key === 'cite') {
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

  // provenance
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
  // ── 14. 스킬 ──────────────────────────────────────────────────────────
  server.tool('curation_skill',
    `과업별 표준 실행 스킬(플레이북) ${SKILLS.length}종을 보여 준다 — 입력 · 도구 체인(순서와 인자) · 출력 규격 · 금지 사항 · 자기 점검. `
    + `스킬: ${SKILL_IDS.join(' · ')}. skill을 비우면 목록, skill을 주면 그 스킬의 전문. `
    + '예: curation_skill() → 목록 · curation_skill(skill="lacuna-restore") → 빈칸 복원 절차. '
    + '하네스(curation_harness)가 이 정의대로 단계를 실행하므로, 먼저 스킬을 읽고 무엇을 받을지 알 수 있다. 안내문만 돌려주며 도구를 대신 실행하지 않는다.',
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
    `결정론 스크립트 ${SCRIPT_NAMES.length}종을 직접 실행한다. normalize: 문서(또는 임의 한문)의 한자 인벤터리·훈음 표기 정규화, 이체자·호환 한자는 대조 키로만 접는다. `
    + 'score: 빈칸(□) 후보를 근거 채널 8개(①② 정형 · ④ 코퍼스 · ⑦ 문서 내부 · ③ 전거 · ⑧ 같은 편 · ⑫ 병렬 · ⑥ 잔획 · ④-b 느슨함)로 교차 채점해 종합점수·등급·엔진 점수와의 차이를 낸다. '
    + 'cite: 표준 인용 형식(문서명·연도·소장처·출처·편#순서 5요소) 검사와 인용문의 원문 대조(글자 단위). provenance: 출처 한 줄·참고문헌·IIIF 주소·RIS 생성. '
    + '예: curation_script(name="score", id="EP.145#1") · curation_script(name="cite", id="EP.02#2", quotes=["陰曆八月二十日行"]) · curation_script(name="normalize", id="EP.01#1"). 같은 입력 → 같은 출력.',
    {
      name: z.string().describe(`스크립트 이름 (${SCRIPT_NAMES.join(' · ')})`),
      id: z.string().default('').describe('문서 ID (예: "EP.145#1") — text와 함께 쓰지 않는다'),
      text: z.string().default('').describe('임의 한문(□ 포함 가능, 2,000자 이하) — normalize·score에서 문서 없이 실행'),
      doc_type: z.string().default('').describe('text의 문서 유형(선택) — 예: 간찰, 전령, 차첩'),
      quotes: listSchema('cite에서 대조할 인용문 — 문자열 배열 또는 줄바꿈으로 구분'),
      field: z.string().default('').describe('normalize에서 훈음 표기로 읽어 볼 값 (예: "날 일", "날(일)", "日(날 일)")'),
    },
    async ({ name, id, text: raw, doc_type, quotes, field }) => {
      const q = typeof quotes === 'string' ? quotes.split(/\n+/) : quotes;
      return text(runScript(name, { id, text: raw, docType: doc_type, quotes: q, field }));
    });

  // ── 16. 하네스 ───────────────────────────────────────────────────────
  server.tool('curation_harness',
    `전 기능 오케스트레이터 — 한 번의 호출로 ${STAGES.length}단계(${STAGES.map((s) => s.label).join(' → ')})를 강제 실행한다. `
    + `탐색(검색·편·연표·통계·유형·인물) → 전문(판독·번역·해제·검토 상태) → 빈칸(□ 후보·근거·신뢰도) → 스크립트(교차 채점·정규화·인용·출처) → 근거 게이트(후보·인용 원문 대조) → 환각 게이트(보고서 한자가 데이터셋 안인지) → 안전 게이트(64자리 16진·입력 반사·민감 패턴 0건) → 미검토 고지. `
    + `도구 ${TOOL_NAMES.length}종 커버리지를 표로 남겨 빠진 기능이 없음을 보이고, 하나라도 빠지면 판정이 '미완주'가 된다. `
    + 'stage로 한 단계만 볼 수 있다(plan·resolve·read·lacuna·scripts·evidence·gate·notice). aks_* 원본 대조는 remote=true일 때만 실제 조회(기본은 준비). '
    + '예: curation_harness(doc="EP.145#1", skill="lacuna-restore") · curation_harness(ep="145") · curation_harness(text="兼□□使爲差定事") · curation_harness(query="혼인 납폐서", stage="gate").',
    {
      task: z.string().default('').describe('사용자의 요청 한 줄(선택) — 보고서 머리에 안전하게 정리해 싣는다'),
      doc: z.string().default('').describe('문서 ID (예: "EP.145#1") 또는 자료ID'),
      query: z.string().default('').describe('문서를 모를 때 찾을 낱말'),
      ep: z.string().default('').describe('편 번호 (예: "145") — 그 편에서 문서를 골라 시작'),
      text: z.string().default('').describe('임의 한문(□ 포함, 2,000자 이하) — 문서 없이 코퍼스 대조'),
      skill: z.string().default('').describe(`스킬 id (${SKILL_IDS.join(' · ')}) — 비우면 대상에서 추론`),
      stage: z.string().default('').describe('한 단계만 보기: plan·resolve·read·lacuna·scripts·evidence·gate·notice · 비우면 전 단계'),
      remote: z.boolean().default(false).describe('true면 aks_*(한국고문서자료관) 원본 목록을 실제 조회 — 값이 매번 달라지고 느려진다'),
      max_slots: numSchema(`보여 줄 빈칸 자리 수 (1~12, 기본 ${4})`),
      max_candidates: numSchema('자리마다 보여 줄 후보 수 (1~3, 기본 2)'),
    },
    async ({ task, doc, query, ep, text: raw, skill, stage, remote, max_slots, max_candidates }) => {
      const nSlots = Math.min(12, Math.max(1, Number(max_slots) || 4));
      const nCand = Math.min(3, Math.max(1, Number(max_candidates) || 2));
      const r = await runHarness({
        task, doc, query, ep, text: raw, skill, stage, remote: !!remote, maxSlots: nSlots, maxCands: nCand,
      });
      return text(r.text);
    });
}

export { runHarness, HARNESS_VERSION, STAGES, TOOL_NAMES, SCRIPT_NAMES, SKILL_IDS };
export default registerLayers;
