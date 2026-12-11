// 카카오 i 오픈빌더(OpenBuilder) 스킬 서버 — 「고문서 한 장」 대화형 표면.
//
// 이 파일은 Next.js·HTTP를 모른다. 카카오 payload(JSON) 한 덩어리를 받아
// 스킬 응답(version 2.0 SkillResponse)을 돌려주는 순수 로직만 둔다 —
// app/api/kakao/skill/route.js 가 HTTP·타임아웃·CORS를 맡고, scripts/kakao-selftest.mjs 가 직접 부른다.
//
// 원칙(기존 MCP와 같다)
//  · 읽기 전용 · 무인증 · 개인정보 없음. userRequest.user.id는 받기만 하고 저장·기록하지 않는다.
//  · 데이터에 있는 문자열만 쓴다(판독·번역·해제를 새로 지어내지 않는다).
//  · 빈칸(□) 후보는 언제나 "미확정 가설"이라고 밝힌다. 원문의 □는 건드리지 않는다.
//  · 카카오 제약: 응답 5초 안, 말풍선(outputs) 1~3개, 바로가기(quickReplies) 10개 이하,
//    simpleText 1,000자(500자 넘으면 '전체 보기'), basicCard 제목 50자·설명 230자, 응답 30,720바이트.
import {
  DOCS, EPISODES, DATA, GALLERY, DATASET_SHA256,
  searchDocs, findDoc, docRef, episodeOf, episodeByKey, docsOfEpisode, linksOf,
  glossaryLookup, examplesOfType, peopleSearch, quotesSearch,
} from './core.js';
import { buildCorpus, buildCitationCorpus, buildTermPools, analyzeDocument, lacunaPositions, isLegend, BOXES, imageRefs } from './lacuna.js';

export const SKILL_VERSION = '1.0.0';
const C = DATA.counts;

// ── 카카오 제약 ────────────────────────────────────────────────────────
export const LIMIT = {
  outputs: 3,
  quickReplies: 10,
  text: 1000, // simpleText.text
  textSoft: 500, // 넘으면 카카오톡이 '전체 보기'로 접는다 — 기본은 이 안에서 끝낸다
  title: 50, // basicCard.title
  description: 230, // basicCard.description
  buttonLabel: 14,
  buttonLabelPair: 8, // 가로 2개일 때
  bytes: 30720, // 말풍선 하나의 응답 크기 한도
};

// ── 공개 표면 주소 ─────────────────────────────────────────────────────
export const SITE = {
  hub: 'https://archive-tools-web.archives.ai.kr/presentation/',
  studio: 'https://archive-tools-web.archives.ai.kr/presentation/studio.html',
  exhibit: 'https://archive-tools-web.archives.ai.kr/presentation/exhibit.html',
  gallery3d: 'https://archive-tools-web.archives.ai.kr/presentation/gallery-3d.html',
  lacuna: 'https://archive-tools-web.archives.ai.kr/presentation/lacuna.html',
  mcp: 'https://archive-tools.archives.ai.kr/api/mcp',
  skill: 'https://archive-tools.archives.ai.kr/api/kakao/skill',
  brandImage: 'https://archive-tools-web.archives.ai.kr/og.png',
};

// ── 글자 다듬기 ────────────────────────────────────────────────────────
const str = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const clip = (v, max) => {
  const s = str(v);
  return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)) + '…';
};
const clipKeepLines = (v, max) => {
  const s = String(v == null ? '' : v).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)) + '…';
};
const bytes = (s) => new TextEncoder().encode(String(s)).length;

// ── 응답 조립 ──────────────────────────────────────────────────────────
const simpleText = (text) => ({ simpleText: { text: clipKeepLines(text, LIMIT.text) } });
const quickReply = (label, messageText) => ({
  label: clip(label, LIMIT.buttonLabel),
  action: 'message',
  messageText: str(messageText) || str(label),
});
const button = (label, action, payload) => ({ label: clip(label, LIMIT.buttonLabelPair), action, ...payload });

// 문서 카드 — 원문 이미지(있으면)를 1:1 영역에 원본 비율로 얹는다(fixedRatio: true → 가운데 크롭 없음).
// fixedRatio: true 이면 버튼은 가로 2개까지이고 라벨은 8자 안쪽이어야 한다.
const docCard = ({ title, description, imageUrl, buttons, altText }) => ({
  basicCard: {
    title: clip(title, LIMIT.title),
    description: clipKeepLines(description, LIMIT.description),
    thumbnail: {
      imageUrl: imageUrl || SITE.brandImage,
      ...(altText ? { altText: clip(altText, 50) } : {}),
      fixedRatio: true,
    },
    buttons: (buttons || []).slice(0, 2),
    buttonLayout: 'horizontal',
  },
});

// 안내 카드 — 브랜드 이미지를 2:1로 쓰고 세로 버튼 3개까지.
const guideCard = ({ title, description, buttons }) => ({
  basicCard: {
    title: clip(title, LIMIT.title),
    description: clipKeepLines(description, LIMIT.description),
    thumbnail: { imageUrl: SITE.brandImage, fixedRatio: false },
    buttons: (buttons || []).slice(0, 3),
    buttonLayout: 'vertical',
  },
});

const webButton = (label, url) => ({ label: clip(label, LIMIT.buttonLabel), action: 'webLink', webLinkUrl: url });
const msgButton = (label, messageText) => ({ label: clip(label, LIMIT.buttonLabel), action: 'message', messageText });

