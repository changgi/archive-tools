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
  {
    id: 'docent_script',
    name: '도슨트·3D 전시 해설 대본',
    when: '한 편으로 3~8분 도슨트 해설이나 3D 전시관 음성 대본을 쓸 때 — 관람 동선과 시간 배분까지.',
    inputs: [
      { name: 'ep', required: true, desc: '편 번호 (예: "145")' },
      { name: 'doc', required: false, desc: '중심 문서 ID — 비우면 편의 첫 문서' },
      { name: 'minutes', required: false, desc: '목표 분량(분). 기본 3분' },
    ],
    chain: [
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '편의 기획 의도·전하고 싶은 것 — 대본의 축' },
      { tool: 'curation_search', args: { episode: '{{ep}}' }, why: '편 안의 문서·시대 배치' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '원문·번역 — 인용할 문장' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '原文과 현대어가 짝지어진 인용' },
      { tool: 'curation_timeline', args: { year_from: '{{year_from}}', year_to: '{{year_to}}' }, why: '시대 맥락과 사건 순서' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '마지막 출처 안내 문구' },
    ],
    output: {
      format: 'script',
      sections: ['도입(20초)', '전개(문서 2~3점)', '마무리(20초)', '관람 포인트', '시간 배분표', '출처·이미지'] ,
    },
    rules: [
      '사료에 없는 일화·감상을 사실처럼 말하지 않는다 — 해석은 "큐레이터의 해석"이라고 밝힌다.',
      '인용은 데이터의 原文과 현대어만 쓴다.',
      '검토 전 문서는 "사람 대조 전 초안"이라고 대본에 밝힌다.',
      '분당 250자(한국어 낭독)를 넘기지 않는다 — 넘으면 잘라 쓴다.',
    ],
    checks: ['목표 분량(분×250자) 안인가', '모든 인용에 문서 ID가 있는가', '출처·이미지 안내가 끝에 있는가'],
  },
  {
    id: 'academic_citation',
    name: '논문·학술 서지',
    when: '논문·보고서에 고문서를 각주·참고문헌으로 달 때 — 서지 요소·원문 인용·RIS까지.',
    inputs: [
      { name: 'doc', required: true, desc: '문서 ID' },
      { name: 'style', required: false, desc: 'kacs(기관 양식·기본) · chicago · apa' },
    ],
    chain: [
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'meta' }, why: '제목·연도·유형·소장처·자료ID' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '출처·참고문헌·RIS·BibTeX' },
      { tool: 'curation_script', args: { name: 'cite', id: '{{doc}}' }, why: '5요소 형식 검사' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '각주에 넣을 原文 인용' },
      { tool: 'doc_type', args: { query: '{{type}}' }, why: '유형 표기(고문서 유형명)' },
      { tool: 'curation_timeline', args: { year_from: '{{year_from}}', year_to: '{{year_to}}' }, why: '같은 시기 선행 연구의 자료 범위' },
    ],
    output: {
      format: 'citation-set',
      sections: ['각주형', '참고문헌형', '서지 요소표', '원문 인용', 'RIS/BibTeX', '확인 불가 항목'],
    },
    rules: [
      '서지 요소를 지어내지 않는다 — 데이터에 없으면 "미기재"로 남긴다(발행지·페이지 범위 포함).',
      '인용문은 원문 대조를 통과한 것만 쓴다.',
      '열람일·접속일은 사용자가 준 값만 쓴다(임의 날짜 금지).',
      '같은 문서를 두 양식으로 낼 때 서로 다른 값을 만들지 않는다.',
    ],
    checks: ['5요소(문서명·연도·소장처·출처·편#순서) 모두 있는가', '인용 원문 대조 통과인가', '미기재 항목을 밝혔는가'],
  },
  {
    id: 'bilingual_edition',
    name: '한영 병기 출판·전시 조판',
    when: '한글·영문을 나란히 놓는 도록·전시 패널·해설판을 조판할 때 — 용어 대조와 조판 규칙까지.',
    inputs: [
      { name: 'doc', required: true, desc: '문서 ID' },
      { name: 'ep', required: false, desc: '편 번호' },
    ],
    chain: [
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '한글 원문·번역 — 병기할 본문' },
      { tool: 'curation_script', args: { name: 'normalize', id: '{{doc}}' }, why: '한자·훈음 표기를 조판 형식으로' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '영문 출처·IIIF 문구' },
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '전시 패널에 쓸 편 제목·소장처' },
      { tool: 'doc_type', args: { query: '{{type}}' }, why: '문서 유형의 영문 대응 표기 후보' },
      { tool: 'curation_script', args: { name: 'export_bundle_check' }, why: '병기 조판물의 언어 혼재·형식 점검' },
    ],
    output: {
      format: 'bilingual-table',
      sections: ['KO', 'EN', '용어 대조표', '조판 규칙', '출처(양어)', '번역 필요 표시'],
    },
    rules: [
      '영문 번역을 지어내지 않는다 — 데이터에 영문이 없으면 "번역 필요"로 표시하고 원문만 둔다.',
      '고유명사는 국어의 로마자 표기법을 따르되, 소장처·기관의 공식 영문명이 확인되지 않으면 한글+괄호 병기로 남긴다.',
      '한 문단에 한글과 영문을 섞지 않는다(언어별 단).',
      '원문(한자)은 번역하지 않고 그대로 둔다.',
    ],
    checks: ['언어별 단이 나뉘었는가', '번역 필요 항목을 밝혔는가', '출처가 두 언어로 있는가'],
  },
  {
    id: 'quiz_worksheet',
    name: '체험·교육용 퀴즈·문항',
    when: '전시 체험·수업·행사에 쓸 4지선다·단답 문항과 정답·해설을 만들 때.',
    inputs: [
      { name: 'ep', required: false, desc: '편 번호' },
      { name: 'query', required: false, desc: '주제·낱말로 문서를 고를 때' },
      { name: 'count', required: false, desc: '문항 수(3~10). 기본 5' },
    ],
    chain: [
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '편의 문서 목록·기획 의도' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '문항의 근거가 되는 원문·번역' },
      { tool: 'curation_lacuna', args: { id: '{{doc}}' }, why: '빈칸 추론 문항의 후보(미확정 표기 필수)' },
      { tool: 'doc_type', args: { query: '{{type}}' }, why: '유형 문항의 정답 근거' },
      { tool: 'curation_quotes', args: { query: '{{keyword}}' }, why: '문장 해석 문항' },
      { tool: 'curation_script', args: { name: 'score', id: '{{doc}}' }, why: '빈칸 문항의 신뢰도 확인' },
    ],
    output: {
      format: 'quiz',
      sections: ['문항(4지선다)', '정답', '해설+근거(문서 ID)', '난이도', '채점표'],
    },
    rules: [
      '정답은 데이터에 있는 사실만 쓴다 — 오답도 데이터와 모순되지 않게 만든다.',
      '빈칸 추론 문항은 "미확정 추정" 표기를 붙이고 정답을 확정처럼 내지 않는다.',
      '문서에 없는 인물·연도를 보기로 만들지 않는다.',
      '해설에는 근거 문서 ID를 적는다.',
    ],
    checks: ['문항 수·정답 수가 같은가', '모든 문항에 근거 문서가 있는가', '빈칸 문항에 미확정 표기가 있는가'],
  },
  {
    id: 'rights_clearance_letter',
    name: '소장처 게재 허락 문의 초안',
    when: '책·도록·전시·웹에 고문서 이미지를 쓰려고 소장처에 게재 허락을 문의할 때 — 메일 초안까지.',
    inputs: [
      { name: 'doc', required: true, desc: '문서 ID' },
      { name: 'use', required: false, desc: '이용 목적(출판·전시·웹·교육). 기본 출판' },
      { name: 'publisher', required: false, desc: '이용 주체(기관·출판사 이름)' },
    ],
    chain: [
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'meta' }, why: '소장처·자료ID·뷰어·IIIF' },
      { tool: 'curation_episode', args: { episode: '{{ep}}' }, why: '소장처 분류(문중·서원·박물관)' },
      { tool: 'curation_script', args: { name: 'provenance', id: '{{doc}}' }, why: '출처·참고문헌·권리 문구' },
      { tool: 'curation_script', args: { name: 'cite', id: '{{doc}}' }, why: '문서 식별 정보(인용 형식)' },
      { tool: 'aks_find', args: { query: '{{collection}}' }, why: '자료관 소장처 주소' },
      { tool: 'aks_manifest', args: { name: '{{collection}}' }, why: '자료관 쪽 문서·페이지 수 확인' },
    ],
    output: {
      format: 'letter',
      sections: ['제목', '본문(문서 식별·이용 목적·이용 범위)', '요청 사항', '회신 요청', '첨부 목록', '발송 전 확인'],
    },
    rules: [
      '허락을 받았다고 쓰지 않는다 — "허락을 요청드립니다"까지만.',
      '수신자 이름·메일을 지어내지 않는다 — 확인되지 않으면 "소장처 담당자"로 두고 확인 필요로 표시.',
      '개인정보(주민번호·휴대전화)를 넣지 않는다.',
      '이용 범위(매체·부수·기간·2차 이용)를 구체적으로 적는다.',
    ],
    checks: ['문서 식별 정보가 정확한가', '이용 범위가 구체적인가', '허락 단정 표현이 없는가'],
  },
  {
    id: 'timeline_chronology',
    name: '연표·사건 편년 재구성',
    when: '한 편·한 인물·한 시대의 문서를 연도·간지와 함께 시간순으로 다시 세울 때.',
    inputs: [
      { name: 'ep', required: false, desc: '편 번호' },
      { name: 'query', required: false, desc: '인물·주제 낱말' },
      { name: 'year_from', required: false, desc: '시작 연도' },
      { name: 'year_to', required: false, desc: '끝 연도' },
    ],
    chain: [
      { tool: 'curation_timeline', args: { year_from: '{{year_from}}', year_to: '{{year_to}}' }, why: '시간순 문서 목록' },
      { tool: 'curation_search', args: { query: '{{query}}' }, why: '인물·주제로 범위 좁히기' },
      { tool: 'curation_item', args: { id: '{{doc}}', part: 'reading' }, why: '각 문서의 날짜·사건 확인' },
      { tool: 'curation_people', args: { query: '{{person}}' }, why: '인물이 적힌 문서 모으기' },
      { tool: 'curation_script', args: { name: 'era_calendar_convert' }, why: '연호·간지 → 서기 변환' },
      { tool: 'curation_script', args: { name: 'multi_doc_cross_check' }, why: '문서 간 연도·인물 교차' },
    ],
    output: {
      format: 'timeline-table',
      sections: ['연표(연도·간지·사건·문서)', '시대 구분', '연도 미상 목록', '확인 불가', '출처'],
    },
    rules: [
      '연도가 없는 문서를 추정해 끼워 넣지 않는다 — "연도 미상"으로 따로 모은다.',
      '간지는 계산값임을 밝히고 음력·윤월은 보정하지 않는다.',
      '문서에 적힌 날짜와 문서 연도가 어긋나면 둘 다 적고 표시한다.',
      '사건 서술은 데이터의 해제·이야기 안에서만 가져온다.',
    ],
    checks: ['모든 행에 문서 ID가 있는가', '연도 오름차순인가', '연도 미상 개수를 밝혔는가'],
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
