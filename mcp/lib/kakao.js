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
//    simpleText 1,000자(500자 넘으면 '전체 보기'), basicCard 제목 50자·설명 230자,
//    listCard 항목 5개, carousel 항목 10개, 응답 30,720바이트.
//
// UX v1.1 — 다른 공공·문화 챗봇과 비교해 고친 것
//  1) 다건 검색 → 짧은 한 줄 요약 + carousel(basicCard) 4장. 카드마다 원문 이미지·연도·한 줄 설명·바로 실행 버튼.
//  2) 목록·목차(인기 질문·테마·편의 문서 목록) → listCard. 모바일에서 가장 읽기 깔끔한 형태이고 항목을 누르면 바로 그 발화가 나간다.
//  3) 단일 문서·빈칸 추정 → basicCard + 모바일 가독성에 맞춘 short simpleText(빈 줄로 문단 구분, 기계적 괄호 제거).
//  4) 대화가 끊기지 않는 문맥형 quickReplies — 방금 본 문서의 '이 문서 빈칸 추정'·'같은 편 다른 문서'·'다른 문제'.
//  5) 고문서 한 장만의 몰입 장치 — '오늘의 빈칸 퀴즈'(3지선다, 정답 확인 + 근거). 일반 FAQ 챗봇에는 없는 동선.
import {
  DOCS, EPISODES, DATA, GALLERY, DATASET_SHA256,
  searchDocs, findDoc, docRef, episodeOf, episodeByKey, docsOfEpisode, linksOf,
  glossaryLookup, examplesOfType,
} from './core.js';
import { buildCorpus, buildCitationCorpus, buildTermPools, analyzeDocument, lacunaPositions, isLegend, BOXES, imageRefs } from './lacuna.js';

export const SKILL_VERSION = '1.1.0';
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
  listItems: 5, // listCard.items
  carouselItems: 10, // carousel.items
  cardTitleInCarousel: 46,
  cardDescInCarousel: 90, // 카톡은 캐러셀 카드 설명을 2줄만 그린다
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
// 문장 경계에서 자른다 — 카톡 카드에서 문장이 반쯤 잘려 보이지 않게.
const clipSentence = (v, max) => {
  const s = str(v);
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('다. '), cut.lastIndexOf('요. '));
  if (end > max * 0.45) return cut.slice(0, end + 1).trim();
  return cut.replace(/[\s,·]+$/, '') + '…';
};
const bytes = (s) => new TextEncoder().encode(String(s)).length;
// 엔진 스니펫의 ⟦□⟧ 표시를 카톡에서 읽기 좋은 괄호로 바꾼다(□ 자체는 그대로).
const readSnippet = (v, max = 56) => clip(str(v).replace(/⟦/g, '【').replace(/⟧/g, '】'), max);

// ── 응답 조립 ──────────────────────────────────────────────────────────
const simpleText = (text) => ({ simpleText: { text: clipKeepLines(text, LIMIT.text) } });
const quickReply = (label, messageText) => ({
  label: clip(label, LIMIT.buttonLabel),
  action: 'message',
  messageText: str(messageText) || str(label),
});
const button = (label, action, payload) => ({ label: clip(label, LIMIT.buttonLabelPair), action, ...payload });
const webButton = (label, url) => ({ label: clip(label, LIMIT.buttonLabelPair), action: 'webLink', webLinkUrl: url });
const msgButton = (label, messageText) => ({ label: clip(label, LIMIT.buttonLabelPair), action: 'message', messageText });

// 문서 카드 — 원문 이미지(있으면)를 1:1 영역에 원본 비율로 얹는다(fixedRatio: true → 가운데 크롭 없음).
// fixedRatio: true 이면 버튼은 가로 2개까지이고 라벨은 8자 안쪽이어야 한다.
const basicCard = ({ title, description, imageUrl, buttons, altText, layout = 'horizontal', square = true }) => ({
  basicCard: {
    title: clip(title, LIMIT.title),
    description: clipKeepLines(description, LIMIT.description),
    thumbnail: {
      imageUrl: imageUrl || SITE.brandImage,
      ...(altText ? { altText: clip(altText, 50) } : {}),
      fixedRatio: square,
    },
    buttons: (buttons || []).slice(0, layout === 'horizontal' ? 2 : 3),
    buttonLayout: layout,
  },
});

// 리스트 카드 — 목록·목차용. header + 항목 5개 + 버튼 2개(가로).
// 항목을 누르면 그 항목의 title 이 아니라 messageText 가 사용자 발화로 나간다(우리는 문서 번호·검색어를 넣는다).
const listCard = ({ headerTitle, items, buttons }) => ({
  listCard: {
    header: { title: clip(headerTitle, 40) },
    items: (items || []).filter(Boolean).slice(0, LIMIT.listItems).map((it) => ({
      title: clip(it.title, 40),
      ...(it.description ? { description: clip(it.description, 60) } : {}),
      ...(it.imageUrl ? { imageUrl: it.imageUrl } : {}),
      action: 'message',
      messageText: str(it.messageText) || str(it.title),
    })),
    buttons: (buttons || []).slice(0, 2),
    buttonLayout: 'horizontal',
  },
});