// 응답 한 덩어리 — 한도(개수·글자·바이트)를 여기서 한 번만 강제한다.
function response({ outputs, quickReplies, intent = '', elapsedMs = 0 }) {
  const outs = (outputs || []).filter(Boolean).slice(0, LIMIT.outputs);
  if (!outs.length) outs.push(simpleText('무엇을 찾으시는지 한두 낱말로 알려 주세요.'));
  const qr = (quickReplies || []).filter(Boolean).slice(0, LIMIT.quickReplies);
  const body = { version: '2.0', template: { outputs: outs } };
  if (qr.length) body.template.quickReplies = qr;

  // 30,720바이트 한도 — 넘으면 가장 긴 simpleText부터 줄인다(카드 그림·버튼은 건드리지 않는다).
  let guard = 0;
  while (bytes(JSON.stringify(body)) > LIMIT.bytes && guard++ < 24) {
    const long = outs
      .map((o, i) => ({ i, len: o.simpleText ? str(o.simpleText.text).length : 0 }))
      .sort((a, b) => b.len - a.len)[0];
    if (!long || !long.len) break;
    const t = str(outs[long.i].simpleText.text);
    outs[long.i].simpleText.text = t.slice(0, Math.max(0, Math.floor(t.length * 0.7))) + '…';
  }
  return { response: body, intent, elapsedMs };
}

export function healthResponse({ now = new Date() } = {}) {
  return {
    ok: true,
    service: 'archive-tools-kakao-skill',
    skillVersion: SKILL_VERSION,
    protocol: 'Kakao i OpenBuilder Skill v2.0',
    dataset: {
      episodes: C.episodes,
      docs: C.docs,
      preSeries: { episodes: C.episodes_pre_series, docs: C.docs_pre_series },
      collections: C.collections,
      span: C.span,
      quotes: C.quotes_series,
      people: C.people,
      sha256: DATASET_SHA256,
    },
    endpoints: { skill: { method: 'POST', url: SITE.skill }, health: { method: 'GET', url: SITE.skill }, mcp: SITE.mcp },
    intents: ['search', 'lacuna', 'glossary', 'today', 'help'],
    limits: LIMIT,
    now: now.toISOString(),
  };
}

// ── 빈칸(□) 색인 — 처음 부를 때 한 번만 만든다(콜드 스타트 포함 0.3초 안쪽) ──
let _idx = null;
function index() {
  if (!_idx) {
    _idx = {
      corpus: buildCorpus(DOCS, docRef),
      cites: buildCitationCorpus(),
      pools: buildTermPools(DOCS, docRef, EPISODES),
      bySlug: new Map(EPISODES.map((e) => [e.ep, e.iiif || ''])),
    };
  }
  return _idx;
}
const iiifOf = (d) => (d && d.ep ? index().bySlug.get(d.ep) || '' : '');

// □가 있는 문서 목록(해설·범례 문구 속 기호는 빼고 센다) — '빈칸 추정 예시'가 늘 같은 문서를 고르도록 고정.
let _boxes = null;
function boxesIndex() {
  if (_boxes) return _boxes;
  const rows = [];
  let slots = 0;
  let docsAll = 0;
  for (const d of DOCS) {
    let n = 0;
    for (const f of ['original', 'read']) {
      const t = d[f] || '';
      if (!t || !/[□▢]/.test(t)) continue;
      for (const p of lacunaPositions(t, BOXES)) {
        if (isLegend(t, p)) continue;
        n += 1;
      }
    }
    if (n) {
      rows.push({ doc: d, slots: n });
      slots += n;
      docsAll += 1;
    }
  }
  _boxes = { rows, slots, docs: docsAll };
  return _boxes;
}

// 예시 문서 — 사이트(체험실) 대표 사례를 먼저 쓴다. 그게 없으면 후보가 뚜렷한 문서를 고정 규칙으로 고른다.
const SHOWCASE = ['EP.145#1', 'EP.132#1', 'EP.39#1'];
// 5초 한도 대비 예산 초과 — 계산을 더 밀지 않고 안내문으로 끝낸다(카카오 오류 말풍선 방지).
const overBudget = (deadline) => !!deadline && Date.now() > deadline;
const timeoutAnswer = () => ({
  response: {
    version: '2.0',
    template: {
      outputs: [simpleText('첫 질문이라 준비가 조금 걸립니다. 같은 말을 한 번 더 보내 주시면 바로 답합니다.')],
      quickReplies: [QUICK.today, QUICK.help],
    },
  },
  intent: 'timeout',
});
let _example = null;
function exampleLacunaDoc(deadline) {
  if (_example) return _example;
  for (const key of SHOWCASE) {
    if (overBudget(deadline)) return null;
    const i = findDoc(key);
    if (i == null) continue;
    const d = DOCS[i];
    const items = analyzeDocument({ doc: d, key, field: 'original', corpus: index().corpus, cites: index().cites, iiif: iiifOf(d), pools: index().pools, maxScan: 3 });
    if (items.some((it) => !it.legend && (it.candidates[0] || {}).confidence === '높음')) {
      _example = d;
      return _example;
    }
  }
  const scored = [];
  for (const row of boxesIndex().rows.slice(0, 120)) {
    if (overBudget(deadline)) break;
    const d = row.doc;
    const key = docRef(d);
    const items = analyzeDocument({ doc: d, key, field: 'original', corpus: index().corpus, cites: index().cites, iiif: iiifOf(d), pools: index().pools, maxScan: 4 });
    const high = items.filter((it) => !it.legend && (it.candidates[0] || {}).confidence === '높음').length;
    if (high) scored.push({ d, high, slots: row.slots });
  }
  scored.sort((a, b) => b.high - a.high || a.slots - b.slots || String(a.d.id).localeCompare(String(b.d.id)));
  _example = scored.length ? scored[0].d : (boxesIndex().rows[0] || {}).doc || null;
  return _example;
}

