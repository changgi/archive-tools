// 스킬 정의 — 과업별 표준 실행 스킬(플레이북). "무엇을 어떤 순서로 불러 어떤 형식으로 내는가".
//
// 각 스킬은 여섯 칸을 갖는다.
//   id · name · when      — 언제 쓰는 스킬인가
//   inputs               — 받는 값(이름·필수 여부·설명)
//   chain                — 도구 체인(순서 · 인자 틀 · 왜 그 도구인가)
//   output               — 출력 규격(형식 · 반드시 있어야 할 칸)
//   rules                — 금지 사항(하지 말아야 하는 것)
//   checks               — 내보내기 전 자기 점검 항목
//
// `{{doc}}` `{{ep}}` `{{query}}` `{{text}}` 는 하네스가 실행 시 값으로 바꾼다.
// 이 정의는 MCP 도구 `curation_skill` 과 프롬프트(`skill-…`)로 그대로 노출된다.

export const SKILLS = [
  {
    id: 'doc-read',
    name: '고문서 판독·번역 읽기',
    when: '낯선 고문서 한 건을 처음부터 읽어 정리할 때 — 원문·판독·번역·해제·유형·인물·인용까지 한 번에.',
    inputs: [
      { name: 'doc', required: true, desc: '문서 ID ("EP.145#1") 또는 자료ID' },
      { name: 'query', required: false, desc: '문서를 아직 모를 때 찾을 낱말' },
    ],
    chain: [
      { tool: 'curation_search', args: { query: '{{query}}' }, why: '문서를 모르면 먼저 찾는다(편·유형·인물·연도로 좁힌다)' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '판독·원문·번역·해제 — 읽기의 본문' },
      { tool: 'doc_type', args: { query: '{{type}}' }, why: '문서 유형의 뜻과 읽는 법(서식 이해)' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '인용할 문장을 原文과 뜻으로 확인' },
      { tool: 'curation_timeline', args: { year_from: '{{year_from}}', year_to: '{{year_to}}' }, why: '같은 시대 문서로 맥락 잡기' },
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '이 문서가 놓인 편의 기획 의도와 함께 보기' },
    ],
    output: {
      format: 'markdown',
      sections: ['한 줄 정리', '문서 정보', '원문·번역', '해제', '인용 후보', '함께 볼 자료'],
    },
    rules: [
      '데이터에 없는 한자·번역을 새로 만들지 않는다.',
      '검토 칸이 빈 문서는 "사람 대조 전 초안"이라고 밝힌다.',
      '원문의 □는 지우거나 덮어쓰지 않는다.',
      '인용은 데이터의 문자열만 옮기고, 출처에 문서명과 소장처를 적는다.',
    ],
    checks: ['인용한 문장이 문서 안에 있는가', '미검토 문서 고지를 넣었는가', '연도·소장처가 데이터와 같은가'],
  },
  {
    id: 'lacuna-restore',
    name: '빈칸(□) 복원 검증',
    when: '훼손으로 읽지 못한 □의 후보를 근거·신뢰도와 함께 검토할 때 — 원문은 그대로 두고 가설만 낸다.',
    inputs: [
      { name: 'doc', required: false, desc: '문서 ID' },
      { name: 'text', required: false, desc: '□가 든 임의 한문(2,000자 이하)' },
      { name: 'ep', required: false, desc: '편 번호 — 그 편에서 □ 있는 문서를 훑을 때' },
    ],
    chain: [
      { tool: 'curation_lacuna', args: { id: '{{doc}}', text: '{{text}}', ep: '{{ep}}' }, why: '후보·근거·신뢰도·원문 이미지 주소' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '빈칸 앞뒤의 실제 문맥 확인' },
      { tool: 'curation_script', args: { name: 'score', id: '{{doc}}' }, why: '근거 채널별 교차 채점(왜 이 후보인가)' },
      { tool: 'curation_script', args: { name: 'cite', id: '{{doc}}' }, why: '후보를 보고서에 쓸 때 인용 형식·원문 대조' },
      { tool: 'aks_find', args: { query: '{{collection}}' }, why: '소장처의 자료관 주소 찾기' },
      { tool: 'aks_manifest', args: { name: '{{collection}}', match: '{{title_key}}' }, why: '원본 목록과 페이지 수 — 이미지 대조 준비' },
    ],
    output: {
      format: 'table',
      sections: ['자리(위치·앞뒤 문맥)', '후보(글자·종합점수·등급)', '근거 채널', '미해결 이유', '원문 이미지', '검토 메모'],
    },
    rules: [
      '후보를 확정으로 쓰지 않는다 — "미확정 참고용 가설" 문구를 뺀 인용·전시·간행은 금지.',
      '근거가 없으면 후보를 만들지 않고 "후보 없음 — 사람 판독 필요"로 둔다.',
      '신뢰도 높음도 원문 이미지 대조와 사람 검토 전에는 확정이 아니다.',
      '엔진이 낸 글자 밖의 한자를 채워 넣지 않는다.',
    ],
    checks: ['원문 □가 그대로인가', '모든 후보에 근거·신뢰도가 붙었는가', '미해결 자리에 이유를 적었는가'],
  },
  {
    id: 'exhibit-plan',
    name: '전시 기획',
    when: '시대·주제로 한 편(또는 여러 편)을 묶어 전시를 기획할 때 — 도슨트·동선·산출물까지.',
    inputs: [
      { name: 'query', required: true, desc: '시대·주제·낱말' },
      { name: 'ep', required: false, desc: '이미 정한 편 번호' },
    ],
    chain: [
      { tool: 'curation_search', args: { query: '{{query}}' }, why: '주제에 맞는 문서·편 찾기' },
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '편의 기획 의도·전하고 싶은 것' },
      { tool: 'curation_timeline', args: { year_from: '{{year_from}}', year_to: '{{year_to}}' }, why: '시대 순서와 동선' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '전시 문구로 쓸 原文' },
      { tool: 'curation_stats', args: {}, why: '규모·분포 — 전시 개요의 근거' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '출처·IIIF·권리 문구' },
    ],
    output: {
      format: 'markdown',
      sections: ['기획 개요(한 문단)', '구성(3~5점)', '점별 도슨트(150자 내외)', '동선·시간', '산출물 링크', '출처·권리'],
    },
    rules: [
      '데이터에 없는 해석을 사실처럼 쓰지 않는다 — 해석에는 "큐레이터 해석"이라고 밝힌다.',
      '이미지 이용 허락을 대신 말하지 않는다 — 소장처 동의가 필요하다고 적는다.',
      '검토 전 문서를 확정 사료처럼 소개하지 않는다.',
    ],
    checks: ['모든 점에 문서 ID가 있는가', '출처·권리 문구가 있는가', '도슨트가 150자 내외인가'],
  },
  {
    id: 'lesson-plan',
    name: '교사용 수업안',
    when: '한 편으로 45~50분 수업을 설계할 때 — 활동지·발문·정답·유의점까지.',
    inputs: [
      { name: 'ep', required: true, desc: '편 번호' },
      { name: 'doc', required: false, desc: '중심 문서 ID' },
    ],
    chain: [
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '편의 문서 목록·기획 의도' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '활동지에 쓸 원문·번역' },
      { tool: 'doc_type', args: { query: '{{type}}' }, why: '유형의 뜻 — 학생 설명의 근거' },
      { tool: 'curation_script', args: { name: 'normalize', id: '{{doc}}' }, why: '한자·훈음 표기를 수업 자료 형식으로 정리' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '발문에 쓸 문장' },
      { tool: 'curation_lacuna', args: { id: '{{doc}}' }, why: '□가 있으면 "빈칸 추론" 활동으로 연결' },
    ],
    output: {
      format: 'markdown',
      sections: ['수업 개요(대상·시간·목표)', '도입(5분)', '전개(30분)', '정리(10분)', '발문 3개와 정답', '활동지·정답지 링크', '유의점'],
    },
    rules: [
      '교육과정 성취기준을 지어내지 않는다 — 학교급·과목만 밝히고 성취기준은 교사가 채우게 남긴다.',
      '빈칸 추론 활동에서 정답을 확정처럼 제시하지 않는다.',
      '학생에게 원문 이미지 재배포를 권하지 않는다(소장처 동의 필요).',
    ],
    checks: ['시간 합이 45~50분인가', '모든 발문에 근거 문서가 있는가', '활동지·정답지 경로가 실제 링크인가'],
  },
  {
    id: 'rights-check',
    name: '소장처 권리 확인',
    when: '문서 이미지를 쓰기 전에 소장처·출처·열람 경로·허락 필요 여부를 사실만으로 정리할 때.',
    inputs: [{ name: 'doc', required: true, desc: '문서 ID' }],
    chain: [
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'meta' }, why: '소장처·유형·지역·뷰어·IIIF 링크' },
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '소장처 분류(문중·서원·박물관)와 관리자' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '출처·참고문헌·IIIF·권리 문구' },
      { tool: 'aks_find', args: { query: '{{collection}}' }, why: '자료관 소장처 주소' },
      { tool: 'aks_manifest', args: { name: '{{collection}}' }, why: '자료관 쪽 문서·페이지 수 대조' },
    ],
    output: {
      format: 'checklist',
      sections: ['소장처', '자료 유형·지역', '열람 경로(뷰어·IIIF)', '출처 문구', '허락이 필요한 이용', '확인하지 못한 것'],
    },
    rules: [
      '이용 허락 여부를 단정하지 않는다 — "소장처 동의 필요"로 적는다.',
      '소장처를 추측해 채우지 않는다 — 데이터에 없으면 "미기재"로 남긴다.',
      '다른 기관의 정책을 이 문서에 적용하지 않는다.',
    ],
    checks: ['소장처가 데이터와 같은가', '허락 필요 문구가 있는가', '확인하지 못한 항목을 남겼는가'],
  },
  {
    id: 'cross-check',
    name: '원문 대조',
    when: '큐레이션 문서와 한국고문서자료관 원문을 나란히 놓고 같은 문서인지 확인할 때.',
    inputs: [{ name: 'doc', required: true, desc: '문서 ID' }],
    chain: [
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'meta' }, why: '제목·연도·유형·자료ID·링크' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: 'IIIF·뷰어 주소 확보' },
      { tool: 'aks_find', args: { query: '{{collection}}' }, why: '자료관 소장처 후보' },
      { tool: 'aks_manifest', args: { name: '{{collection}}', match: '{{title_key}}' }, why: '문서 목록에서 같은 문서 찾기' },
      { tool: 'curation_script', args: { name: 'cite', id: '{{doc}}' }, why: '대조 결과를 인용 형식으로 남기기' },
    ],
    output: {
      format: 'table',
      sections: ['큐레이션 쪽 값', '자료관 쪽 값', '같음/다름/확인 불가', '차이 메모'],
    },
    rules: [
      '자료관 조회가 실패하면 "확인 불가"로 남긴다 — 추측으로 같다고 하지 않는다.',
      'data_url은 archive.aks.ac.kr 주소만 받는다.',
      '페이지 수가 다르다고 곧바로 다른 문서라고 단정하지 않는다(부분 촬영·합철).',
    ],
    checks: ['모든 행에 판정(같음/다름/확인 불가)이 있는가', '실패를 실패로 적었는가'],
  },
];