// 캐러셀 — 여러 문서를 옆으로 넘겨 보는 형태. 캐러셀 안의 카드는 모두 같은 비율(1:1)이어야 한다.
const carousel = (items) => ({
  carousel: {
    type: 'basicCard',
    items: (items || []).filter(Boolean).slice(0, LIMIT.carouselItems),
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
    intents: ['search', 'doc', 'episode', 'lacuna', 'glossary', 'today', 'quiz', 'browse', 'year', 'stats', 'studio', 'help', 'empty'],
    components: ['simpleText', 'basicCard', 'listCard', 'carousel(basicCard)'],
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

// ── 문서 표현 ─────────────────────────────────────────────────────────
function placeOf(d) {
  const ep = episodeOf(d);
  const parts = [];
  if (ep && ep.collection) parts.push(ep.collection);
  if (ep && ep.region) parts.push(ep.region);
  return parts.join(' · ') || '한국고문서자료관 소장';
}
const ownerOf = (d) => {
  const ep = episodeOf(d);
  return clip((ep && (ep.collection || ep.holder)) || '한국고문서자료관 소장', 22);
};
const docImage = (d) => {
  const ep = episodeOf(d);
  if (!ep || !ep.iiif) return SITE.brandImage;
  const refs = imageRefs(d, ep.iiif);
  return refs.image || refs.canvas || SITE.brandImage;
};
const docImageOf = (d) => (episodeOf(d) && episodeOf(d).iiif ? imageRefs(d, episodeOf(d).iiif).image || '' : '');
const yearOf = (d) => (d.year ? `${d.year}년` : '연도 미상');
const typeOf = (d) => str(d.type) || '문서 유형 미상';
// 제목에서 앞의 '1895년 '을 떼어 카드 제목에 연도를 따로 세운다.
const titleBare = (d) => str(d.title).replace(/^\d{4}년\s*/, '');
// 카드용 짧은 제목 — 한자 병기 괄호를 덜어 모바일 한 줄에 담는다(전문 보기에는 원제목을 그대로 쓴다).
const titleShort = (d) => str(titleBare(d).replace(/\([^)]{1,20}\)/g, ' ')).replace(/\s{2,}/g, ' ').trim();
const oneLiner = (d, max = 70) => clipSentence(d.summary || d.note || d.caption || d.title, max);
const cardTitle = (d) => `${yearOf(d)} · ${clip(titleBare(d), 34)}`;
const cardDesc = (d) => `${typeOf(d)} · ${ownerOf(d)}\n${oneLiner(d, 54)}`;
const docLine = (d) => `${docRef(d)} · ${yearOf(d)} · ${typeOf(d)} · ${clip(titleBare(d), 40)}`;
const docRow = (d) => `${yearOf(d)} ${typeOf(d)} — ${clip(titleBare(d), 34)}`;
// 문서 카드(단일) — 원문 이미지 + 전시·빈칸 버튼.
function docCardOf(d, { title, description } = {}) {
  const links = linksOf(d);
  return basicCard({
    title: title || cardTitle(d),
    description: description || `${cardDesc(d)}\n${clip(d.persons && d.persons.length ? `인물 ${d.persons.slice(0, 2).join(', ')}` : '', 30)}`.trim(),
    imageUrl: docImage(d),
    altText: `고문서 원문 ${docRef(d)} ${clip(titleBare(d), 30)}`,
    buttons: [
      button('전시 보기', 'webLink', { webLinkUrl: links.exhibit }),
      button('빈칸 추정', 'message', { messageText: `${docRef(d)} 빈칸 추정` }),
    ],
  });
}

// 캐러셀용 문서 카드 — 1:1 원문 이미지·연도·한 줄 설명·바로 실행 버튼 2개.
// 캐러셀 items 에는 basicCard 몸통(감싸는 키 없이)을 넣어야 한다.
function resultCard(d) {
  return basicCard({
    title: `${yearOf(d)} ${typeOf(d)} — ${clip(titleShort(d), 22)}`,
    description: `${oneLiner(d, 44)}\n${ownerOf(d)}`,
    imageUrl: docImage(d),
    altText: `고문서 원문 ${docRef(d)} ${clip(titleShort(d), 24)}`,
    buttons: [
      button('자세히 보기', 'message', { messageText: docRef(d) }),
      button('빈칸 추정', 'message', { messageText: `${docRef(d)} 빈칸 추정` }),
    ],
  }).basicCard;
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
      text: `「${clip(titleBare(d), 30)}」의 원문·판독문에는 □(빈칸)가 없어요.\n빈칸이 있는 문서로 보시려면 아래 「빈칸 추정 예시」를 눌러 주세요.`,
      slots: 0,
      high: 0,
    };
  }
  const rows = [
    `「${clip(titleBare(d), 30)}」 빈칸 ${items.length}자리`,
    `${yearOf(d)} · ${typeOf(d)}${field === 'read' ? ' · 판독문 기준' : ''}`,
    '',
  ];
  let high = 0;
  items.slice(0, 2).forEach((it, n) => {
    rows.push(`${n + 1}) ${it.line}번째 줄 ${it.col}번째 글자부터 ${it.run}자 — ${readSnippet(it.snippet, 40)}`);
    const best = it.candidates[0];
    if (best) {
      if (best.confidence === '높음') high += 1;
      const basis = best.rules && best.rules[0] ? ` · ${clip(best.rules[0].basis || best.rules[0].id || '', 44)}` : '';
      rows.push(`   후보 ${best.text} (신뢰도 ${best.confidence} ${Number(best.score).toFixed(2)})${basis}`);
      const alt = it.candidates[1];
      if (alt) rows.push(`   대안 ${alt.text} (신뢰도 ${alt.confidence} ${Number(alt.score).toFixed(2)})`);
    } else {
      const why = it.unresolved_reason ? String(it.unresolved_reason.label || '').split(' — ')[0] : '근거 없음';
      rows.push(`   후보 없음 — ${clip(why, 40)} · 사람이 원문을 봐야 합니다`);
    }
  });
  if (items.length > 2) rows.push(`…남은 ${items.length - 2}자리는 웹에서 근거와 함께 보실 수 있어요.`);
  rows.push('', '※ 원문의 □는 그대로 두었어요. 후보는 미확정 가설이니 인용·전시 전에 원문 이미지를 꼭 확인해 주세요.');
  return { text: rows.join('\n'), slots: items.length, high };
}

function lacunaCard(d, { slots, high, imageUrl } = {}) {
  const ep = episodeOf(d);
  const refs = ep && ep.iiif ? imageRefs(d, ep.iiif) : null;
  const original = imageUrl || (refs && refs.canvas) || SITE.brandImage;
  return basicCard({
    title: `빈칸 추정 — ${clip(titleBare(d), 26)}`,
    description: `${docRef(d)} · 빈칸 ${slots || 0}자리 · 신뢰도 높음 ${high || 0}건\n원문 □는 고치지 않고 후보만 붙였어요(미확정 가설).`,
    imageUrl: original,
    altText: `고문서 원문 ${docRef(d)}`,
    buttons: [button('원문 이미지', 'webLink', { webLinkUrl: original }), button('다른 예시', 'message', { messageText: '빈칸 추정 예시' })],
  });
}