// ── 문서 카드·문장 ─────────────────────────────────────────────────────
function placeOf(d) {
  const ep = episodeOf(d);
  const parts = [];
  if (ep && ep.collection) parts.push(ep.collection);
  if (ep && ep.region) parts.push(ep.region);
  return parts.join(' · ') || '한국고문서자료관(한국학중앙연구원) 수집 자료';
}
const docImage = (d) => {
  const ep = episodeOf(d);
  if (!ep || !ep.iiif) return SITE.brandImage;
  const refs = imageRefs(d, ep.iiif);
  return refs.image || refs.canvas || SITE.brandImage;
};
const docLine = (d) => `[${docRef(d)}] ${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${clip(d.title, 60)}`;

function docCardOf(d, { title, description } = {}) {
  const links = linksOf(d);
  return docCard({
    title: title || `${d.title}`,
    description: description || `${d.year || '연도 미상'} · ${d.type || '유형 미상'} · ${placeOf(d)}\n${clip(d.summary || d.note || '', 150)}`,
    imageUrl: docImage(d),
    altText: `고문서 원문 ${docRef(d)} ${clip(d.title, 30)}`,
    buttons: [
      button('전시 보기', 'webLink', { webLinkUrl: links.exhibit }),
      button('빈칸 추정', 'message', { messageText: `${docRef(d)} 빈칸 추정` }),
    ],
  });
}

// ── 빈칸 추정 — 한 문서의 후보를 카톡 말풍선 크기로 줄여 쓴다 ──
function lacunaReport(d, deadline) {
  const key = docRef(d);
  const fields = ['original', 'read'];
  let field = 'original';
  let items = [];
  for (const f of fields) {
    if (overBudget(deadline)) return { text: '', slots: 0, high: 0, timeout: true };
    const all = analyzeDocument({ doc: d, key, field: f, corpus: index().corpus, cites: index().cites, iiif: iiifOf(d), pools: index().pools });
    const real = all.filter((it) => !it.legend);
    if (real.length) {
      field = f;
      items = real;
      break;
    }
  }
  if (!items.length) {
    return {
      text: `[${key}] ${clip(d.title, 46)}\n이 문서의 원문·판독문에는 □(빈칸)가 없습니다.\n다른 문서로 보시려면 '빈칸 추정 예시'를 눌러 주세요.`,
      slots: 0,
      high: 0,
    };
  }
  const rows = [`[${key}] ${clip(d.title, 44)}`, `${d.year || '연도 미상'} · ${d.type || '유형 미상'} · 빈칸 ${items.length}자리${field === 'read' ? '(판독문)' : ''}`];
  let high = 0;
  items.slice(0, 2).forEach((it, n) => {
    const head = `${n + 1}) ${it.line}번째 줄 ${it.col}번째 글자부터 ${it.run}자 — ${clip(it.snippet, 46)}`;
    rows.push(head);
    const best = it.candidates[0];
    if (best) {
      if (best.confidence === '높음') high += 1;
      const basis = best.rules && best.rules[0] ? ` · ${clip(best.rules[0].basis || best.rules[0].id || '', 52)}` : '';
      rows.push(`   후보 ${best.text} (${best.confidence} ${Number(best.score).toFixed(2)})${basis}`);
      const alt = it.candidates[1];
      if (alt) rows.push(`   대안 ${alt.text} (${alt.confidence} ${Number(alt.score).toFixed(2)})`);
    } else {
      const why = it.unresolved_reason ? String(it.unresolved_reason.label || '').split(' — ')[0] : '근거 없음';
      rows.push(`   후보 없음 — ${why} · 사람이 원문을 봐야 합니다`);
    }
  });
  if (items.length > 2) rows.push(`…남은 ${items.length - 2}자리는 웹에서 근거와 함께 보실 수 있습니다.`);
  rows.push('※ 원문의 □는 그대로 두었습니다. 후보는 미확정 가설이니 인용·전시 전에 원문 이미지를 확인해 주세요.');
  return { text: rows.join('\n'), slots: items.length, high };
}

function lacunaCard(d, { slots, high, imageUrl } = {}) {
  const ep = episodeOf(d);
  const refs = ep && ep.iiif ? imageRefs(d, ep.iiif) : null;
  const original = imageUrl || (refs && refs.canvas) || SITE.brandImage;
  return docCard({
    title: `빈칸 추정 — ${clip(d.title, 34)}`,
    description: `${docRef(d)} · 빈칸 ${slots || 0}자리 · 신뢰도 높음 ${high || 0}건\n원문 □는 고치지 않고 후보만 붙였습니다(미확정 가설).`.slice(0, 230),
    imageUrl: original,
    altText: `고문서 원문 ${docRef(d)}`,
    buttons: [button('원문 이미지', 'webLink', { webLinkUrl: original }), button('다른 예시', 'message', { messageText: '빈칸 추정 예시' })],
  });
}

