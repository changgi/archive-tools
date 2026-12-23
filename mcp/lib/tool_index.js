// tool_index.js — Tool Search 지연 스키마 로딩용 경량 도구 인덱스 (archive-tools MCP)
//   전체 inputSchema 를 처음부터 컨텍스트에 올리지 않고, search_tools(query, category, limit) 메타도구가
//   질문에 맞는 도구 몇 개만 돌려준다. 히트에는 inputSchema 를 싣지 않는다(schema_loaded=false).
//   ci-verify 가 route.js(+harness/register.mjs) 의 server.tool 이름 집합 == TOOL_INDEX 이름 집합을 검사한다.
//   외부 의존 0 · 결정론(같은 질의 → 같은 순위) · 순수 JS.

export const CATEGORIES = ['curation', 'aks', 'harness', 'meta'];

export const TOOL_INDEX = [
  {
    name: 'curation_search', category: 'curation',
    summary: '「고문서 한 장」 큐레이션 데이터셋(200편·문서 726건)에서 낱말·한자·인물·문서유형·연대로 찾는다.',
    keywords: ['고문서', '큐레이션', '검색', '한자', '인물', '문서유형', '연도', '편', '고신', '교지', '홍패', '호구단자', '편지', '유서'],
    args: ['query', 'type', 'person', 'year_from', 'year_to', 'episode', 'scope', 'limit'],
  },
  {
    name: 'curation_item', category: 'curation',
    summary: '큐레이션 문서 한 건의 판독·원문·번역·해제·이야기와 소장처·링크를 전문으로 읽는다.',
    keywords: ['전문', '판독', '번역', '해제', '이야기', '소장처', 'part', 'reading', 'story', 'meta'],
    args: ['id', 'part', 'max_chars'],
  },
  {
    name: 'curation_episode', category: 'curation',
    summary: '한 편의 구성·기획 의도·문서 목록·산출물 링크를 보여 준다.',
    keywords: ['편', '에피소드', '구성', '기획', '목록', '산출물', 'episode'],
    args: ['episode', 'part'],
  },
  {
    name: 'curation_people', category: 'curation',
    summary: '문서에 적힌 인물 258명을 이름으로 찾아 그 사람이 나온 문서와 편을 보여 준다.',
    keywords: ['인물', '사람', '이름', 'people', '이언적', '최진립'],
    args: ['query', 'limit'],
  },
  {
    name: 'curation_timeline', category: 'curation',
    summary: '문서 726건의 연표 — 연도 범위로 그 시대 문서를 시간순으로 본다.',
    keywords: ['연표', '연도', '시간순', '시대', 'timeline', 'year_from', 'year_to'],
    args: ['year_from', 'year_to', 'episode', 'limit'],
  },
  {
    name: 'curation_quotes', category: 'curation',
    summary: '문서 위 문장 763곳을 현대어 풀이와 원문 쌍으로 검색한다(각주·강의·전시 인용).',
    keywords: ['인용', '문장', '현대어', '원문', 'quotes', '각주', '강의'],
    args: ['query', 'limit'],
  },
  {
    name: 'doc_type', category: 'curation',
    summary: '고문서 유형 사전 — 고신·교지·홍패·호구단자·분재기 등의 뜻·읽는 법과 실제 문서 예.',
    keywords: ['유형', '사전', '고신', '교지', '홍패', '백패', '호구단자', '준호구', '명문', '분재기', '완문', '소지', '상량문'],
    args: ['query'],
  },
  {
    name: 'curation_lacuna', category: 'curation',
    summary: '고문서 훼손 빈칸(□)의 추정 후보 — 근거·신뢰도·출처·원문 이미지 주소를 함께 낸다.',
    keywords: ['빈칸', '훼손', '추정', '후보', '신뢰도', 'lacuna', '□', 'partial_clue', '부수', '잔획'],
    args: ['id', 'ids', 'ep', 'text', 'doc_type', 'partial_clue', 'field', 'max_candidates', 'max_docs'],
  },
  {
    name: 'curation_stats', category: 'curation',
    summary: '데이터셋의 규모·분포·연대·판독 한자·검토 현황과 데이터 지문(sha256).',
    keywords: ['통계', '규모', '분포', '지문', 'sha256', '현황', 'stats'],
    args: [],
  },
  {
    name: 'aks_catalog', category: 'aks',
    summary: '한국고문서자료관 소장처 173곳 — 분류·지역·이름으로 소장처 목록을 걸러 본다.',
    keywords: ['소장처', '자료관', '목록', '문중', '서원향교', '사찰', '박물관', 'aks', 'catalog'],
    args: ['group', 'region', 'query', 'limit'],
  },
  {
    name: 'aks_find', category: 'aks',
    summary: '소장처 이름으로 한국고문서자료관 찾기 — 후보와 data_url 을 찾는다.',
    keywords: ['소장처', '이름', '찾기', 'find', 'data_url', '독락당', '동춘당'],
    args: ['query', 'limit'],
  },
  {
    name: 'aks_manifest', category: 'aks',
    summary: '소장처 안의 문서 목록을 실시간으로 읽는다 — 자료ID·문서명·페이지 수·뷰어 링크.',
    keywords: ['문서', '목록', '실시간', '페이지', '뷰어', 'manifest', 'match', '자료ID'],
    args: ['name', 'data_url', 'match', 'limit', 'pages'],
  },
  {
    name: 'health', category: 'meta',
    summary: '서버 상태 — 버전·도구 목록·데이터 지문·프롬프트·리소스·자료관 접속(probe).',
    keywords: ['헬스', '상태', 'health', '버전', 'probe', '점검'],
    args: ['probe'],
  },
  {
    name: 'curation_skill', category: 'harness',
    summary: '과업별 표준 스킬 12종 — 입력·도구 체인·출력 규격·금지 사항을 보여 준다.',
    keywords: ['스킬', '플레이북', 'skill', '체인', '규격'],
    args: ['skill'],
  },
  {
    name: 'curation_script', category: 'harness',
    summary: '결정론 스크립트 8종(normalize·score·cite·provenance·era_calendar_convert·entity_alias_normalize·multi_doc_cross_check·export_bundle_check)을 실행한다.',
    keywords: ['스크립트', 'script', '정규화', '채점', '인용', '출처', 'normalize', 'score', 'cite', 'provenance'],
    args: ['name', 'id', 'text', 'doc_type', 'quotes', 'field', 'ids', 'value', 'near', 'format'],
  },
  {
    name: 'curation_harness', category: 'harness',
    summary: '8단계 전 기능 오케스트레이터 — 단계 강제·3중 게이트·미검토 고지·도구 13종 커버리지.',
    keywords: ['하네스', '오케스트레이션', 'harness', '단계', '게이트', '커버리지', '완주'],
    args: ['doc', 'query', 'ep', 'text', 'skill', 'remote'],
  },
  {
    name: 'search_tools', category: 'meta',
    summary: '도구 전체 스키마를 미리 올리지 않고 질문에 맞는 도구를 찾는다(Tool Search 메타도구).',
    keywords: ['도구', '검색', 'tool search', '메타도구', '인덱스', 'index', '지연', 'lazy', 'search_tools'],
    args: ['query', 'category', 'limit'],
  },
];