// ── 오늘의 고문서 — 한국 날짜로 고정(같은 날 = 같은 문서) ──────────────────
const seriesDocs = () => DOCS.filter((d) => d.ep && d.year && (d.summary || d.note) && docImageOf(d));
const dayKey = (now) => new Date(now.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const hashOf = (s) => {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 1_000_003;
  return h;
};
function todayDoc(now) {
  const key = dayKey(now);
  const pool = seriesDocs();
  return { doc: pool[hashOf(key) % pool.length], date: key };
}

// ── 오늘의 빈칸 퀴즈 — 상태 없이 성립한다(날짜+번호로 문제·정답이 고정) ─────
const QUIZ_DISTRACTORS = ['金', '李', '朴', '鄭', '尹', '安', '柳', '韓'];
const _quizMemo = new Map();
let _quizPool = null;
function quizPool() {
  if (_quizPool) return _quizPool;
  _quizPool = boxesIndex().rows.filter((r) => r.doc.ep && docImageOf(r.doc));
  return _quizPool;
}
// 퀴즈 보관소 — 한 번만 스캔해 '빈칸 자리 수 = 후보 길이'이고 신뢰도가 중간 이상인 자리만 모은다(약 0.2초).
let _quizLib = null;
function quizLibrary() {
  if (_quizLib) return _quizLib;
  const rank = { '높음': 3, '중간': 2, '낮음': 1 };
  const out = [];
  for (const row of quizPool()) {
    const d = row.doc;
    const items = analyzeDocument({ doc: d, key: docRef(d), field: 'original', corpus: index().corpus, cites: index().cites, iiif: iiifOf(d), pools: index().pools, maxScan: 3 });
    for (const it of items) {
      if (it.legend) continue;
      const c = (it.candidates || [])[0];
      const text = str(c && c.text);
      if (!text || (rank[c.confidence] || 0) < 2) continue;
      if ([...text].length !== Number(it.run || [...text].length)) continue;
      const distract = distractorsFor(d, text, it);
      if (distract.length < 2) continue;
      out.push({ doc: d, ref: docRef(d), correct: text, distract, line: `${it.line}번째 줄 ${it.col}번째 글자`, snippet: readSnippet(it.snippet, 46), basis: c.rules && c.rules[0] ? clip(c.rules[0].basis || c.rules[0].id || '', 52) : '', confidence: c.confidence, score: Number(c.score) || 0 });
    }
  }
  out.sort((a, b) => String(a.ref).localeCompare(String(b.ref)) || a.line.localeCompare(b.line) || a.correct.localeCompare(b.correct));
  _quizLib = out;
  return _quizLib;
}
function distractorsFor(d, correct, item) {
  const out = [];
  const push = (c) => {
    const s = str(c);
    if (!s || s === correct || out.includes(s) || s.includes(correct)) return;
    out.push(s);
  };
  for (const cand of (item.candidates || []).slice(1)) push(cand.text);
  for (const ch of [...str(d.read)]) if (/[\u3400-\u9FFF]/.test(ch)) push(ch);
  for (const ch of QUIZ_DISTRACTORS) push(ch);
  return out.flatMap((s) => (s.length > 2 ? [...s.slice(0, 1)] : [s])).filter((s, i, a) => a.indexOf(s) === i && s !== correct).slice(0, 2);
}
function quizOf(now, idx = 1) {
  const key = `${dayKey(now)}#${idx}`;
  if (_quizMemo.has(key)) return _quizMemo.get(key);
  const lib = quizLibrary();
  let quiz = null;
  if (lib.length) {
    const h = hashOf(key);
    // 같은 날 #1·#2·#3 이 서로 다른 자리를 고르도록 번호만큼 건너뛰어 고른다.
    const pick = lib[(h + (idx - 1) * 7) % lib.length];
    const at = h % 3;
    const others = [...pick.distract];
    const order = [];
    for (let i = 0; i < 3; i += 1) order.push(i === at ? pick.correct : others.shift());
    quiz = { date: dayKey(now), idx, ref: pick.ref, doc: pick.doc, snippet: pick.snippet, correct: pick.correct, order, basis: pick.basis, confidence: pick.confidence, line: pick.line };
  }
  _quizMemo.set(key, quiz);
  return quiz;
}
const CIRCLED = ['①', '②', '③'];

// ── 발화 해석 ──────────────────────────────────────────────────────────
// 조사·서술어 꼬리를 떼어 낱말만 남긴다("고신이 뭐야" → "고신", "홍패 찾아줘" → "홍패").
const TAIL = /(이|가|은|는|을|를|에|의|도|와|과|로|으로)?\s*(뭐야|뭐에요|뭐예요|무엇인가요|무엇입니까|인가요|이란|란|이란\?|알려줘|알려줘요|알려주세요|찾아줘|찾아줘요|찾아주세요|검색해줘|검색|보여줘|보여주세요|설명해줘|설명해주세요|궁금해|궁금합니다|좀|해줘|해주세요|주세요|모아줘|모아|보기|찾기)\s*[?!.~]*$/;
function trimTail(s) {
  let t = str(s);
  for (let i = 0; i < 2; i += 1) {
    const n = t.replace(TAIL, '').trim();
    if (n === t) break;
    t = n;
  }
  return t.replace(/[?!.~]+$/, '').trim();
}

const RE_QUIZ_ANSWER = /^퀴즈\s*(\d{1,2})?\s*(정답|답)\s*[:：]?\s*(.*)$/;
const RE_QUIZ = /퀴즈|문제\s*내|맞히|맞혀|도전/;
const RE_LACUNA = /빈\s*칸|빈자리|빈\s*자리|□|▢|훼손|복원|추정|가려|지워|판독\s*안|못\s*읽/;
const RE_GLOSSARY = /용어|뜻|의미|사전|서식|해설|설명|무슨\s*문서|어떤\s*문서|란\b|이란/;
const RE_HELP = /^(도움말|도움|사용법|메뉴|시작|안녕|안녕하세요|하이|help|hello|hi|뭐\s*할\s*수\s*있.*|무엇을\s*할\s*수\s*있.*|기능.*|소개.*)$/i;
const RE_TODAY = /오늘의?\s*고문서|오늘|추천|랜덤|아무거나/;
const RE_STUDIO = /체험실|체험관|스튜디오|3d|전시관|전시|갤러리|웹|사이트|링크|바로\s*가/;
const RE_STATS = /통계|규모|몇\s*건|몇\s*편|얼마나|데이터/;
const RE_BROWSE = /인기|테마|주제|분류|둘러보기|추천\s*질문|뭐부터|무엇부터|뭐가\s*있|무엇이\s*있|목록/;
const RE_THEME = /테마|주제|분류|종류/;

// 이 코퍼스에 없는 대표 사료 — "없다"고만 하면 고장으로 보인다. 무엇을 담고 있는지 밝힌다.
const OUT_OF_SCOPE = [
  ['승정원일기', '승정원일기는 국사편찬위원회가 엮은 조선 왕실의 일기라'],
  ['조선왕조실록', '조선왕조실록은 국사편찬위원회 쪽 사료라'],
  ['실록', '조선왕조실록은 국사편찬위원회 쪽 사료라'],
  ['일성록', '일성록은 국사편찬위원회 쪽 사료라'],
  ['비변사등록', '비변사등록은 국사편찬위원회 쪽 사료라'],
];

// 문서·편 참조 — "EP.17#3" · "17편 3번" · "EP.17-3" · "17편" · 폴더 이름 · 자료ID
const RE_EP_ORD = [
  /(?:EP\.?\s*)?(\d{1,3})\s*편\s*(\d{1,2})\s*번/i,
  /(?:EP\.?\s*)?(\d{1,3})\s*#\s*(\d{1,2})/i,
  /EP\.?\s*(\d{1,3})\s*-\s*(\d{1,2})/i,
];
const RE_EP_ONLY = /(?:EP\.?\s*)?(\d{1,3})\s*편/i;
const RE_EP_BARE = /EP\.?\s*(\d{1,3})(?!\s*\d)/i;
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
  // "EP.01" 처럼 편 번호만 남은 경우(칩: '같은 편 다른 문서')
  const bareEp = body.match(RE_EP_BARE);
  if (bareEp) {
    const ep = episodeByKey(bareEp[1]);
    if (ep) return { doc: null, ep };
  }
  return { doc: null, ep: null };
}