// ── 오늘의 고문서 — 한국 날짜로 고정(같은 날 = 같은 문서) ──────────────────
const seriesDocs = () => DOCS.filter((d) => d.ep && d.year && (d.summary || d.note) && docImageOf(d));
const docImageOf = (d) => (episodeOf(d) && episodeOf(d).iiif ? imageRefs(d, episodeOf(d).iiif).image || '' : '');
function todayDoc(now) {
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  const key = kst.toISOString().slice(0, 10);
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 1_000_003;
  const pool = seriesDocs();
  return { doc: pool[h % pool.length], date: key };
}

// ── 발화 해석 ──────────────────────────────────────────────────────────
// 조사·서술어 꼬리를 떼어 낱말만 남긴다("고신이 뭐야" → "고신", "홍패 찾아줘" → "홍패").
const TAIL = /(이|가|은|는|을|를|에|의|도|와|과|로|으로)?\s*(뭐야|뭐에요|뭐예요|무엇인가요|무엇입니까|인가요|이란|란|이란\?|알려줘|알려줘요|알려주세요|찾아줘|찾아줘요|찾아주세요|검색해줘|검색|보여줘|보여주세요|설명해줘|설명해주세요|궁금해|궁금합니다|좀|해줘|해주세요|주세요)\s*[?!.~]*$/;
function trimTail(s) {
  let t = str(s);
  for (let i = 0; i < 2; i += 1) {
    const n = t.replace(TAIL, '').trim();
    if (n === t) break;
    t = n;
  }
  return t.replace(/[?!.~]+$/, '').trim();
}

const RE_LACUNA = /빈\s*칸|빈자리|빈\s*자리|□|▢|훼손|복원|추정|가려|지워|판독\s*안|못\s*읽/;
const RE_GLOSSARY = /용어|뜻|의미|사전|서식|해설|설명|무슨\s*문서|어떤\s*문서|란\b|이란/;
const RE_HELP = /^(도움말|도움|사용법|메뉴|시작|안녕|안녕하세요|하이|help|hello|hi|뭐\s*할\s*수\s*있.*|무엇을\s*할\s*수\s*있.*|기능.*|소개.*)$/i;
const RE_TODAY = /오늘의?\s*고문서|오늘|추천|랜덤|아무거나/;
const RE_STUDIO = /체험실|체험관|스튜디오|3d|전시관|전시|갤러리|웹|사이트|링크|바로\s*가/;
const RE_STATS = /통계|규모|몇\s*건|몇\s*편|얼마나|데이터/;

// 이 코퍼스에 없는 대표 사료 — "없다"고만 하면 고장으로 보인다. 무엇을 담고 있는지 밝힌다.
const OUT_OF_SCOPE = [
  ['승정원일기', '승정원일기는'],
  ['조선왕조실록', '조선왕조실록은'],
  ['실록', '조선왕조실록은'],
  ['일성록', '일성록은'],
  ['비변사등록', '비변사등록은'],
];

// 문서·편 참조 — "EP.17#3" · "17편 3번" · "EP.17-3" · "17편" · 폴더 이름 · 자료ID
const RE_EP_ORD = [
  /(?:EP\.?\s*)?(\d{1,3})\s*편\s*(\d{1,2})\s*번/i,
  /(?:EP\.?\s*)?(\d{1,3})\s*#\s*(\d{1,2})/i,
  /EP\.?\s*(\d{1,3})\s*-\s*(\d{1,2})/i,
];
const RE_EP_ONLY = /(?:EP\.?\s*)?(\d{1,3})\s*편/i;
const RE_SLUG = /\b([a-z][a-z0-9]*(?:-[a-z0-9]+){1,4})\b/;
const RE_ANY_REF = /#|\d{1,3}\s*편|EP\.?\s*\d/i;

// 발화·파라미터에서 문서 또는 편을 찾는다(둘 중 하나만 돌려준다).
function resolveTarget({ text = '', params = {} } = {}) {
  const direct = str(params.doc || params.id || params.item || '');
  if (direct) {
    const i = findDoc(direct);
    if (i != null) return { doc: DOCS[i], ep: null };
  }
  const body = String(text);
  for (const re of RE_EP_ORD) {
    const m = body.match(re);
    if (!m) continue;
    const i = findDoc(`${m[1]}#${m[2]}`);
    if (i != null) return { doc: DOCS[i], ep: null };
    const ep = episodeByKey(m[1]);
    return { doc: null, ep };
  }
  const epm = body.match(RE_EP_ONLY);
  if (epm) {
    const ep = episodeByKey(epm[1]);
    if (ep) return { doc: null, ep };
  }
  const slug = body.match(RE_SLUG);
  if (slug) {
    const i = findDoc(slug[1]);
    if (i != null) return { doc: DOCS[i], ep: null };
  }
  const bare = findDoc(body.trim());
  if (bare != null) return { doc: DOCS[bare], ep: null };
  return { doc: null, ep: null };
}

const QUICK = {
  lacunaExample: quickReply('빈칸 추정 예시', '빈칸 추정 예시'),
  today: quickReply('오늘의 고문서', '오늘의 고문서'),
  help: quickReply('도움말', '도움말'),
  studio: quickReply('웹 체험실 열기', '웹 체험실'),
  marriage: quickReply('혼인 납폐서', '혼인 납폐서'),
  gosin: quickReply('고신이 뭐야', '고신이 뭐야'),
  people: quickReply('이언적 문서', '이언적'),
};