const WORD_RE = /[0-9A-Za-z가-힣]+/g;
const tokensOf = (s) => (String(s || '').toLowerCase().match(WORD_RE) || []).filter(Boolean);

function scoreEntry(entry, qs) {
  let score = 0; const hits = [];
  const name = entry.name.toLowerCase();
  const parts = name.split('_').filter(Boolean);
  const kws = (entry.keywords || []).map((k) => String(k).toLowerCase());
  const summary = String(entry.summary || '').toLowerCase();
  const cat = String(entry.category || '').toLowerCase();
  for (const q of qs) {
    let hit = false;
    if (q === name || parts.includes(q)) { score += 5; hit = true; }
    else if (name.includes(q)) { score += 3; hit = true; }
    if (kws.includes(q)) { score += 4; hit = true; }
    else if (kws.some((k) => k.length >= 2 && (k.includes(q) || q.includes(k)))) { score += 2; hit = true; }
    if (summary.includes(q)) { score += 1; hit = true; }
    if (q === cat || (q.length >= 2 && cat.includes(q))) { score += 2; hit = true; }
    if (hit) hits.push(q);
  }
  return { score, hits };
}

/** searchTools(query, { category, limit }) → { query, category, limit, total, matched, hits, schema_loaded:false } */
export function searchTools(query, { category = 'all', limit = 5 } = {}) {
  const lim = Number.isInteger(limit) ? Math.min(20, Math.max(1, limit)) : 5;
  const cat = String(category || 'all').trim().toLowerCase();
  if (cat !== 'all' && !CATEGORIES.includes(cat)) {
    return { error: `category '${category}' 가 인덱스에 없습니다 — 있는 분류: ${CATEGORIES.join(', ')} · all` };
  }
  const pool = TOOL_INDEX.filter((e) => cat === 'all' || e.category === cat);
  const qs = tokensOf(query);
  const scored = [];
  for (const e of pool) {
    if (!qs.length) { scored.push({ e, score: 0, hits: [] }); continue; }
    const { score, hits } = scoreEntry(e, qs);
    if (score > 0) scored.push({ e, score, hits });
  }
  scored.sort((a, b) => b.score - a.score || (a.e.name < b.e.name ? -1 : a.e.name > b.e.name ? 1 : 0));
  const picked = scored.slice(0, lim);
  return {
    query: String(query || ''), category: cat, limit: lim,
    total: TOOL_INDEX.length, matched: scored.length,
    hits: picked.map(({ e, score, hits }) => ({
      name: e.name, category: e.category, summary: e.summary,
      required_args: e.args || [], score: Math.round(score * 100) / 100, matched: hits,
    })),
    schema_loaded: false,
  };
}