const QUICK = {
  lacunaExample: quickReply('빈칸 추정 예시', '빈칸 추정 예시'),
  today: quickReply('오늘의 고문서', '오늘의 고문서'),
  quiz: quickReply('오늘의 퀴즈', '오늘의 빈칸 퀴즈'),
  help: quickReply('도움말', '도움말'),
  studio: quickReply('웹 체험실 열기', '웹 체험실'),
  marriage: quickReply('혼인 문서 찾기', '혼인 문서'),
  gosin: quickReply('고신이 뭐야', '고신이 뭐야'),
  people: quickReply('이언적 문서', '이언적'),
  popular: quickReply('인기 질문', '인기 질문'),
  theme: quickReply('테마로 찾기', '테마로 찾기'),
};

const commonQuick = (skip = []) => [QUICK.lacunaExample, QUICK.today, QUICK.marriage, QUICK.gosin, QUICK.studio, QUICK.help]
  .filter((q) => !skip.includes(q.label));

// ── 의도별 응답 ────────────────────────────────────────────────────────
// 처음 온 사람이 "무엇을 칠 수 있는지" 바로 알 수 있게: 인사 + 누를 수 있는 목록 + 바로가기 6개.
function helpAnswer({ now }) {
  const intro = [
    '안녕하세요! 조선시대 고문서를 카톡에서 바로 읽어 드리는 「고문서 한 장」이에요 📜',
    '',
    `${C.span[0]}–${C.span[1]}년 고문서 ${C.docs}건을 원문·번역과 함께 보여 드리고, 훼손돼 비어 있는 빈칸(□)은 들어갈 글자 후보까지 붙여 드려요.`,
    '아래 목록을 눌러도 되고, 궁금한 낱말을 그냥 보내셔도 돼요.',
  ].join('\n');
  const list = listCard({
    headerTitle: '이렇게 써 보세요',
    items: [
      { title: '🔍 문서 이름으로 찾기', description: '홍패 · 분재기 · 편지처럼 유형으로 찾아요', messageText: '홍패' },
      { title: '🏛️ 인물로 찾기', description: '이언적처럼 인물이 남긴 문서를 모아 봐요', messageText: '이언적' },
      { title: '🕳️ 빈칸(□) 추정', description: '훼손된 자리에 들어갈 글자와 근거를 봅니다', messageText: '빈칸 추정 예시' },
      { title: '📖 옛 용어 풀이', description: '"고신"처럼 낯선 말을 풀어 드려요', messageText: '고신이 뭐야' },
      { title: '🎯 오늘의 빈칸 퀴즈', description: '하루 한 문제, 맞히고 해설까지', messageText: '오늘의 빈칸 퀴즈' },
    ],
    buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
  });
  void now;
  return response({
    outputs: [simpleText(intro), list],
    quickReplies: [
      quickReply('📜 혼인 문서 찾기', '혼인 문서'),
      quickReply('🕳️ 빈칸 추정 예시', '빈칸 추정 예시'),
      quickReply('📖 고신이 뭐야?', '고신이 뭐야'),
      quickReply('📅 오늘의 고문서', '오늘의 고문서'),
      quickReply('🏛️ 웹 체험실 열기', '웹 체험실'),
      quickReply('❓ 사용법', '도움말'),
    ],
    intent: 'help',
  });
}