const commonQuick = (skip = []) => [QUICK.lacunaExample, QUICK.today, QUICK.marriage, QUICK.gosin, QUICK.studio, QUICK.help]
  .filter((q) => !skip.includes(q.label));

// ── 의도별 응답 ────────────────────────────────────────────────────────
function helpAnswer({ now }) {
  const text = [
    '「고문서 한 장」 도움말',
    `${C.episodes}편 · 고문서 ${C.docs}건(한국고문서자료관 소장)을 원문 판독·번역과 함께 읽는 챗봇입니다.`,
    '',
    '이렇게 물어보세요',
    '· 낱말·유형 찾기 — "홍패", "분재기", "노비", "1650년 문서"',
    '· 인물로 찾기 — "이언적"',
    '· 빈칸 추정 — "EP.145#1 빈칸 추정" (훼손된 □ 자리의 후보와 근거)',
    '· 용어 풀이 — "고신이 뭐야", "차첩 뜻"',
    `· 오늘의 고문서 — 그날의 문서 한 건`,
    '',
    '빈칸 추정은 미확정 가설입니다 — 원문 이미지를 함께 보여 드립니다.',
  ].join('\n');
  const card = guideCard({
    title: '고문서 한 장 · 도움말',
    description: `조선시대 고문서 ${C.docs}건을 판독·번역·해제와 함께 읽고, 훼손된 빈칸(□)의 후보까지 확인합니다. 낱말·인물·문서유형으로 찾아보세요.`,
    buttons: [
      webButton('1분 체험실', SITE.studio),
      webButton('전시관 열기', SITE.exhibit),
      msgButton('빈칸 추정 예시', '빈칸 추정 예시'),
    ],
  });
  void now;
  return response({ outputs: [card, simpleText(text)], quickReplies: commonQuick(['도움말']), intent: 'help' });
}

function studioAnswer() {
  return response({
    outputs: [guideCard({
      title: '고문서 한 장 · 웹 체험실',
      description: '브라우저에서 원문·판독·번역·빈칸 근거를 나란히 보고, 수업 활동지와 카드뉴스까지 내려받을 수 있습니다.',
      buttons: [webButton('1분 체험실', SITE.studio), webButton('전시관', SITE.exhibit), webButton('3D 전시관', SITE.gallery3d)],
    })],
    quickReplies: commonQuick(['웹 체험실 열기']),
    intent: 'studio',
  });
}

function todayAnswer({ now }) {
  const { doc: d } = todayDoc(now);
  if (!d) return helpAnswer({ now });
  const card = docCardOf(d, {
    title: `오늘의 고문서 — ${d.year || '연도 미상'} ${d.type || ''}`.trim(),
    description: `${docRef(d)} · ${placeOf(d)}\n${clip(d.summary || d.note || d.title, 150)}`,
  });
  return response({
    outputs: [card, simpleText(docLine(d) + (d.translation ? `\n${clip(d.translation, 160)}` : ''))],
    quickReplies: commonQuick(['오늘의 고문서']),
    intent: 'today',
  });
}

function glossaryAnswer(query) {
  const g = glossaryLookup(query);
  if (!g) return null;
  const rows = [`■ ${g.term}`, clip(g.meaning || (g.read_guide ? '' : '사전에 뜻이 적혀 있지 않습니다.'), 180)];
  const guide = g.read_guide || (g.match === 'guide' ? g.meaning : '');
  if (guide) rows.push('', `읽는 법: ${clip(guide, 220)}`);
  const ex = examplesOfType(g.term, 2);
  if (ex.length) {
    rows.push('', '데이터셋의 실제 문서');
    for (const d of ex) rows.push(`· ${docLine(d)}`);
  }
  rows.push('', g.match === 'exact' ? '다른 용어도 물어보세요.' : '물어보신 말과 가장 가까운 용어를 보여 드립니다.');
  return response({
    outputs: [simpleText(rows.join('\n')), ex.length ? docCardOf(ex[0]) : null],
    quickReplies: commonQuick(),
    intent: 'glossary',
  });
}