/** LLM 이 읽을 짧은 카드 목록 + "고른 도구만 활성화" 안내 */
export function formatSearchResult(query, category = 'all', limit = 5) {
  const r = searchTools(query, { category, limit });
  if (r.error) return `search_tools — ${r.error}`;
  const head = `search_tools('${r.query}'${r.category !== 'all' ? `, category='${r.category}'` : ''}, limit=${r.limit})`;
  if (!r.hits.length) {
    return `${head} — 일치하는 도구가 없습니다(전체 ${r.total}종).\n`
      + '· 낱말을 줄이거나 다른 표현으로 다시 검색하세요(예: 빈칸 · 인물 · 소장처 · 인용).\n'
      + `· 분류로 좁히기: ${CATEGORIES.join(' · ')} — query 없이 category 만 넣어 부르면 그 분류 전체를 보여 줍니다.\n`
      + '· 전체 도구 이름은 health 로 볼 수 있습니다.';
  }
  const lines = [`${head} — ${r.matched}종 중 ${r.hits.length}종 표시(전체 ${r.total}종)`];
  r.hits.forEach((h, i) => {
    lines.push(`${i + 1}. ${h.name} [${h.category}] — ${h.summary}  (인자: ${(h.required_args || []).join(', ') || '없음'})`);
  });
  lines.push('→ 고른 도구만 활성화: 이 도구를 바로 호출하세요. 전체 스키마는 미리 올리지 않습니다(schema_loaded=false).');
  lines.push('※ 대용량 결과는 summary_only=true 로 집계 요약만 받을 수 있습니다(원문 대신 분포·표본).');
  return lines.join('\n');
}

/** 대표 질의 — 테스트·실측용. 같은 질의 → 항상 같은 히트. */
export const SAMPLE_QUERIES = ['빈칸 추정', '인물 찾기', '연표', '소장처 문서 목록', '원문 인용'];