function studioAnswer() {
  return response({
    outputs: [guideCard({
      title: '고문서 한 장 · 웹 체험실',
      description: '브라우저에서 원문·판독·번역·빈칸 근거를 나란히 보고, 수업 활동지와 카드뉴스까지 내려받을 수 있어요. 1분이면 끝납니다.',
      buttons: [webButton('1분 체험실', SITE.studio), webButton('전시관', SITE.exhibit), webButton('3D 전시관', SITE.gallery3d)],
    })],
    quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.quiz, QUICK.help],
    intent: 'studio',
  });
}

// 인기 질문·테마 — 모바일에서 가장 읽기 깔끔한 listCard. 항목을 누르면 그 발화가 그대로 나간다.
function browseAnswer(kind = 'popular') {
  const popular = {
    header: '요즘 많이 눌러 본 질문',
    lead: '처음 오셨다면 이 중 하나를 눌러 보세요. 누르는 즉시 답이 나갑니다.',
    items: [
      { title: '🎯 오늘의 빈칸 퀴즈', description: '하루 한 문제 · 정답과 근거까지', messageText: '오늘의 빈칸 퀴즈' },
      { title: '🕳️ 빈칸 추정 예시', description: '훼손된 자리의 후보와 근거 보기', messageText: '빈칸 추정 예시' },
      { title: '📜 혼인 문서', description: '혼서 · 납폐서 · 분재기 모아 보기', messageText: '혼인 문서' },
      { title: '📖 고신이 뭐야?', description: '임명장의 옛 이름, 107건', messageText: '고신이 뭐야' },
      { title: '🏛️ 이언적 문서', description: '회재 이언적이 남긴 문서 10건', messageText: '이언적' },
    ],
    buttons: [msgButton('테마로 찾기', '테마로 찾기'), webButton('1분 체험실', SITE.studio)],
  };
  const theme = {
    header: '테마로 찾기',
    lead: '관심 있는 주제를 고르면 그 주제의 문서를 카드로 모아 드려요.',
    items: [
      { title: '👪 가족과 혼인', description: '혼서 · 납폐서 · 분재기 27건', messageText: '혼인' },
      { title: '📜 임명과 관직', description: '고신 107건 · 관고 · 차첩', messageText: '고신' },
      { title: '💌 편지와 안부', description: '주고받은 편지 62건', messageText: '편지' },
      { title: '⚖️ 소송과 하소연', description: '관에 올린 소지 51건', messageText: '소지' },
      { title: '📚 과거와 합격', description: '홍패 74건 · 백패 54건', messageText: '홍패' },
    ],
    buttons: [msgButton('인기 질문', '인기 질문'), webButton('전시관 열기', SITE.exhibit)],
  };
  const cfg = kind === 'theme' ? theme : popular;
  return response({
    outputs: [
      simpleText(cfg.lead),
      listCard({ headerTitle: cfg.header, items: cfg.items, buttons: cfg.buttons }),
    ],
    quickReplies: [QUICK.quiz, QUICK.lacunaExample, QUICK.today, QUICK.studio, QUICK.help],
    intent: 'browse',
  });
}

function todayAnswer({ now }) {
  const { doc: d } = todayDoc(now);
  if (!d) return helpAnswer({ now });
  const rows = [
    `오늘의 고문서 — ${yearOf(d)} ${typeOf(d)}`,
    `${ownerOf(d)} 소장`,
    '',
    oneLiner(d, 110),
  ];
  if (d.translation) rows.push('', `번역: ${clip(d.translation, 120)}`);
  return response({
    outputs: [
      docCardOf(d, {
        title: `오늘의 고문서 — ${yearOf(d)} ${typeOf(d)}`,
        description: `${clip(titleBare(d), 30)}\n${oneLiner(d, 54)}`,
      }),
      simpleText(rows.join('\n')),
    ],
    quickReplies: [
      quickReply('오늘의 빈칸 퀴즈', '오늘의 빈칸 퀴즈'),
      quickReply('빈칸 추정', `${docRef(d)} 빈칸 추정`),
      QUICK.today,
      QUICK.studio,
      QUICK.help,
    ],
    intent: 'today',
  });
}

function glossaryAnswer(query) {
  const g = glossaryLookup(query);
  if (!g) return null;
  const meaning = str(g.meaning || (g.read_guide ? '' : '사전에 뜻이 적혀 있지 않습니다.'));
  const rows = [`「${clip(g.term, 20)}」`, '', meaning ? `${meaning}이에요.` : ''];
  const guide = g.read_guide || (g.match === 'guide' ? g.meaning : '');
  if (guide && str(guide) !== meaning) rows.push('', `읽는 법: ${clip(guide, 160)}`);
  const ex = examplesOfType(g.term, 3);
  if (ex.length) {
    rows.push('', `이런 문서예요 — 데이터셋 ${C.docs}건 중 ${ex.length}건을 골랐어요.`);
  } else {
    rows.push('', g.match === 'exact' ? '다른 용어도 물어보세요.' : '물어보신 말과 가장 가까운 용어예요. 다른 낱말로도 물어봐 주세요.');
  }
  const list = ex.length > 1
    ? listCard({
      headerTitle: `${clip(g.term, 14)} 문서 예시`,
      items: ex.map((d) => ({ title: `${yearOf(d)} — ${clip(titleBare(d), 26)}`, description: `${typeOf(d)} · ${ownerOf(d)}`, messageText: docRef(d) })),
      buttons: [msgButton('빈칸 추정', `${docRef(ex[0])} 빈칸 추정`), webButton('1분 체험실', SITE.studio)],
    })
    : null;
  return response({
    outputs: [simpleText(rows.join('\n')), list || (ex.length ? docCardOf(ex[0]) : null)],
    quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.quiz, QUICK.studio, QUICK.help],
    intent: 'glossary',
  });
}