function lacunaAnswer({ target = {}, text, params, deadline }) {
  if (overBudget(deadline)) return timeoutAnswer();
  const { doc, ep } = target;
  // 1) 문서를 특정했다 — 그 문서의 빈칸 후보
  if (doc) {
    const r = lacunaReport(doc, deadline);
    if (r.timeout) return timeoutAnswer();
    return response({
      outputs: [lacunaCard(doc, r), simpleText(r.text)],
      quickReplies: commonQuick(),
      intent: 'lacuna',
    });
  }
  // 2) 편만 특정했다 — 그 편에서 □가 있는 문서의 후보(없으면 그렇다고 말한다)
  if (ep) {
    const docs = docsOfEpisode(ep);
    for (const d of docs) {
      if (overBudget(deadline)) return timeoutAnswer();
      const r = lacunaReport(d, deadline);
      if (r.timeout) return timeoutAnswer();
      if (r.slots > 0) {
        const others = docs.map((x) => lacunaReport(x, deadline)).filter((x) => x.slots > 0).length;
        return response({
          outputs: [lacunaCard(d, r), simpleText(`${r.text}\n\n${ep.ep} 문서 ${ep.docs}건 가운데 빈칸이 있는 문서는 ${others}건입니다. 문서 번호를 붙이면 그 문서만 봅니다(예: "${docRef(d)} 빈칸 추정").`)],
          quickReplies: commonQuick(),
          intent: 'lacuna',
        });
      }
    }
    return response({
      outputs: [simpleText(`[${ep.ep}] ${clip(ep.title, 40)}\n이 편 문서 ${ep.docs}건에는 □(빈칸)가 없습니다.\n다른 편이나 '빈칸 추정 예시'로 보실 수 있습니다.`)],
      quickReplies: commonQuick(['빈칸 추정 예시']),
      intent: 'lacuna',
    });
  }

  // 3) 문서 없이 □가 든 한문을 직접 준 경우(짧게) — id 없이 text만
  const raw = str(params.text || '');
  const hanjaOnly = /^[\u3400-\u9FFF\uF900-\uFAFF□▢\s·.,:;!?()（）「」『』]+$/.test(raw);
  if (raw && hanjaOnly && raw.includes('□') && raw.length <= 120) {
    const items = analyzeDocument({ doc: { ep: 'TEXT', o: 1, title: '직접 입력한 한문', type: '', year: null, read: '', original: raw, viewer: '', img: '' }, key: '직접 입력', field: 'original', corpus: index().corpus, cites: index().cites, iiif: '', pools: index().pools });
    const real = items.filter((it) => !it.legend);
    const rows = [`[직접 입력] ${clip(raw, 60)}`, `빈칸 ${real.length}자리`];
    real.slice(0, 2).forEach((it, n) => {
      const best = it.candidates[0];
      rows.push(`${n + 1}) ${clip(it.snippet, 46)}`);
      rows.push(best ? `   후보 ${best.text} (${best.confidence} ${Number(best.score).toFixed(2)})` : '   후보 없음 — 원문 이미지를 보고 판독해야 합니다');
    });
    rows.push('※ 미확정 가설입니다. 원문 □는 그대로 두었습니다.');
    return response({
      outputs: [simpleText(rows.join('\n'))],
      quickReplies: commonQuick(),
      intent: 'lacuna',
    });
  }
  // 4) 예시 문서 — 후보가 뚜렷한 문서 하나
  const pick = exampleLacunaDoc(deadline);
  if (overBudget(deadline)) return timeoutAnswer();
  if (!pick) {
    return response({
      outputs: [simpleText('빈칸(□)이 있는 문서를 찾지 못했습니다. "EP.145#1 빈칸 추정"처럼 문서 번호와 함께 물어봐 주세요.')],
      quickReplies: commonQuick(['빈칸 추정 예시']),
      intent: 'lacuna',
    });
  }
  const r = lacunaReport(pick, deadline);
  if (r.timeout) return timeoutAnswer();
  const ov = boxesIndex();
  return response({
    outputs: [
      lacunaCard(pick, r),
      simpleText(`${r.text}\n\n코퍼스 ${C.docs}건 가운데 ${ov.docs}건에 빈칸이 ${ov.slots}자리 있습니다. 문서 번호를 붙여 물으면 그 문서만 봅니다(예: "EP.145#1 빈칸 추정").`),
    ],
    quickReplies: commonQuick(['빈칸 추정 예시']),
    intent: 'lacuna',
  });
}

function statsAnswer() {
  const ov = boxesIndex();
  const rows = [
    '「고문서 한 장」 규모',
    `· 편 ${C.episodes}편 · 문서 ${C.docs}건 · 소장처 ${C.collections}곳`,
    `· 연대 ${C.span[0]}–${C.span[1]}년 · 판독 한자 ${C.hanja.toLocaleString('en-US')}자 · 인물 ${C.people}명`,
    `· 원문 인용 ${C.quotes_series}곳 · 문서 유형 ${C.types}가지`,
    `· 빈칸(□)이 있는 문서 ${ov.docs}건 · ${ov.slots}자리`,
    `· 데이터 지문 ${DATASET_SHA256.slice(0, 16)}…`,
    '',
    '출처: 한국학중앙연구원 한국고문서자료관',
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: commonQuick(),
    intent: 'stats',
  });
}

// 연도로 물었을 때 — 그 해에 적힌 문서를 보여 주고, 없으면 가장 가까운 해를 밝힌다(지어내지 않는다).
function yearAnswer(year) {
  const r = searchDocs({ yearFrom: year, yearTo: year, limit: 5 });
  if (r.hits.length) {
    const docs = r.hits.map((i) => DOCS[i]);
    const rows = [r.total === docs.length ? `${year}년에 적힌 문서 ${r.total}건` : `${year}년에 적힌 문서 ${r.total}건 가운데 ${docs.length}건`];
    docs.forEach((d, n) => rows.push(`${n + 1}. ${docLine(d)}`));
    if (docs.length > 1) rows.push(`문서 하나를 보시려면 "${docRef(docs[1])}"처럼 물어보세요.`);
    return response({
      outputs: [docCardOf(docs[0]), simpleText(rows.join('\n'))],
      quickReplies: [quickReply(`${docRef(docs[1] || docs[0])} 보기`, `${docRef(docs[1] || docs[0])}`), QUICK.lacunaExample, QUICK.today, QUICK.help],
      intent: 'year',
    });
  }
  const withYear = DOCS.filter((d) => d.ep && d.year);
  const below = withYear.filter((d) => d.year < year).reduce((a, d) => (d.year > a ? d.year : a), C.span[0]);
  const above = withYear.filter((d) => d.year > year).reduce((a, d) => (d.year < a ? d.year : a), C.span[1]);
  const near = [below, above].filter((y) => y && y !== year);
  const rows = [`${year}년에 적힌 문서는 「고문서 한 장」 ${C.docs}건에 없습니다.`, `가장 가까운 해: ${near.map((y) => `${y}년`).join(' · ')}`];
  for (const y of near) {
    const rr = searchDocs({ yearFrom: y, yearTo: y, limit: 2 });
    rows.push(`· ${y}년 ${rr.total}건` + rr.hits.map((i) => ` — [${docRef(DOCS[i])}] ${clip(DOCS[i].title, 40)}`).join(''));
  }
  rows.push('', `연대 범위는 ${C.span[0]}–${C.span[1]}년입니다. 다른 해로 다시 물어보시거나 "오늘의 고문서"를 눌러 보세요.`);
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: commonQuick(),
    intent: 'year',
  });
}