const BY_ID = new Map(SKILLS.map((s) => [s.id, s]));

export const SKILL_IDS = SKILLS.map((s) => s.id);

export function skillById(id) {
  return BY_ID.get(String(id == null ? '' : id).trim().toLowerCase()) || null;
}

// 하네스가 스킬을 고르지 않았을 때의 추론 — □가 있으면 복원, 편이면 수업안, 아니면 읽기.
export function inferSkill({ doc, text, ep, hasLacuna }) {
  if (hasLacuna || text) return 'lacuna-restore';
  if (ep && !doc) return 'lesson-plan';
  return 'doc-read';
}

// 한 스킬의 플레이북 텍스트 — `curation_skill` 도구가 그대로 돌려준다.
export function skillText(skill) {
  const rows = [
    `■ ${skill.name}  (${skill.id})`,
    `언제: ${skill.when}`,
    '',
    '■ 입력',
    ...skill.inputs.map((i) => `- ${i.name}${i.required ? '(필수)' : '(선택)'} — ${i.desc}`),
    '',
    '■ 도구 체인',
    ...skill.chain.map((c, k) => `${k + 1}. \`${c.tool}\` ${JSON.stringify(c.args)} — ${c.why}`),
    '',
    `■ 출력 규격 (${skill.output.format})`,
    skill.output.sections.map((s) => `- ${s}`).join('\n'),
    '',
    '■ 금지 사항',
    skill.rules.map((r) => `- ${r}`).join('\n'),
    '',
    '■ 내보내기 전 자기 점검',
    skill.checks.map((c) => `- ${c}`).join('\n'),
  ];
  return rows.join('\n');
}