function statsAnswer() {
  const ov = boxesIndex();
  const rows = [
    '「고문서 한 장」 규모',
    '',
    `· 편 ${C.episodes}편 · 문서 ${C.docs}건 · 소장처 ${C.collections}곳`,
    `· 연대 ${C.span[0]}–${C.span[1]}년 · 판독 한자 ${C.hanja.toLocaleString('en-US')}자 · 인물 ${C.people}명`,
    `· 원문 인용 ${C.quotes_series}곳 · 문서 유형 ${C.types}가지`,
    `· 빈칸(□)이 있는 문서 ${ov.docs}건 · ${ov.slots}자리`,
    '',
    '출처: 한국학중앙연구원 한국고문서자료관',
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.quiz, QUICK.popular, QUICK.help],
    intent: 'stats',
  });
}

// 연도로 물었을 때 — 그 해에 적힌 문서를 목록 카드로 보여 주고, 없으면 가장 가까운 해를 밝힌다(지어내지 않는다).
function yearAnswer(year) {
  const r = searchDocs({ yearFrom: year, yearTo: year, limit: LIMIT.listItems });
  if (r.hits.length) {
    const docs = r.hits.map((i) => DOCS[i]);
    const head = r.total === docs.length
      ? `${year}년에 적힌 문서 ${r.total}건을 모았어요.`
      : `${year}년에 적힌 문서 ${r.total}건 중 ${docs.length}건을 골랐어요.`;
    return response({
      outputs: [
        simpleText(`${head}\n목록을 누르면 그 문서를 자세히 보여 드려요.`),
        listCard({
          headerTitle: `${year}년 문서`,
          items: docs.map((d) => ({ title: `${typeOf(d)} — ${clip(titleBare(d), 26)}`, description: `${ownerOf(d)} · ${docRef(d)}`, messageText: docRef(d) })),
          buttons: [msgButton('빈칸 추정', `${docRef(docs[0])} 빈칸 추정`), webButton('웹에서 보기', SITE.studio)],
        }),
      ],
      quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.quiz, QUICK.help],
      intent: 'year',
    });
  }
  const withYear = DOCS.filter((d) => d.ep && d.year);
  const below = withYear.filter((d) => d.year < year).reduce((a, d) => (d.year > a ? d.year : a), C.span[0]);
  const above = withYear.filter((d) => d.year > year).reduce((a, d) => (d.year < a ? d.year : a), C.span[1]);
  const near = [below, above].filter((y) => y && y !== year);
  const rows = [`${year}년에 적힌 문서는 「고문서 한 장」 ${C.docs}건에 없어요.`, `가장 가까운 해는 ${near.map((y) => `${y}년`).join(' · ')}이에요.`];
  for (const y of near) {
    const rr = searchDocs({ yearFrom: y, yearTo: y, limit: 2 });
    rows.push(`· ${y}년 ${rr.total}건` + rr.hits.map((i) => ` — ${docRow(DOCS[i])}`).join(''));
  }
  rows.push('', `연대 범위는 ${C.span[0]}–${C.span[1]}년이에요. 다른 해로 다시 물어보시거나 「오늘의 고문서」를 눌러 보세요.`);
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
  const years = (ep.years || []).filter(Boolean);
  const rows = [
    `「${clip(ep.title, 40)}」`,
    '',
    `${ownerOf(first)} 소장 · 문서 ${ep.docs}건${years.length ? ` · ${years[0]}–${years[years.length - 1]}년` : ''}`,
  ];
  if (ep.purpose) rows.push('', clipSentence(ep.purpose, 150));
  rows.push('', '문서 목록을 누르면 그 문서를 펼쳐 볼 수 있어요.');
  const list = listCard({
    headerTitle: `문서 ${ep.docs}건 중 ${Math.min(LIMIT.listItems, docs.length)}건`,
    items: docs.slice(0, LIMIT.listItems).map((d) => ({
      title: `${yearOf(d)} — ${clip(titleShort(d), 24)}`,
      description: `${typeOf(d)} · ${docRef(d)}`,
      messageText: docRef(d),
    })),
    buttons: [msgButton('빈칸 추정', `${ep.ep} 빈칸 추정`), webButton('전시 보기', `${GALLERY}/${ep.slug}/exhibit.html`)],
  });
  return response({
    outputs: [simpleText(rows.join('\n')), list],
    quickReplies: [
      quickReply('이 편 빈칸 추정', `${ep.ep} 빈칸 추정`),
      ...(docs[1] ? [quickReply('같은 편 다른 문서', docRef(docs[1]))] : []),
      QUICK.today,
      QUICK.quiz,
      QUICK.help,
    ],
    intent: 'episode',
  });
}

// 문서 하나를 콕 집어 물었을 때(EP.17#3 · 자료ID) — 전문 카드와 모바일용 3문단 요약.
// 문맥형 칩 — 방금 본 문서와 같은 편의 다른 문서로 이어 준다(대화가 끊기지 않게).
function otherInEpisodeChips(d) {
  const ep = episodeOf(d);
  if (!ep) return [];
  const other = docsOfEpisode(ep).find((x) => x.id !== d.id);
  return other ? [quickReply('같은 편 다른 문서', docRef(other))] : [quickReply('이 편 보기', ep.ep)];
}

function docAnswer(d) {
  const rows = [
    `${docRef(d)} · ${yearOf(d)} · ${typeOf(d)}`,
    `「${clip(titleBare(d), 44)}」`,
    `${ownerOf(d)} 소장`,
  ];
  if (d.persons && d.persons.length) rows.push(`인물: ${clip(d.persons.slice(0, 3).join(', '), 50)}`);
  rows.push('', oneLiner(d, 130));
  if (d.translation) rows.push('', `번역: ${clipSentence(d.translation, 130)}`);
  rows.push('', d.review ? '사람이 원본과 대조한 문서예요.' : '사람 대조 전 초안이에요. 인용 전에 원문을 함께 확인해 주세요.');
  return response({
    outputs: [docCardOf(d), simpleText(rows.join('\n'))],
    quickReplies: [
      quickReply('이 문서 빈칸 추정', `${docRef(d)} 빈칸 추정`),
      ...otherInEpisodeChips(d),
      QUICK.today,
      QUICK.studio,
      QUICK.help,
    ].slice(0, LIMIT.quickReplies),
    intent: 'doc',
  });
}