// 편 하나를 물었을 때(예: "17편") — 구성·소장처·문서 목록.
function episodeAnswer(ep) {
  const docs = docsOfEpisode(ep);
  const first = docs.find((d) => d.summary || d.note) || docs[0];
  const rows = [`[${ep.ep}] ${clip(ep.title, 50)}`, `소장처: ${placeOf(first)}`];
  const years = (ep.years || []).filter(Boolean);
  rows.push(`문서 ${ep.docs}건${years.length ? ` · ${years[0]}–${years[years.length - 1]}년` : ''}`);
  if (ep.purpose) rows.push('', clip(ep.purpose, 220));
  rows.push('', '문서 목록');
  for (const d of docs.slice(0, 5)) rows.push(`· ${docLine(d)}`);
  if (docs.length > 5) rows.push(`…외 ${docs.length - 5}건`);
  rows.push('', `문서 하나를 보시려면 "${docRef(first)}"처럼 번호를 붙여 물어보세요.`);
  const epCard = first ? docCard({
    title: `${ep.ep} — ${clip(ep.title, 34)}`,
    description: `${placeOf(first)} · 문서 ${ep.docs}건${years.length ? ` · ${years[0]}–${years[years.length - 1]}년` : ''}\n${clip(ep.message || ep.purpose || '', 120)}`,
    imageUrl: docImage(first),
    altText: `고문서 원문 ${docRef(first)}`,
    buttons: [button('전시 보기', 'webLink', { webLinkUrl: `${GALLERY}/${ep.slug}/exhibit.html` }), button('빈칸 추정', 'message', { messageText: `${ep.ep} 빈칸 추정` })],
  }) : null;
  return response({
    outputs: [epCard, simpleText(rows.join('\n'))],
    quickReplies: [quickReply('이 편 빈칸 추정', `${ep.ep} 빈칸 추정`), QUICK.today, QUICK.lacunaExample, QUICK.help],
    intent: 'episode',
  });
}

// 문서 하나를 콕 집어 물었을 때(EP.17#3 · 자료ID) — 전문 카드와 짧은 발췌.
function docAnswer(d) {
  const rows = [docLine(d), `소장처: ${placeOf(d)}`];
  if (d.persons && d.persons.length) rows.push(`인물: ${d.persons.join(', ')}`);
  if (d.summary) rows.push('', clip(d.summary, 200));
  if (d.translation) rows.push('', `번역: ${clip(d.translation, 220)}`);
  rows.push('', d.review ? '사람이 원본과 대조한 문서입니다.' : '사람 대조 전 초안입니다 — 인용 전에 원문을 확인해 주세요.');
  return response({
    outputs: [docCardOf(d), simpleText(rows.join('\n'))],
    quickReplies: [quickReply('빈칸 추정', `${docRef(d)} 빈칸 추정`), QUICK.today, QUICK.studio, QUICK.help],
    intent: 'doc',
  });
}

function searchAnswer(query, { scope = 'series' } = {}) {
  const q = trimTail(query);
  const r = searchDocs({ query: q, scope, limit: 3 });
  if (!r.hits.length) return noResultAnswer(q);
  const docs = r.hits.map((i) => DOCS[i]);
  const first = docs[0];
  const rows = [`'${clip(q, 24)}' ${r.total}건 가운데 ${docs.length}건`];
  docs.forEach((d, n) => rows.push(`${n + 1}. ${docLine(d)}`));
  if (docs.length > 1) rows.push(`아래로 더 물으시면 그 문서를 자세히 보여 드립니다(예: "${docRef(docs[1])}").`);
  rows.push('원문 판독·번역은 카드의 「전시 보기」에서 보실 수 있습니다.');
  return response({
    outputs: [docCardOf(first), simpleText(rows.join('\n'))],
    quickReplies: [
      quickReply(`${docRef(docs[1] || first)} 보기`, `${docRef(docs[1] || first)}`),
      QUICK.lacunaExample, QUICK.today, QUICK.gosin, QUICK.help,
    ],
    intent: 'search',
  });
}

function noResultAnswer(query) {
  const q = str(query);
  const out = OUT_OF_SCOPE.find(([k]) => q.includes(k));
  const rows = [`'${clip(q, 24)}'에 맞는 문서가 이 코퍼스에 없습니다.`];
  if (out) {
    rows.push(`${out[1]} 국사편찬위원회 쪽 자료라 「고문서 한 장」 ${C.docs}건에는 들어 있지 않습니다.`);
  }
  rows.push('', '이 코퍼스가 담고 있는 것');
  rows.push('· 고신·교지·홍패·백패·호구단자·분재기·명문·소지·차첩·상량문·편지 같은 조선시대 고문서');
  rows.push('· 1403–2000년 · 소장처 131곳 · 인물 258명');
  rows.push('', '이렇게 다시 물어보세요');
  rows.push('· 유형으로 — "홍패", "분재기"');
  rows.push('· 인물로 — "이언적"');
  rows.push('· 뜻이 낯설면 — "고신이 뭐야"');
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: commonQuick(),
    intent: 'empty',
  });
}