function searchAnswer(query, { scope = 'series', lead = '' } = {}) {
  const q = trimTail(query);
  const r = searchDocs({ query: q, scope, limit: 4 });
  if (!r.hits.length) return noResultAnswer(q);
  const docs = r.hits.map((i) => DOCS[i]);
  const head = r.mode === 'any'
    ? `‘${clip(q, 20)}’가 모두 들어간 문서는 없어서, 낱말이 겹치는 ${r.total}건 중 ${docs.length}건을 골랐어요.`
    : lead
      ? `‘${clip(q, 20)}’ — ${clip(lead, 40)}\n${r.total}건 중 대표 ${docs.length}건을 모았어요.`
      : `‘${clip(q, 20)}’ ${r.total}건 중 대표 ${docs.length}건을 모았어요.`;
  const chips = docs.slice(0, 3).map((d, i) => quickReply(`${i + 1}번 문서`, docRef(d)));
  const tail = [QUICK.lacunaExample, QUICK.quiz, QUICK.help];
  // 결과가 1건이면 캐러셀을 쓰지 않는다(캐러셀은 2장 이상일 때만).
  if (docs.length === 1) {
    const d = docs[0];
    return response({
      outputs: [
        docCardOf(d),
        simpleText(`${head}\n${oneLiner(d, 80)}\n\n카드를 누르지 않아도 문서 전체를 보기를 누를 수 있어요.`),
      ],
      quickReplies: [quickReply('이 문서 빈칸 추정', `${docRef(d)} 빈칸 추정`), ...tail],
      intent: 'search',
    });
  }
  return response({
    outputs: [
      simpleText(`${head}\n카드를 옆으로 넘겨 보시고, 궁금한 문서를 눌러 주세요.`),
      carousel(docs.map(resultCard)),
    ],
    quickReplies: [...chips, ...tail],
    intent: 'search',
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
      quickReplies: [
        ...otherInEpisodeChips(doc),
        quickReply('다른 예시', '빈칸 추정 예시'),
        QUICK.quiz,
        QUICK.today,
        QUICK.help,
      ].slice(0, LIMIT.quickReplies),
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
          outputs: [lacunaCard(d, r), simpleText(`${r.text}\n\n${ep.ep} 문서 ${ep.docs}건 가운데 빈칸이 있는 문서는 ${others}건이에요. 문서 번호를 붙이면 그 문서만 봅니다(예: “${docRef(d)} 빈칸 추정”).`)],
          quickReplies: [quickReply('다른 예시', '빈칸 추정 예시'), QUICK.today, QUICK.quiz, QUICK.help],
          intent: 'lacuna',
        });
      }
    }
    return response({
      outputs: [simpleText(`「${clip(ep.title, 34)}」 문서 ${ep.docs}건에는 □(빈칸)가 없어요.\n다른 편이나 「빈칸 추정 예시」로 보실 수 있어요.`)],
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
    const rows = [`보내주신 한문에서 □ ${real.length}자리를 찾았어요.`, clip(raw, 60), ''];
    real.slice(0, 2).forEach((it, n) => {
      const best = it.candidates[0];
      rows.push(`${n + 1}) ${readSnippet(it.snippet, 34)}`);
      rows.push(best ? `   후보 ${best.text} (신뢰도 ${best.confidence} ${Number(best.score).toFixed(2)})` : '   후보 없음 — 원문 이미지를 보고 판독해야 합니다');
    });
    rows.push('', '※ 미확정 가설이에요. 원문 □는 그대로 두었습니다.');
    return response({
      outputs: [simpleText(rows.join('\n'))],
      quickReplies: [quickReply('다른 예시', '빈칸 추정 예시'), QUICK.quiz, QUICK.help],
      intent: 'lacuna',
    });
  }
  // 4) 예시 문서 — 후보가 뚜렷한 문서 하나
  const pick = exampleLacunaDoc(deadline);
  if (overBudget(deadline)) return timeoutAnswer();
  if (!pick) {
    return response({
      outputs: [simpleText('빈칸(□)이 있는 문서를 찾지 못했어요. “EP.145#1 빈칸 추정”처럼 문서 번호와 함께 물어봐 주세요.')],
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
      simpleText(`${r.text}\n\n코퍼스 ${C.docs}건 가운데 ${ov.docs}건에 빈칸이 ${ov.slots}자리 있어요. 문서 번호를 붙여 물으면 그 문서만 봅니다(예: “EP.145#1 빈칸 추정”).`),
    ],
    quickReplies: [quickReply('다른 예시', '빈칸 추정 예시'), QUICK.quiz, QUICK.today, QUICK.help],
    intent: 'lacuna',
  });
}

// ── 오늘의 빈칸 퀴즈 ────────────────────────────────────────────────────
function quizAnswer({ now, idx = 1 }) {
  const q = quizOf(now, idx);
  if (!q) {
    return response({
      outputs: [simpleText('퀴즈로 낼 만한 빈칸 문서를 오늘은 찾지 못했어요. 「빈칸 추정 예시」로 대신 보실 수 있어요.')],
      quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.help],
      intent: 'quiz',
    });
  }
  const meta = [q.doc.year ? `${q.doc.year}년` : '연도 미상', titleShort(q.doc) === typeOf(q.doc) ? '' : typeOf(q.doc)].filter(Boolean).join(' · ');
  const rows = [
    `🎯 오늘의 빈칸 퀴즈 ${q.idx > 1 ? `#${q.idx}` : ''}`.trim(),
    '',
    `「${clip(titleShort(q.doc), 26)}」 · ${meta}`,
    q.snippet,
    '',
    '□ 자리에 들어갈 글자는 무엇일까요?',
    q.order.map((t, i) => `${CIRCLED[i]} ${t}`).join('   '),
    '',
    '정답을 고르면 근거까지 보여 드려요.',
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [
      ...q.order.map((t, i) => quickReply(`${CIRCLED[i]} ${t}`, `퀴즈 ${q.idx} 정답 ${t}`)),
      quickReply('정답 보기', `퀴즈 ${q.idx} 정답`),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'quiz',
  });
}