// ── 입구 ───────────────────────────────────────────────────────────────
// 카카오 payload → 응답. 실패해도 카카오가 오류 말풍선을 띄우지 않도록 항상 유효한 응답을 돌려준다.
export function routeKakao(payload = {}, { now = new Date(), budgetMs = 0 } = {}) {
  const t0 = Date.now();
  const deadline = budgetMs ? t0 + budgetMs : 0;
  const userRequest = payload.userRequest || {};
  const action = payload.action || {};
  const params = { ...(action.params || {}), ...(action.clientExtra || {}), ...(userRequest.clientExtra || {}) };
  const said = str(userRequest.utterance || payload.utterance || payload.query || '');
  const intentName = str((payload.intent || {}).name || (userRequest.block || {}).name || '');

  // 사용자 키는 받기만 한다(개인화·저장 없음 — 응답에도 남기지 않는다).
  void (userRequest.user || {}).id;

  const query = str(params.query || params.keyword || params.q || params.search || '');
  const docParam = str(params.doc || params.id || params.item || '');
  const field = str(params.field || '');
  const text = `${said} ${query} ${intentName}`.trim();

  const run = (fn) => {
    const out = fn();
    out.elapsedMs = Date.now() - t0;
    return out;
  };

  try {
    const wantsLacuna = RE_LACUNA.test(text) || !!docParam || !!field;
    const hasRef = !!docParam || RE_ANY_REF.test(said) || RE_ANY_REF.test(query);
    if (hasRef) {
      const target = resolveTarget({ text: `${query} ${said}`, params });
      if (target.doc || target.ep) {
        if (wantsLacuna) return run(() => lacunaAnswer({ target, text, params, deadline }));
        if (target.doc) return run(() => docAnswer(target.doc));
        return run(() => episodeAnswer(target.ep));
      }
    }
    if (wantsLacuna) return run(() => lacunaAnswer({ target: {}, text, params, deadline }));
    if (RE_HELP.test(said) || RE_HELP.test(query)) return run(() => helpAnswer({ now }));
    if (RE_TODAY.test(text) && !RE_LACUNA.test(text)) return run(() => todayAnswer({ now }));
    if (RE_STATS.test(text)) return run(() => statsAnswer());
    if (RE_STUDIO.test(text) && said.length <= 20) return run(() => studioAnswer());

    const yearHit = `${said} ${query}`.match(/(1[0-9]{3}|20[0-9]{2})\s*년/);
    if (yearHit && !glossaryLookup(trimTail(query || said))) return run(() => yearAnswer(Number(yearHit[1])));

    const term = trimTail(query || said);
    if (term) {
      const exact = glossaryLookup(term); // 정확히 같은 용어면 사전이 먼저다(뜻 + 실제 문서 예)
      if (exact && exact.match === 'exact') return run(() => glossaryAnswer(term));
      if (RE_GLOSSARY.test(`${said} ${query}`)) {
        const g = glossaryAnswer(term);
        if (g) return run(() => g);
      }
      const found = searchDocs({ query: term, scope: 'series', limit: 1 });
      if (!found.hits.length) {
        const g = glossaryAnswer(term); // 문서가 없으면 용어로 한 번 더 본다
        if (g) return run(() => g);
      }
      const answer = searchAnswer(term);
      if (answer.intent !== 'empty') return run(() => answer);
      // 정식 편에 없으면 번호 전 기획 예시까지 넓혀 본다(숨기지 않고 알린다)
      const wide = searchDocs({ query: term, scope: 'all', limit: 1 });
      if (wide.hits.length) {
        const w = searchAnswer(term, { scope: 'all' });
        w.response.template.outputs.push(simpleText('정식 200편이 아니라 번호 전 기획 예시에서 찾은 결과입니다.'));
        return run(() => w);
      }
      return run(() => answer);
    }
    return run(() => helpAnswer({ now }));
  } catch (e) {
    // 엔진·데이터 오류 — 카카오에는 정상 200으로 안내문을 준다(오류 말풍선 대신).
    return {
      response: {
        version: '2.0',
        template: {
          outputs: [simpleText('지금 답을 만들지 못했습니다. 잠시 뒤 다시 물어봐 주세요.\n웹 체험실에서는 바로 보실 수 있습니다: ' + SITE.studio)],
          quickReplies: [QUICK.help, QUICK.today],
        },
      },
      intent: 'error',
      elapsedMs: Date.now() - t0,
      error: e && e.message ? String(e.message).slice(0, 200) : 'unknown',
    };
  }
}

// 테스트·문서용 — 이 스킬이 알아듣는 말
export const EXAMPLES = {
  search: ['홍패', '분재기', '노비', '이언적', '1650년 문서', '혼인 납폐서'],
  lacuna: ['빈칸 추정 예시', 'EP.145#1 빈칸 추정', '17편 3번 빈칸'],
  glossary: ['고신이 뭐야', '차첩 뜻', '납폐서'],
  today: ['오늘의 고문서'],
  help: ['도움말', '사용법'],
};