function quizCheck({ now, idx = 1, answer = '', reveal = false }) {
  const q = quizOf(now, idx);
  if (!q) return quizAnswer({ now, idx });
  const picked = str(answer);
  const right = picked === q.correct;
  const rows = [];
  if (reveal) {
    rows.push(`정답은 ${q.correct}이에요.`, '', `「${clip(titleShort(q.doc), 26)}」 ${q.line} 자리 — ${q.snippet}`);
  } else if (right) {
    rows.push(`정답이에요! 🎉 □ 자리에 들어갈 글자는 ${q.correct}입니다.`, '', `「${clip(titleShort(q.doc), 26)}」 ${q.line} 자리 — ${q.snippet}`);
  } else {
    rows.push(`아쉬워요. 고르신 답은 ${clip(picked, 6)}, 정답은 ${q.correct}이에요.`, '', `「${clip(titleShort(q.doc), 26)}」 ${q.line} 자리 — ${q.snippet}`);
  }
  if (q.basis) rows.push('', `근거: ${q.basis}`);
  rows.push('', `신뢰도 ${q.confidence} · 원문의 □는 그대로 두고 후보만 붙인 미확정 가설이에요. 인용 전에 원문 이미지를 확인해 주세요.`);
  return response({
    outputs: [simpleText(rows.join('\n')), docCardOf(q.doc)],
    quickReplies: [
      quickReply('이 문서 빈칸 추정', `${q.ref} 빈칸 추정`),
      quickReply('다른 문제', `오늘의 빈칸 퀴즈 ${q.idx + 1}`),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'quiz-answer',
  });
}

function noResultAnswer(query) {
  const q = str(query);
  const out = OUT_OF_SCOPE.find(([k]) => q.includes(k));
  const rows = [`‘${clip(q, 20)}’에 맞는 문서를 찾지 못했어요.`];
  if (out) rows.push(`${out[1]}, 「고문서 한 장」 ${C.docs}건에는 들어 있지 않아요.`);
  rows.push(
    '',
    `이 코퍼스는 ${C.span[0]}–${C.span[1]}년 고문서 ${C.docs}건을 담고 있어요. 고신·교지·홍패·호구단자·분재기·소지·차첩·편지 같은 생활 문서예요.`,
    '',
    '이렇게 다시 물어보세요',
    '· 유형으로 — “홍패”, “분재기”, “편지”',
    '· 인물로 — “이언적”',
    '· 뜻이 낯설면 — “고신이 뭐야”',
  );
  return response({
    outputs: [
      simpleText(rows.join('\n')),
      listCard({
        headerTitle: '이건 어떠세요',
        items: [
          { title: '📜 홍패', description: '과거 합격 증서 74건', messageText: '홍패' },
          { title: '💌 편지', description: '주고받은 편지 62건', messageText: '편지' },
          { title: '🧾 분재기', description: '재산을 나눈 기록 17건', messageText: '분재기' },
        ],
        buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
      }),
    ],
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
    // 0) 퀴즈 — '빈칸'이 들어 있어도 퀴즈가 먼저다(오늘의 빈칸 퀴즈).
    const ans = said.match(RE_QUIZ_ANSWER);
    if (ans) {
      const idx = ans[1] ? Number(ans[1]) : 1;
      const payloadText = str(ans[3]);
      const reveal = !payloadText || /^(보기|공개|알려|알려줘|알려주세요|정답|해설)$/.test(payloadText);
      return run(() => quizCheck({ now, idx, answer: reveal ? '' : payloadText, reveal }));
    }
    const quizIdx = said.match(/퀴즈\s*(\d{1,2})/);
    if (RE_QUIZ.test(text)) return run(() => quizAnswer({ now, idx: quizIdx ? Number(quizIdx[1]) : 1 }));

    // 1) 목록·테마 — 인기 질문/테마는 listCard로 바로 보여 준다.
    if (RE_BROWSE.test(`${said} ${query}`) && !RE_LACUNA.test(`${said} ${query}`)) {
      return run(() => browseAnswer(RE_THEME.test(`${said} ${query}`) ? 'theme' : 'popular'));
    }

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
      const exact = glossaryLookup(term); // 정확히 같은 용어면 사전 뜻을 앞세운다
      if (exact && exact.match === 'exact') {
        const askingMeaning = RE_GLOSSARY.test(`${said} ${query}`) || /뭐야|뭐예요|무슨|뜻|의미|설명/.test(said);
        const hits = searchDocs({ query: term, scope: 'series', limit: 1 });
        // 사전 뜻이 용어와 같거나 너무 짧으면("편지" → "편지") 앞세우지 않는다.
        const meaning = str(exact.meaning);
        const lead = meaning && meaning !== str(term) && meaning.length >= 4 ? meaning : '';
        // "고신이 뭐야"처럼 뜻을 물으면 풀이가 먼저, "홍패"처럼 문서를 찾을 때는 카드가 먼저.
        if (!askingMeaning && hits.total >= 4) return run(() => searchAnswer(term, { lead }));
        return run(() => glossaryAnswer(term));
      }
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
        w.response.template.outputs.push(simpleText('정식 200편이 아니라 번호 전 기획 예시에서 찾은 결과예요.'));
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
  search: ['홍패', '분재기', '편지', '이언적', '혼인 문서', '1650년 문서'],
  doc: ['EP.62#1', 'EP.145#1', '19편 1번'],
  episode: ['17편', 'EP.01'],
  lacuna: ['빈칸 추정 예시', 'EP.145#1 빈칸 추정', '17편 3번 빈칸'],
  glossary: ['고신이 뭐야', '차첩 뜻', '납폐서'],
  today: ['오늘의 고문서'],
  quiz: ['오늘의 빈칸 퀴즈', '퀴즈 2 정답 遠'],
  browse: ['인기 질문', '테마로 찾기'],
  help: ['도움말', '사용법'],
};
