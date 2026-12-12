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
//
// v1.2 — 말귀·퀴즈·이야기·속도
//  1) 일상어 사전 — '집 판 문서'·'임명장'·'합격증'·'유산'·'세금'을 옛 문서 이름으로 옮겨 답한다(lib/kakao-words.js).
//  2) 시대 표 — '영조 때'·'17세기'·'1800년대'를 실제 연도 범위로 걸러 최신순으로 보여 주고,
//     그 범위에 문서가 없으면(예: 세종) 가장 가까운 해를 밝힌다 — 지어내지 않는다.
//  3) 소장처·가문 — '진주류씨'·'경성당'·'안동'·'사찰'처럼 문중 이름·지역·종류로도 찾는다.
//  4) 퀴즈 — '힌트 보기'(정답 글자는 가리고 엔진 근거 한 줄) 와 '다음 문제' 연속 도전.
//  5) 단건 문서 — 누가 · 언제 · 왜 3문단 + 같은 시대·같은 유형 칩.
//  6) 속도 — 빈칸 문서 목록·퀴즈 후보를 data/kakao_index.json 으로 미리 구워 모듈 초기화 때 읽는다(첫 호출 100ms 아래).
//
// v1.3 — 초등학생도 술술 읽는 눈높이
//  1) 말 — 기록학 용어(소장처·유형·신뢰도 0.94·데이터셋 726건…)를 화면에서 걷어내고 옛 문서를 쉬운 말로 부른다.
//     종류마다 한 줄 비유(lib/kakao-friendly.js)를 붙인다 — 홍패 '옛날 과거시험 합격증', 명문 '집·땅 계약서'.
//  2) 첫인사 — '안녕·처음·도움말·뭐야'에 호기심 버튼(빈칸 맞히기 퀴즈 · 조선 왕조 타임머신 · 계약서·합격증 구경 · 오늘의 옛 문서).
//  3) 놀이 — '재밌는 거·먹는 거·이순신·학교'처럼 엉뚱한 말에도 재치 있게 받아 넘기고 바로 누를 카드를 준다.
//  4) 퀴즈 — 정답·신뢰도 숫자 대신 다정한 말('자신 있어요'), 힌트는 '힌트 요정'이 앞뒤 뜻만 짚어 준다(정답 글자는 □로 가림).
//  5) 사실은 그대로 — □는 원문 그대로 두고, 후보는 AI 추측임을 쉬운 말로 밝힌다.
import fs from 'node:fs';
import path from 'node:path';
import {
  DOCS, EPISODES, DATA, GALLERY, DATASET_SHA256, GLOSSARY_TERMS,
  searchDocs, findDoc, docRef, episodeOf, episodeByKey, docsOfEpisode, linksOf,
  glossaryLookup, examplesOfType,
} from './core.js';
import { buildCorpus, buildCitationCorpus, buildTermPools, analyzeDocument, imageRefs } from './lacuna.js';
import { KINGS, parsePeriod, everydayLookup, periodRemainder, FAMILY_MARK, KINDS, KIND_ALIAS } from './kakao-words.js';
import { iiifOf, computeBoxes, computeQuiz, hydrateBoxes, hydrateQuiz, docByRef } from './kakao-prepare.js';
import { easyType, confidenceWord, kingBlurb, TIME_KINGS, GALLERY_CARDS, funTopicOf } from './kakao-friendly.js';

export const SKILL_VERSION = '1.3.0';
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
    intents: ['search', 'doc', 'episode', 'lacuna', 'glossary', 'today', 'quiz', 'quiz-hint', 'browse', 'year', 'era', 'everyday', 'type', 'holder', 'stats', 'studio', 'help', 'empty', 'timemachine', 'gallery', 'fun'],
    components: ['simpleText', 'basicCard', 'listCard', 'carousel(basicCard)'],
    limits: LIMIT,
    now: now.toISOString(),
  };
}

// ── 테마 색인 — 주제별로 묶는 문서 유형(개수는 데이터에서 센다 · 모듈 초기화 때 한 번) ──
const THEMES = [
  { label: '👪 가족과 혼인', query: '혼인', desc: '혼서 · 납폐서 · 분재기', types: ['혼서', '납폐서', '혼례홀기', '사주단자', '허혼서', '허혼답서', '연길단자', '분재기', '화회문기'] },
  { label: '📜 임명과 관직', query: '고신', desc: '고신 · 관고 · 차첩', types: ['고신', '차첩', '관고', '녹패', '교지'] },
  { label: '💌 편지와 안부', query: '편지', desc: '주고받은 편지', types: ['편지', '간찰', '언간', '고목'] },
  { label: '⚖️ 소송과 하소연', query: '소지', desc: '관에 올린 소지', types: ['소지', '발괄', '상서', '청원서', '등장', '소장'] },
  { label: '📚 과거와 합격', query: '홍패', desc: '홍패 · 백패 · 시권', types: ['홍패', '백패', '시권'] },
];
// 유형 이름들에 걸리는 문서(편 소속) — 겹치는 유형은 한 번만
function docsOfTypes(types) {
  const out = [];
  const seen = new Set();
  for (const d of DOCS) {
    if (!d.ep || seen.has(d.id)) continue;
    const t = str(d.type);
    if (types.some((x) => t === x || t.includes(x))) {
      seen.add(d.id);
      out.push(d);
    }
  }
  return out;
}

// ── 빈칸(□) 색인 — 모듈 초기화 때 한 번만 만든다 ──────────────────────
// 엔진 코퍼스(문서 726건)는 메모리 안에서 한 번 조립하고, 빈칸 문서 목록·퀴즈 후보는
// scripts/build_kakao_index.mjs 가 구워 둔 data/kakao_index.json 을 지문(sha256) 대조 후 그대로 읽는다.
// 지문이 다르거나 파일이 없으면 그 자리에서 다시 만든다 — 느려질 뿐 답은 같다.
let _idx = null;
function index() {
  if (!_idx) {
    const typeCount = new Map();
    const yearCount = new Map();
    for (const d of DOCS) {
      if (!d.ep) continue;
      const t = str(d.type);
      if (t) typeCount.set(t, (typeCount.get(t) || 0) + 1);
      if (d.year) yearCount.set(d.year, (yearCount.get(d.year) || 0) + 1);
    }
    _idx = {
      corpus: buildCorpus(DOCS, docRef),
      cites: buildCitationCorpus(),
      pools: buildTermPools(DOCS, docRef, EPISODES),
      typeCount,
      yearCount,
      years: [...yearCount.keys()].sort((a, b) => a - b),
      themes: THEMES.map((t) => ({ ...t, n: docsOfTypes(t.types).length })),
    };
  }
  return _idx;
}

let _prepared;
function preparedIndex() {
  if (_prepared !== undefined) return _prepared;
  try {
    const p = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'kakao_index.json'), 'utf8'));
    _prepared = p && p.datasetSha256 === DATASET_SHA256 && p.boxes && Array.isArray(p.quiz) ? p : null;
  } catch {
    _prepared = null; // 파일이 없거나 깨졌다 — 직접 만든다
  }
  return _prepared;
}

// □가 있는 문서 목록(해설·범례 문구 속 기호는 빼고 센다) — '빈칸 추정 예시'가 늘 같은 문서를 고르도록 고정.
let _boxes = null;
function boxesIndex() {
  if (_boxes) return _boxes;
  const p = preparedIndex();
  _boxes = p && Array.isArray(p.boxes.rows) ? hydrateBoxes(p.boxes) : hydrateBoxes(computeBoxes());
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
  return parts.join(' · ') || '한국고문서자료관';
}
const ownerOf = (d) => {
  const ep = episodeOf(d);
  return clip((ep && (ep.collection || ep.holder)) || '한국고문서자료관', 22);
};
const docImage = (d) => {
  const ep = episodeOf(d);
  if (!ep || !ep.iiif) return SITE.brandImage;
  const refs = imageRefs(d, ep.iiif);
  return refs.image || refs.canvas || SITE.brandImage;
};
const docImageOf = (d) => (episodeOf(d) && episodeOf(d).iiif ? imageRefs(d, episodeOf(d).iiif).image || '' : '');
const yearOf = (d) => (d.year ? `${d.year}년` : '연도 미상');
const typeOf = (d) => str(d.type) || '옛 문서';
// 쉬운 이름 — 카드 제목·설명에는 이걸 쓰고, 원래 이름(홍패·고신)은 문서 자세히 보기에서 함께 보여 준다.
const easyOf = (d) => easyType(str(d.type));
const typeLabel = (d) => easyOf(d).easy;
const typeNote = (d) => easyOf(d).note;
// 제목에서 앞의 '1895년 '을 떼어 카드 제목에 연도를 따로 세운다.
const titleBare = (d) => str(d.title).replace(/^\d{4}년\s*/, '');
// 카드용 짧은 제목 — 한자 병기 괄호를 덜어 모바일 한 줄에 담는다(전문 보기에는 원제목을 그대로 쓴다).
const titleShort = (d) => str(titleBare(d).replace(/\([^)]{1,20}\)/g, ' ')).replace(/\s{2,}/g, ' ').trim();
const oneLiner = (d, max = 70) => clipSentence(d.summary || d.note || d.caption || d.title, max);
// 카드 제목은 한자 병기를 덜어 낸 짧은 제목 — 아이가 먼저 읽는 줄이라 한자 괄호를 접는다.
const cardTitle = (d) => `${yearOf(d)} · ${clip(titleShort(d), 34)}`;
const cardDesc = (d) => `${typeLabel(d)} — ${ownerOf(d)}\n${oneLiner(d, 52)}`;
const docRow = (d) => `${yearOf(d)} ${typeLabel(d)} — ${clip(titleBare(d), 34)}`;
// 문서 카드(단일) — 원문 이미지 + 전시·빈칸 버튼.
function docCardOf(d, { title, description } = {}) {
  const links = linksOf(d);
  const people = d.persons && d.persons.length ? `\n나온 사람: ${clip(d.persons.slice(0, 2).join(', '), 28)}` : '';
  return basicCard({
    title: title || cardTitle(d),
    description: description || `${typeLabel(d)} — ${ownerOf(d)}\n${oneLiner(d, 44)}${people}`.trim(),
    imageUrl: docImage(d),
    altText: `옛 문서 사진 ${docRef(d)} ${clip(titleBare(d), 30)}`,
    buttons: [
      button('사진 보기', 'webLink', { webLinkUrl: links.exhibit }),
      button('빈칸 맞히기', 'message', { messageText: `${docRef(d)} 빈칸 추정` }),
    ],
  });
}

// 캐러셀용 문서 카드 — 1:1 원문 이미지·연도·한 줄 설명·바로 실행 버튼 2개.
// 캐러셀 items 에는 basicCard 몸통(감싸는 키 없이)을 넣어야 한다.
function resultCard(d) {
  return basicCard({
    title: `${yearOf(d)} ${typeLabel(d)} — ${clip(titleShort(d), 18)}`,
    description: `${oneLiner(d, 44)}\n${ownerOf(d)}`,
    imageUrl: docImage(d),
    altText: `옛 문서 사진 ${docRef(d)} ${clip(titleShort(d), 24)}`,
    buttons: [
      button('자세히 보기', 'message', { messageText: docRef(d) }),
      button('빈칸 맞히기', 'message', { messageText: `${docRef(d)} 빈칸 추정` }),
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
      text: `「${clip(titleBare(d), 30)}」에는 빈칸(□)이 없어요.\n빈칸이 있는 다른 문서를 보려면 아래 「빈칸 구경」을 눌러 봐!`,
      slots: 0,
      high: 0,
    };
  }
  const rows = [
    `「${clip(titleBare(d), 30)}」에는 빈칸이 ${items.length}군데 있어요`,
    `${yearOf(d)} · ${typeLabel(d)}${field === 'read' ? ' · 사진이 흐려 못 읽은 자리' : ''}`,
    '',
  ];
  let high = 0;
  items.slice(0, 2).forEach((it, n) => {
    rows.push(`${n + 1}) ${it.line}번째 줄 ${it.col}번째 글자부터 ${it.run}글자 — ${readSnippet(it.snippet, 40)}`);
    const best = it.candidates[0];
    if (best) {
      if (best.confidence === '높음') high += 1;
      rows.push(`   AI가 고른 글자: ${best.text} (${confidenceWord(best.confidence).label})`);
      const alt = it.candidates[1];
      if (alt) rows.push(`   다른 후보: ${alt.text} (${confidenceWord(alt.confidence).label})`);
      const basis = best.rules && best.rules[0] ? str(best.rules[0].basis || '') : '';
      if (basis) rows.push(`   왜 그렇게 봤냐면 — ${clip(basis, 58)}`);
    } else {
      const why = it.unresolved_reason ? String(it.unresolved_reason.label || '').split(' — ')[0] : '근거 없음';
      rows.push(`   AI도 잘 모르겠대요 — ${clip(why, 40)} · 사람이 원문을 봐야 해요`);
    }
  });
  if (items.length > 2) rows.push(`…남은 ${items.length - 2}군데는 웹에서 근거와 함께 볼 수 있어요.`);
  rows.push('', '※ AI가 앞뒤 문장을 보고 빈칸(□)을 추측한 거예요. 실제 옛날 문서는 그대로 보존돼요!');
  return { text: rows.join('\n'), slots: items.length, high };
}

function lacunaCard(d, { slots, high, imageUrl } = {}) {
  const ep = episodeOf(d);
  const refs = ep && ep.iiif ? imageRefs(d, ep.iiif) : null;
  const original = imageUrl || (refs && refs.canvas) || SITE.brandImage;
  return basicCard({
    title: `빈칸 맞히기 — ${clip(titleBare(d), 24)}`,
    description: `${docRef(d)} · 빈칸 ${slots || 0}군데 · AI가 자신 있는 답 ${high || 0}개\n원문 □는 그대로 두고 AI는 후보만 붙였어요.`,
    imageUrl: original,
    altText: `옛 문서 사진 ${docRef(d)}`,
    buttons: [button('원본 사진', 'webLink', { webLinkUrl: original }), button('다른 예', 'message', { messageText: '빈칸 추정 예시' })],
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
const _quizMemo = new Map();
// 퀴즈 보관소 — '빈칸 자리 수 = 후보 길이'이고 신뢰도가 중간 이상인 자리만 모은 것.
// 평소에는 구워 둔 색인을 읽고(수 ms), 색인이 없을 때만 여기서 스캔한다.
let _quizLib = null;
function quizLibrary() {
  if (_quizLib) return _quizLib;
  const p = preparedIndex();
  if (p && p.quiz.length) {
    _quizLib = hydrateQuiz(p.quiz);
  } else {
    // 색인 파일이 없거나 지문이 다를 때 — 같은 계산을 여기서 한다(구운 것과 같은 결과).
    _quizLib = hydrateQuiz(computeQuiz(computeBoxes(), index()));
  }
  return _quizLib;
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
    quiz = { date: dayKey(now), idx, ref: pick.ref, doc: pick.doc, snippet: pick.snippet, correct: pick.correct, order, basis: pick.basis, confidence: pick.confidence, line: pick.at, run: pick.run };
  }
  _quizMemo.set(key, quiz);
  return quiz;
}
const CIRCLED = ['①', '②', '③'];

// ── 시대·일상어·소장처로 찾기 (v1.2) ──────────────────────────────────
const squashKey = (s) => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[\s\u00a0]+/g, '');
const epNum = (d) => Number(String((d && d.ep) || '').replace(/\D/g, '')) || 9999;
// 최신순(같은 해면 편 번호·순서) — 시대를 물었을 때 '요즘 것부터' 보여 준다
const byYearDesc = (a, b) => (b.year || 0) - (a.year || 0) || epNum(a) - epNum(b) || a.o - b.o;
const docsInRange = (from, to) => DOCS.filter((d) => d.ep && d.year && d.year >= from && d.year <= to);

// 범위 밖에서 가장 가까운 해(아래·위) — 문서가 없을 때 지어내지 않고 이걸 밝힌다.
function nearestYears(from, to) {
  const { years, yearCount } = index();
  const below = [...years].reverse().find((y) => y < from);
  const above = years.find((y) => y > to);
  return [
    below != null ? { year: below, n: yearCount.get(below), gap: from - below } : null,
    above != null ? { year: above, n: yearCount.get(above), gap: above - to } : null,
  ].filter(Boolean).sort((a, b) => a.gap - b.gap);
}

// 시대 하나 — '영조 때'(재위 1724–1776) · '17세기'(1601–1700) · '1800년대'(1800–1899).
function eraAnswer(period, remainder = '') {
  const { label, from, to } = period;
  const extra = trimTail(remainder || '');
  const span = `${from}~${to}년`;
  const when = period.kind === 'king' ? `${label} 임금님 때(${span})` : `${label}(${span})`;
  const blurb = period.kind === 'king' ? kingBlurb(label) : '';
  const docs = docsInRange(from, to);
  const hits = extra ? searchDocs({ query: extra, yearFrom: from, yearTo: to, scope: 'series', limit: 40 }) : null;

  if (hits && hits.hits.length) {
    const picked = hits.hits.map((i) => DOCS[i]).sort(byYearDesc).slice(0, LIMIT.listItems);
    return response({
      outputs: [
        simpleText(`‘${clip(extra, 16)}’ — ${when} 안에서 ${hits.total}장을 찾았어요!\n최신 것부터 ${picked.length}장을 골랐어요. 누르면 펼쳐져요.`),
        listCard({
          headerTitle: `${clip(label, 14)} · ${clip(extra, 14)}`,
          items: picked.map((d) => ({ title: `${yearOf(d)} — ${clip(titleShort(d), 22)}`, description: `${typeLabel(d)} · ${docRef(d)}`, messageText: docRef(d) })),
          buttons: [msgButton('빈칸 맞히기', `${docRef(picked[0])} 빈칸 추정`), webButton('웹에서 보기', SITE.studio)],
        }),
      ],
      quickReplies: [QUICK.quiz, QUICK.today, QUICK.theme, QUICK.help],
      intent: 'era',
    });
  }

  if (docs.length) {
    const picked = [...docs].sort(byYearDesc).slice(0, LIMIT.listItems);
    const head = extra
      ? `${when} 문서는 ${docs.length}장이지만, 그 안에서 ‘${clip(extra, 12)}’가 들어간 문서는 못 찾았어요.\n${when} 문서를 최신 것부터 보여 줄게요.`
      : `${when}에 적힌 옛 문서 ${docs.length}장이에요!${blurb ? `\n${label} 임금님은 ${blurb} 임금님이에요.` : ''}\n최신 것부터 ${picked.length}장을 골랐어요. 누르면 펼쳐져요.`;
    return response({
      outputs: [
        simpleText(head),
        listCard({
          headerTitle: `${clip(label, 16)} 문서 ${docs.length}장`,
          items: picked.map((d) => ({ title: `${yearOf(d)} — ${clip(titleShort(d), 22)}`, description: `${typeLabel(d)} · ${clip(ownerOf(d), 16)}`, messageText: docRef(d) })),
          buttons: [msgButton('빈칸 맞히기', `${docRef(picked[0])} 빈칸 추정`), webButton('웹에서 보기', SITE.studio)],
        }),
      ],
      quickReplies: [
        ...picked.slice(0, 2).map((d, i) => quickReply(`${i + 1}번 문서`, docRef(d))),
        QUICK.quiz, QUICK.today, QUICK.help,
      ],
      intent: 'era',
    });
  }

  // 그 시대에 문서가 없다 — 가장 가까운 해와 범위를 정직하게
  const near = nearestYears(from, to);
  const rows = [`${when}에 적힌 문서는 우리 보물창고 ${C.docs}장 가운데 없어요.`];
  if (near.length) {
    rows.push(`대신 가장 가까운 때는 ${near.map((n) => `${n.year}년(${n.n}장)`).join(' · ')}이에요.`);
    for (const n of near) {
      const rr = searchDocs({ yearFrom: n.year, yearTo: n.year, limit: 1 });
      if (rr.hits.length) rows.push(`· ${n.year}년 — ${docRow(DOCS[rr.hits[0]])}`);
    }
  } else {
    rows.push('이 보물창고에는 그 시기 문서가 없어요.');
  }
  rows.push('', `보물창고에는 ${C.span[0]}~${C.span[1]}년 문서가 있어요. 다른 임금님이나 세기도 골라 봐!`);
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [
      ...near.map((n) => quickReply(`${n.year}년`, `${n.year}년 문서`)),
      QUICK.timemachine,
      QUICK.today,
      QUICK.help,
    ],
    intent: 'era',
  });
}

// 일상어 하나 — '집 판 문서'는 옛 문서로 무엇인지 한 줄로 옮기고 그 계열 문서를 보여 준다.
function everydayAnswer(hit, said = '') {
  const { entry, word } = hit;
  const docs = docsOfTypes(entry.types);
  const seen = new Set(docs.map((d) => d.id));
  if (!docs.length) return null;
  const typeN = docs.length;
  // 유형만으로 너무 적으면(예: '노비' 3건) 본문에 그 말이 나오는 문서까지 넣고 몇 건인지 밝힌다.
  let widened = 0;
  if (typeN < 5) {
    const r = searchDocs({ query: word, scope: 'series', limit: 60 });
    for (const i of r.hits) {
      const d = DOCS[i];
      if (!d.ep || seen.has(d.id)) continue;
      seen.add(d.id);
      docs.push(d);
      widened += 1;
    }
  }
  docs.sort(byYearDesc);
  const byType = new Map();
  for (const d of docs) {
    const t = str(d.type);
    byType.set(t, (byType.get(t) || 0) + 1);
  }
  const top = [...byType].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  const g = entry.term ? glossaryLookup(entry.term) : null;
  const meaning = g && g.match === 'exact' ? str(g.meaning) : '';
  const lead = str(entry.lead).replace(/\([^)]*\)/g, '').trim();
  const leadTxt = clip(lead, 34);
  const rows = [`‘${clip(said || word, 16)}’ — 옛날엔 ${leadTxt}${hasBatchim(leadTxt) ? '이었어요' : '였어요'}.`];
  const keyType = entry.term || (top[0] && top[0][0]) || '';
  const note = keyType ? easyType(keyType).note : '';
  if (note && note.length <= 64) rows.push(`「${clip(keyType, 12)}」 — ${note}`);
  else if (meaning && meaning !== entry.lead && meaning.length <= 48) rows.push(`「${clip(keyType || entry.term, 12)}」 — ${meaning}`);
  rows.push('', `옛 문서 ${C.docs}장 가운데 ${docs.length}장을 찾았어요 — ${top.map(([t, n]) => `${t} ${n}장`).join(' · ')}.`);
  if (widened) rows.push(`(이 종류 ${typeN}장에, 본문에 ‘${clip(word, 10)}’가 나오는 문서 ${widened}장을 더했어요.)`);
  if (docs.length > 1) rows.push('최신 것부터 골랐어요. 카드를 눌러 펼쳐 봐!');
  const picked = docs.slice(0, 4);
  return response({
    outputs: [
      simpleText(rows.join('\n')),
      picked.length > 1 ? carousel(picked.map(resultCard)) : docCardOf(picked[0]),
    ],
    quickReplies: [
      ...picked.slice(0, 3).map((d, i) => quickReply(`${i + 1}번 문서`, docRef(d))),
      QUICK.lacunaExample, QUICK.quiz, QUICK.help,
    ],
    intent: 'everyday',
  });
}

// '관고 문서'처럼 유형 이름을 그대로 부르면 그 유형만 모아 최신순으로
function typeNameOf(said) {
  const m = trimTail(said).match(/^(.+?)\s*(?:문서|유형)\s*(?:들)?\s*$/);
  if (!m) return '';
  const name = str(m[1]).replace(/^(같은|그|이)\s+/, '');
  const known = index().typeCount;
  if (!name) return '';
  if (known.has(name)) return name;
  const cands = [...known.keys()].filter((k) => name.includes(k) || k.includes(name)).sort((a, b) => b.length - a.length);
  return cands.length === 1 ? cands[0] : '';
}
function typeAnswer(name) {
  const t = str(name);
  if (!t) return null;
  const docs = DOCS.filter((d) => d.ep && (str(d.type) === t || str(d.type).includes(t)));
  if (!docs.length) return null;
  docs.sort(byYearDesc);
  const g = glossaryLookup(t);
  const meaning = g && g.match === 'exact' && str(g.meaning) !== t ? str(g.meaning) : '';
  const picked = docs.slice(0, LIMIT.listItems);
  const rows = [`‘${clip(t, 16)}’ 문서는 모두 ${docs.length}장이에요.`];
  const note = easyType(t).note;
  if (note) rows.push(`「${clip(t, 14)}」 — ${note}`);
  else if (meaning && meaning.length <= 48) rows.push(`「${clip(t, 14)}」 — ${meaning}`);
  rows.push('', '최신 것부터 골랐어요. 눌러서 펼쳐 봐!');
  return response({
    outputs: [
      simpleText(rows.join('\n')),
      listCard({
        headerTitle: `${clip(t, 18)} ${docs.length}장`,
        items: picked.map((d) => ({ title: `${yearOf(d)} — ${clip(titleShort(d), 22)}`, description: `${ownerOf(d)} · ${docRef(d)}`, messageText: docRef(d) })),
        buttons: [msgButton('빈칸 맞히기', `${docRef(picked[0])} 빈칸 추정`), webButton('웹에서 보기', SITE.studio)],
      }),
    ],
    quickReplies: [
      ...picked.slice(0, 2).map((d, i) => quickReply(`${i + 1}번 문서`, docRef(d))),
      QUICK.quiz, QUICK.today, QUICK.help,
    ],
    intent: 'type',
  });
}

// 소장처·가문·지역·종류(문중·사찰·서원·마을·향교·박물관)로 읽는다
function holderTarget(q) {
  const raw = squashKey(q);
  if (!raw) return null;
  const kindKey = KIND_ALIAS[raw] || KIND_ALIAS[raw.replace(/(문서|자료|서류|들)$/g, '')] || '';
  if (kindKey && KINDS.includes(kindKey)) return { mode: 'kind', value: kindKey, key: raw };
  const regions = new Set(EPISODES.map((e) => e.region).filter((r) => r && r !== '여러 지역' && r !== '기타'));
  if (regions.has(raw)) return { mode: 'region', value: raw, key: raw };
  const core = raw.replace(/종가|문중|고택|댁|가문|집안|소장처|문서|자료|서류/g, '');
  for (const key of [raw, core]) {
    if (!key || key.length < 2) continue;
    const hits = EPISODES.filter((e) => squashKey(e.collection).includes(key) || squashKey(e.holder).includes(key));
    if (hits.length) return { mode: 'clan', value: key, episodes: hits, key: raw };
  }
  return null;
}
function holderAnswer(target) {
  const eps = (target.episodes || EPISODES.filter((e) => (target.mode === 'region' ? e.region === target.value : e.kind === target.value)))
    .slice()
    .sort((a, b) => (b.docs || 0) - (a.docs || 0) || String(a.ep).localeCompare(String(b.ep)));
  if (!eps.length) return null;
  // 같은 집안이 여러 편에 나뉘어 있어도 '간직한 곳'은 한 곳으로 묶는다(카드가 같은 이름으로 겹치지 않게).
  const byPlace = new Map();
  for (const e of eps) {
    const key = e.collection || e.title || e.ep;
    const cur = byPlace.get(key);
    if (cur) {
      cur.docs += e.docs || 0;
      cur.eps.push(e.ep);
    } else {
      byPlace.set(key, { title: key, kind: e.kind, region: e.region, docs: e.docs || 0, eps: [e.ep], ep: e.ep });
    }
  }
  const places = [...byPlace.values()].sort((a, b) => b.docs - a.docs || String(a.ep).localeCompare(String(b.ep)));
  const placeN = places.length;
  const docN = places.reduce((s, p) => s + p.docs, 0);
  const head = target.mode === 'clan'
    ? `‘${clip(target.value, 16)}’ — 문서를 간직한 곳 ${placeN}곳 · 옛 문서 ${docN}장이에요.${eps.length > placeN ? ` (문서 묶음 ${eps.length}개)` : ''}\n문중·종가가 간직한 문서는 임명장·분재기·편지가 한 묶음으로 남아요.`
    : target.mode === 'region'
      ? `${target.value} 지역 문중·마을 문서 — 간직한 곳 ${placeN}곳 · 옛 문서 ${docN}장이에요.\n한 고장의 집안들이 남긴 문서를 모아 봤어요.`
      : `${target.value} 문서 — 간직한 곳 ${placeN}곳 · 옛 문서 ${docN}장이에요.`;
  return response({
    outputs: [
      simpleText(head),
      listCard({
        headerTitle: `${clip(target.value, 16)} 간직한 곳 ${placeN}곳`,
        items: places.slice(0, LIMIT.listItems).map((p) => ({
          title: clip(p.title, 40),
          description: `${p.kind || '옛 집안'} · ${p.region || '지역 미상'} · 옛 문서 ${p.docs}장`,
          messageText: p.ep,
        })),
        buttons: [msgButton('인기 질문', '인기 질문'), webButton('전시관 열기', SITE.exhibit)],
      }),
    ],
    quickReplies: [QUICK.quiz, QUICK.theme, QUICK.today, QUICK.help],
    intent: 'holder',
  });
}

// 빈 결과일 때 — 비슷한 유형·용어·인물·소장처를 자동으로 골라 낸다(지어내지 않고, 데이터에 있는 이름만).
function suggestionsFor(q) {
  const key = squashKey(q);
  const out = [];
  const seen = new Set();
  if (!key) return out;
  const push = (title, description, messageText, weight) => {
    if (!messageText || seen.has(messageText)) return;
    seen.add(messageText);
    out.push({ title: clip(title, 40), description: clip(description, 60), messageText, weight });
  };
  for (const [type, n] of index().typeCount) {
    const t = squashKey(type);
    if (t === key) continue;
    if (t.includes(key) || key.includes(t)) push(type, `문서 종류 · 옛 문서 ${n}장`, `${type} 문서`, 40 + t.length);
  }
  // 글자 겹침 — '서찰'↔'간찰', '지폐'↔'지패'처럼 한두 글자만 틀린 말도 용어 사전에서만 받아 준다
  // (문서 유형까지 글자로 맞추면 '금관'→'관고' 같은 헛제안이 늘어난다).
  const keyChars = new Set([...key]);
  for (const g of GLOSSARY_TERMS) {
    const t = squashKey(g.term);
    if (t === key) continue;
    if (t.includes(key) || squashKey(g.meaning).includes(key)) {
      push(g.term, `낱말 뜻 · ${g.meaning}`, g.term, 30 + t.length);
      continue;
    }
    if (keyChars.size < 2 || t.length !== keyChars.size) continue;
    const tc = [...t];
    let shared = 0;
    let pos = 0;
    [...key].forEach((ch, i) => {
      if (tc.includes(ch)) shared += 1;
      if (tc[i] === ch) pos += 1;
    });
    // 같은 자리에 오는 글자가 하나도 없으면 다른 낱말이다('지폐'→'교지' 같은 헛제안 금지)
    if (!pos) continue;
    const ratio = shared / keyChars.size;
    const need = keyChars.size === 2 ? 0.34 : 0.5;
    if (ratio >= need) push(g.term, `낱말 뜻 · ${g.meaning}`, g.term, 20 + pos * 6 + shared * 2 - Math.abs(t.length - keyChars.size));
  }
  for (const [name] of DATA.people) {
    if (name && key.length >= 2 && squashKey(name).includes(key)) push(name, '인물', name, 20);
  }
  for (const e of EPISODES) {
    if (key.length >= 2 && squashKey(e.collection).includes(key)) push(e.collection, `간직한 곳 · 옛 문서 ${e.docs}장`, e.ep, 10);
  }
  for (const r of new Set(EPISODES.map((e) => e.region).filter(Boolean))) {
    if (r !== '여러 지역' && r !== '기타' && key.length >= 1 && squashKey(r).includes(key)) push(`${r} 지역`, '지역', r, 5);
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, 5);
}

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
// '힌트' — 정답을 가리고 근거만 ("퀴즈 2 힌트", "힌트 보기", "💡 힌트 보기")
const RE_QUIZ_HINT = /^(?:퀴즈\s*(\d{1,2})\s*)?[^\p{L}\p{N}]*(?:힌트|hint)(?:\s*보기)?\s*$/iu;
const RE_QUIZ = /퀴즈|문제\s*내|맞히|맞혀|도전/;
const RE_TM = /타임\s*머신|시간\s*여행/;
const RE_GALLERY = /계약서.{0,4}합격증|합격증.{0,4}계약서|옛날\s*계약서|계약서\s*구경|합격증\s*구경/;
const RE_LACUNA = /빈\s*칸|빈자리|빈\s*자리|□|▢|훼손|복원|추정|가려|지워|판독\s*안|못\s*읽/;
const RE_GLOSSARY = /용어|뜻|의미|사전|서식|해설|설명|무슨\s*문서|어떤\s*문서|란\b|이란/;
const RE_HELP = /^(도움말|도움|사용법|메뉴|시작|처음|처음이야|처음이에요|처음왔어|안녕|안녕하세요|하이|help|hello|hi|뭐야|뭐냐|뭐임|누구야|누구세요|소개|소개해줘|뭐\s*할\s*수\s*있.*|무엇을\s*할\s*수\s*있.*|기능.*)$/i;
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
  lacunaExample: quickReply('🕳️ 빈칸 구경', '빈칸 추정 예시'),
  today: quickReply('✨ 오늘의 문서', '오늘의 재미있는 옛날 문서'),
  quiz: quickReply('🧩 빈칸 퀴즈', '빈칸 맞히기 퀴즈'),
  help: quickReply('❓ 사용법', '도움말'),
  studio: quickReply('🏛️ 체험실 열기', '웹 체험실'),
  timemachine: quickReply('👑 타임머신', '조선 왕조 타임머신'),
  gallery: quickReply('🏠 계약서 구경', '옛날 계약서·합격증 구경'),
  marriage: quickReply('💌 혼인 문서', '혼인 문서'),
  gosin: quickReply('📖 고신이 뭐야', '고신이 뭐야'),
  people: quickReply('📜 이언적 문서', '이언적'),
  popular: quickReply('인기 질문', '인기 질문'),
  theme: quickReply('테마로 찾기', '테마로 찾기'),
};

const commonQuick = (skip = []) => [QUICK.quiz, QUICK.today, QUICK.gallery, QUICK.studio, QUICK.help].filter((q) => !skip.includes(q.label));

// ── 의도별 응답 ────────────────────────────────────────────────────────
// 처음 온 사람이 "무엇을 눌러 볼 수 있는지" 바로 알 수 있게: 다정한 인사 + 호기심 목록 + 바로가기 6개.
function helpAnswer({ now }) {
  const intro = [
    '안녕! 나는 옛 문서를 보여 주는 「고문서 한 장」이야 📜',
    '',
    `${C.span[0]}년부터 ${C.span[1]}년까지 옛 문서 ${C.docs}장을 모아 두었어. 글자가 닳아 사라진 빈칸(□)에는 무슨 글자가 들어갈지 AI가 맞혀 보기도 하지!`,
    '아래 버튼을 눌러서 놀아 봐. 궁금한 낱말을 그냥 쳐도 돼!',
  ].join('\n');
  const list = listCard({
    headerTitle: '이렇게 놀아 봐요',
    items: [
      { title: '🧩 빈칸 맞히기 퀴즈', description: '빈칸에 들어갈 글자를 맞혀 봐요', messageText: '빈칸 맞히기 퀴즈' },
      { title: '👑 조선 왕조 타임머신', description: '임금님 시대마다 다른 문서를 구경해요', messageText: '조선 왕조 타임머신' },
      { title: '🏠 옛날 계약서·합격증 구경', description: '집 산 계약서, 과거 합격증을 구경해요', messageText: '옛날 계약서·합격증 구경' },
      { title: '✨ 오늘의 재미있는 옛날 문서', description: '오늘은 어떤 문서가 나올까요?', messageText: '오늘의 재미있는 옛날 문서' },
      { title: '🕳️ 빈칸(□) 뚫린 문서 보기', description: 'AI가 빈칸에 들어갈 글자를 맞혀요', messageText: '빈칸 추정 예시' },
    ],
    buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
  });
  void now;
  return response({
    outputs: [simpleText(intro), list],
    quickReplies: [
      quickReply('🧩 빈칸 퀴즈', '빈칸 맞히기 퀴즈'),
      quickReply('👑 타임머신', '조선 왕조 타임머신'),
      quickReply('🏠 계약서 구경', '옛날 계약서·합격증 구경'),
      quickReply('✨ 오늘의 문서', '오늘의 재미있는 옛날 문서'),
      quickReply('🏛️ 체험실 열기', '웹 체험실'),
      quickReply('❓ 사용법', '도움말'),
    ],
    intent: 'help',
  });
}

function studioAnswer() {
  return response({
    outputs: [guideCard({
      title: '고문서 한 장 · 웹 놀이터',
      description: '브라우저에서 옛 문서 사진과 읽은 글, 오늘 말 번역을 나란히 볼 수 있어요. 빈칸에 들어갈 글자를 AI가 왜 골랐는지도 보여 줘요. 1분이면 끝나요!',
      buttons: [webButton('1분 체험실', SITE.studio), webButton('전시관', SITE.exhibit), webButton('3D 전시관', SITE.gallery3d)],
    })],
    quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.quiz, QUICK.help],
    intent: 'studio',
  });
}

// 인기 질문·테마 — 모바일에서 가장 읽기 깔끔한 listCard. 항목을 누르면 그 발화가 그대로 나간다.
function browseAnswer(kind = 'popular') {
  const popular = {
    header: '요즘 많이 눌러 본 것',
    lead: '처음 왔으면 이 중에 하나만 눌러 봐. 누르는 즉시 답이 나가!',
    items: [
      { title: '🧩 빈칸 맞히기 퀴즈', description: '빈칸에 들어갈 글자를 맞혀 봐요', messageText: '빈칸 맞히기 퀴즈' },
      { title: '👑 조선 왕조 타임머신', description: '임금님 시대 문서를 골라 볼까요?', messageText: '조선 왕조 타임머신' },
      { title: '🏠 옛날 계약서 구경', description: '집 산 계약서·합격증을 구경해요', messageText: '옛날 계약서·합격증 구경' },
      { title: '💌 혼인 문서', description: '혼인 약속 편지·재산 문서 모아 보기', messageText: '혼인 문서' },
      { title: '✨ 오늘의 옛 문서', description: '오늘은 어떤 문서가 나올까요?', messageText: '오늘의 재미있는 옛날 문서' },
    ],
    buttons: [msgButton('테마로 찾기', '테마로 찾기'), webButton('1분 체험실', SITE.studio)],
  };
  const theme = {
    header: '테마로 찾기',
    lead: '궁금한 주제를 고르면 그 주제 옛 문서를 카드로 모아 줄게!',
    // 개수는 데이터에서 센다(색인) — 문서가 늘면 숫자도 따라간다.
    items: index().themes.map((t) => ({ title: t.label, description: `${t.desc} · ${t.n}장`, messageText: t.query })),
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
    `오늘의 옛 문서 — ${yearOf(d)} ${typeLabel(d)}`,
    typeNote(d),
    '',
    oneLiner(d, 110),
  ];
  if (d.translation) rows.push('', `옛말을 오늘 말로: ${clip(d.translation, 120)}`);
  return response({
    outputs: [
      docCardOf(d, {
        title: `오늘의 옛 문서 — ${yearOf(d)} ${typeLabel(d)}`,
        description: `${typeNote(d)}\n${oneLiner(d, 44)}`,
      }),
      simpleText(rows.join('\n')),
    ],
    quickReplies: [
      quickReply('🧩 빈칸 퀴즈', '빈칸 맞히기 퀴즈'),
      quickReply('🕳️ 빈칸 맞히기', `${docRef(d)} 빈칸 추정`),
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
  const meaning = str(g.meaning || '');
  const easy = easyType(g.term);
  const first = (easy.matched ? easy.note : '') || meaning;
  const rows = [`「${clip(g.term, 20)}」`];
  if (first) rows.push('', /[.!?]$/.test(first) ? first : `${first}이에요.`);
  const guide = g.read_guide || (g.match === 'guide' ? g.meaning : '');
  if (guide && str(guide) !== first) rows.push('', `읽는 법 — ${clip(guide, 150)}`);
  const ex = examplesOfType(g.term, 3);
  if (ex.length) {
    rows.push('', `이런 문서도 있어요 — 옛 문서 ${C.docs}장 가운데 ${ex.length}장을 골랐어요.`);
  } else {
    rows.push('', g.match === 'exact' ? '다른 낱말도 물어봐!' : '물어본 말과 가장 가까운 낱말이에요. 다른 낱말로도 물어봐!');
  }
  const list = ex.length > 1
    ? listCard({
      headerTitle: `${clip(g.term, 14)} 문서`,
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
    '「고문서 한 장」에는 이런 게 들어 있어요',
    '',
    `· 옛 문서 ${C.docs}장 — ${C.episodes}개 묶음(편)으로 나눠 두었어요`,
    `· 문서를 간직한 곳 ${C.collections}곳 · ${C.span[0]}~${C.span[1]}년 문서`,
    `· 옛사람 이름 ${C.people}명 · 한자 ${C.hanja.toLocaleString('en-US')}자`,
    `· 문서 종류 ${C.types}가지 · 원문에서 가져온 문장 ${C.quotes_series}곳`,
    `· 빈칸(□)이 있는 문서 ${ov.docs}장 — 빈칸 ${ov.slots}군데`,
    '',
    '출처: 한국학중앙연구원 한국고문서자료관',
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [QUICK.quiz, QUICK.lacunaExample, QUICK.today, QUICK.popular, QUICK.help],
    intent: 'stats',
  });
}

// 연도로 물었을 때 — 그 해에 적힌 문서를 목록 카드로 보여 주고, 없으면 가장 가까운 해를 밝힌다(지어내지 않는다).
function yearAnswer(year) {
  const r = searchDocs({ yearFrom: year, yearTo: year, limit: LIMIT.listItems });
  if (r.hits.length) {
    const docs = r.hits.map((i) => DOCS[i]);
    const head = r.total === docs.length
      ? `${year}년에 적힌 옛 문서 ${r.total}장을 모았어요.`
      : `${year}년에 적힌 옛 문서 ${r.total}장 가운데 ${docs.length}장을 골랐어요.`;
    return response({
      outputs: [
        simpleText(`${head}\n목록을 누르면 그 문서를 펼쳐 볼 수 있어요.`),
        listCard({
          headerTitle: `${year}년 문서`,
          items: docs.map((d) => ({ title: `${typeLabel(d)} — ${clip(titleBare(d), 24)}`, description: `${ownerOf(d)} · ${docRef(d)}`, messageText: docRef(d) })),
          buttons: [msgButton('빈칸 맞히기', `${docRef(docs[0])} 빈칸 추정`), webButton('웹에서 보기', SITE.studio)],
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
  const rows = [`${year}년에 적힌 문서는 우리 보물창고 ${C.docs}장 가운데 없어요.`, `대신 가장 가까운 해는 ${near.map((y) => `${y}년`).join(' · ')}이에요.`];
  for (const y of near) {
    const rr = searchDocs({ yearFrom: y, yearTo: y, limit: 2 });
    rows.push(`· ${y}년 ${rr.total}장` + rr.hits.map((i) => ` — ${docRow(DOCS[i])}`).join(''));
  }
  rows.push('', `보물창고에는 ${C.span[0]}~${C.span[1]}년 문서가 있어요. 다른 해로 물어보거나 「오늘의 옛 문서」를 눌러 봐!`);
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
    `「${clip(ep.title, 40)}」 — 옛 문서 ${ep.docs}장을 모은 묶음이에요`,
    '',
    `${ownerOf(first)}에 있어요${years.length ? ` · ${years[0]}~${years[years.length - 1]}년` : ''}`,
  ];
  if (ep.purpose) rows.push('', clipSentence(ep.purpose, 150));
  rows.push('', '문서 목록을 누르면 그 문서를 펼쳐 볼 수 있어요.');
  const list = listCard({
    headerTitle: `문서 ${ep.docs}장 중 ${Math.min(LIMIT.listItems, docs.length)}장`,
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
  const ep = episodeOf(d);
  const rows = [
    `「${clip(titleBare(d), 40)}」 — ${typeLabel(d)}`,
    typeNote(d),
    `(${docRef(d)} · ${str(d.type) || '옛 문서'})`,
    '',
    `누가 — ${whoOf(d, ep)}`,
    `언제 — ${whenOf(d)}`,
    `왜 — ${whyOf(d, ep)}`,
    '',
    `지금은 ${ownerOf(d)}${hasBatchim(ownerOf(d)) ? '이' : '가'} 간직하고 있어요.`,
  ];
  const tail = d.review ? '사람이 원본과 하나하나 맞춰 본 문서예요.' : '아직 사람이 원본과 맞춰 보지 않은 초안이에요. 인용할 땐 사진도 같이 봐 주세요.';
  const translation = d.translation ? `옛말을 오늘 말로: ${clipSentence(d.translation, 100)}` : '';
  // 모바일에서 접히지 않게 520자 안에서 — 넘치면 번역 줄부터 덜어낸다
  if (translation && rows.join('\n').length + translation.length + tail.length + 4 <= 505) rows.push('', translation);
  rows.push('', tail);
  const chips = [
    quickReply('🕳️ 빈칸 맞히기', `${docRef(d)} 빈칸 추정`),
    ...relatedChips(d),
    ...otherInEpisodeChips(d),
    QUICK.studio,
    QUICK.help,
  ];
  return response({
    outputs: [docCardOf(d), simpleText(rows.join('\n'))],
    quickReplies: chips.slice(0, LIMIT.quickReplies),
    intent: 'doc',
  });
}

// 누가 · 언제 · 왜 — 카톡 한 화면에서 문서의 앞뒤가 잡히게 하는 세 줄.
const hasBatchim = (s) => {
  const t = String(s || '').replace(/\s*\(.*$/, '').trim();
  const ch = [...t].pop() || '';
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : false;
};
function whoOf(d, ep) {
  if (d.persons && d.persons.length) {
    const names = d.persons.slice(0, 2);
    const josa = hasBatchim(names[names.length - 1]) ? '이' : '가';
    return clip(`${names.join(' · ')}${josa} 남긴 ${typeLabel(d)}`, 46);
  }
  if (ep && ep.collection) {
    const josa = hasBatchim(ep.collection) ? '이' : '가';
    const holderLine = !ep.kind || ep.kind === '문중' ? `${ep.collection} 집안이 간직한 ${typeLabel(d)}` : `${ep.collection}${josa} 간직한 ${typeLabel(d)}`;
    return clip(holderLine, 46);
  }
  return `${typeLabel(d)} — 누가 쓴지는 기록에 없어요`;
}
function whenOf(d) {
  if (!d.year) return '연도 미상 — 원문에 날짜가 없거나 아직 읽지 못했어요';
  const r = reignOf(d.year);
  return r ? `${d.year}년 · ${r.name} 임금님 ${r.n}` : `${d.year}년`;
}
function whyOf(d, ep) {
  // 문서 자체의 한 줄 요약 → 자세한 해제 → 편의 기획 의도 순으로 고른다
  const src = d.summary || d.note || (ep && ep.purpose) || d.caption || '';
  const s = clipSentence(src, 90);
  return s || '문서 목적이 기록에 적혀 있지 않아요 — 원문을 함께 봐야 합니다';
}
// 그 해가 어느 왕의 몇 년인가 (즉위년 = 원년 관례 — 영조 52년 = 1776년)
function reignOf(year) {
  for (const [name, from, to] of KINGS) {
    if (year >= from && year <= to) {
      const n = year - from;
      return { name, n: n === 0 ? '즉위년' : `${n}년` };
    }
  }
  return null;
}
// 문맥형 칩 — 같은 시대(십 년 단위)와 같은 유형으로 기어가며 보게 한다.
function relatedChips(d) {
  const out = [];
  if (d.year) out.push(quickReply('같은 시대 문서', `${Math.floor(d.year / 10) * 10}년대 문서`));
  if (str(d.type)) out.push(quickReply('같은 종류 문서', `${str(d.type)} 문서`));
  return out;
}

function searchAnswer(query, { scope = 'series', lead = '' } = {}) {
  const q = trimTail(query);
  const r = searchDocs({ query: q, scope, limit: 4 });
  if (!r.hits.length) return noResultAnswer(q);
  const docs = r.hits.map((i) => DOCS[i]);
  const head = r.mode === 'any'
    ? `‘${clip(q, 20)}’가 모두 들어간 문서는 없어서, 낱말이 겹치는 ${r.total}장을 찾았어요.`
    : lead
      ? `${clip(lead, 60)}\n‘${clip(q, 16)}’ 옛 문서 ${r.total}장 가운데 ${docs.length}장을 골랐어요.`
      : r.total === 1
        ? `‘${clip(q, 20)}’ 옛 문서 1장을 찾았어요!`
        : `‘${clip(q, 20)}’ 옛 문서 ${r.total}장 가운데 ${docs.length}장을 골랐어요.`;
  const chips = docs.slice(0, 3).map((d, i) => quickReply(`${i + 1}번 문서`, docRef(d)));
  const tail = [QUICK.quiz, QUICK.lacunaExample, QUICK.help];
  // 결과가 1건이면 캐러셀을 쓰지 않는다(캐러셀은 2장 이상일 때만).
  if (docs.length === 1) {
    const d = docs[0];
    return response({
      outputs: [
        docCardOf(d),
        simpleText(`${head}\n${oneLiner(d, 80)}\n\n카드를 눌러도 되고, 아래 버튼을 눌러도 돼요.`),
      ],
      quickReplies: [quickReply('🕳️ 빈칸 맞히기', `${docRef(d)} 빈칸 추정`), ...tail],
      intent: 'search',
    });
  }
  return response({
    outputs: [
      simpleText(`${head}\n카드를 옆으로 넘겨 보면서 궁금한 문서를 눌러 봐!`),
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
          outputs: [lacunaCard(d, r), simpleText(`${r.text}\n\n${ep.ep} 묶음 문서 ${ep.docs}장 가운데 빈칸이 있는 문서는 ${others}장이에요. 문서 번호를 붙이면 그 문서만 봐요(예: “${docRef(d)} 빈칸 추정”).`)],
          quickReplies: [quickReply('다른 빈칸 문서', '빈칸 추정 예시'), QUICK.today, QUICK.quiz, QUICK.help],
          intent: 'lacuna',
        });
      }
    }
    return response({
      outputs: [simpleText(`「${clip(ep.title, 34)}」 문서 ${ep.docs}장에는 빈칸(□)이 없어요.\n다른 묶음이나 「빈칸 구경」으로 볼 수 있어요.`)],
      quickReplies: commonQuick(),
      intent: 'lacuna',
    });
  }

  // 3) 문서 없이 □가 든 한문을 직접 준 경우(짧게) — id 없이 text만
  const raw = str(params.text || '');
  const hanjaOnly = /^[\u3400-\u9FFF\uF900-\uFAFF□▢\s·.,:;!?()（）「」『』]+$/.test(raw);
  if (raw && hanjaOnly && raw.includes('□') && raw.length <= 120) {
    const items = analyzeDocument({ doc: { ep: 'TEXT', o: 1, title: '직접 입력한 한문', type: '', year: null, read: '', original: raw, viewer: '', img: '' }, key: '직접 입력', field: 'original', corpus: index().corpus, cites: index().cites, iiif: '', pools: index().pools });
    const real = items.filter((it) => !it.legend);
    const rows = [`보내주신 한문에서 빈칸(□) ${real.length}군데를 찾았어요.`, clip(raw, 60), ''];
    real.slice(0, 2).forEach((it, n) => {
      const best = it.candidates[0];
      rows.push(`${n + 1}) ${readSnippet(it.snippet, 34)}`);
      rows.push(best ? `   AI가 고른 글자: ${best.text} (${confidenceWord(best.confidence).label})` : '   AI도 잘 모르겠대요 — 사진을 보고 사람이 읽어야 해요');
    });
    rows.push('', '※ AI가 앞뒤 문장을 보고 빈칸(□)을 추측한 거예요. 실제 옛날 문서는 그대로 보존돼요!');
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
      outputs: [simpleText('빈칸(□)이 있는 문서를 못 찾았어요. “EP.145#1 빈칸 추정”처럼 문서 번호를 붙여 봐!')],
      quickReplies: commonQuick(),
      intent: 'lacuna',
    });
  }
  const r = lacunaReport(pick, deadline);
  if (r.timeout) return timeoutAnswer();
  const ov = boxesIndex();
  return response({
    outputs: [
      lacunaCard(pick, r),
      simpleText(`${r.text}\n\n우리 보물창고 옛 문서 ${C.docs}장 가운데 ${ov.docs}장에 빈칸이 ${ov.slots}군데 있어요. 문서 번호를 붙이면 그 문서만 봐!`),
    ],
    quickReplies: [quickReply('다른 예시', '빈칸 추정 예시'), QUICK.quiz, QUICK.today, QUICK.help],
    intent: 'lacuna',
  });
}

// ── 오늘의 빈칸 퀴즈 ────────────────────────────────────────────────────
// ── 오늘의 빈칸 퀴즈 — 게임처럼 다정하게 ─────────────────────────────────
function quizAnswer({ now, idx = 1 }) {
  const q = quizOf(now, idx);
  if (!q) {
    return response({
      outputs: [simpleText('오늘은 낼 퀴즈를 못 찾았어요. 대신 「빈칸 구경」으로 옛 문서를 보여 줄게!')],
      quickReplies: [QUICK.lacunaExample, QUICK.today, QUICK.help],
      intent: 'quiz',
    });
  }
  const meta = [q.doc.year ? `${q.doc.year}년` : '연도 미상', typeLabel(q.doc)].filter(Boolean).join(' · ');
  const rows = [
    `🧩 오늘의 빈칸 맞히기 퀴즈${q.idx > 1 ? ` #${q.idx}` : ''}!`,
    '',
    `「${clip(titleShort(q.doc), 26)}」 · ${meta}`,
    q.snippet,
    '',
    '빈칸(□)에 들어갈 글자는 무엇일까요?',
    q.order.map((t, i) => `${CIRCLED[i]} ${t}`).join('   '),
    '',
    '마음속으로 ㄱㄱ! 고르면 왜 그런지도 알려 줄게.',
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [
      ...q.order.map((t, i) => quickReply(`${CIRCLED[i]} ${t}`, `퀴즈 ${q.idx} 정답 ${t}`)),
      quickReply('정답 보기', `퀴즈 ${q.idx} 정답`),
      quickReply('💡 힌트 보기', `퀴즈 ${q.idx} 힌트`),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'quiz',
  });
}

// 힌트 — 정답 글자는 가리고 '힌트 요정'이 앞뒤 뜻만 짚어 준다.
// 근거 문장에 정답 글자가 섞여 있으면 그 글자만 □ 로 가린다 — 힌트가 답을 입에 넣어 주면 안 된다.
function sanitizeHint(text, answer) {
  let s = str(text);
  for (const ch of [...str(answer)]) {
    if (!ch) continue;
    s = s.split(ch).join('□');
  }
  return s;
}
function quizHint({ now, idx = 1 }) {
  const q = quizOf(now, idx);
  if (!q) return quizAnswer({ now, idx });
  const basis = sanitizeHint(q.basis, q.correct);
  const howMany = [...str(q.correct)].length;
  const rows = [
    `💡 힌트 요정: 여기 빈칸 앞뒤 내용을 보면 이런 뜻이 들어가야 해요!${q.idx > 1 ? ` (문제 #${q.idx})` : ''}`,
    '',
    basis ? `“${clip(basis, 140)}”` : '“이 자리는 AI도 뚜렷한 규칙을 못 찾았어. 앞뒤 글자와 문서 연도를 살펴봐!”',
    '',
    `(자리는 ${q.line}, ${howMany}글자 · AI도 ${confidenceWord(q.confidence).label})`,
    '',
    '정답 글자는 비밀이야! 아래에서 다시 골라 봐.',
    q.order.map((t, i) => `${CIRCLED[i]} ${t}`).join('   '),
  ];
  return response({
    outputs: [simpleText(rows.join('\n'))],
    quickReplies: [
      ...q.order.map((t, i) => quickReply(`${CIRCLED[i]} ${t}`, `퀴즈 ${q.idx} 정답 ${t}`)),
      quickReply('정답 보기', `퀴즈 ${q.idx} 정답`),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'quiz-hint',
  });
}

function quizCheck({ now, idx = 1, answer = '', reveal = false }) {
  const q = quizOf(now, idx);
  if (!q) return quizAnswer({ now, idx });
  const picked = str(answer);
  const right = picked === q.correct;
  const what = `「${clip(titleShort(q.doc), 26)}」 ${q.line} — ${q.snippet}`;
  const rows = [];
  if (reveal) {
    rows.push(`정답은 ‘${q.correct}’. 왜 그런지 같이 보자!`, '', what);
  } else if (right) {
    rows.push(`🎉 정답이야! 정말 잘했어 👏 빈칸에 들어갈 글자, 바로 ‘${q.correct}’!`, '', what);
  } else {
    rows.push(`아쉬워! 정답은 ‘${q.correct}’. 고른 답은 ‘${clip(picked, 6)}’이었어.`, '괜찮아, 다음엔 맞힐 수 있어! 💪', '', what);
  }
  if (q.basis) rows.push('', '이렇게 풀면 돼요', `· ${clip(q.basis, 110)}`, '· 빈칸 앞뒤 글자와 문서에 적힌 때(연도)를 함께 보면 답이 보여요.');
  rows.push('', '※ AI가 앞뒤 문장을 보고 빈칸(□)을 추측한 거예요. 실제 옛날 문서는 그대로 보존돼요!');
  return response({
    outputs: [simpleText(rows.join('\n')), docCardOf(q.doc)],
    quickReplies: [
      quickReply('다음 문제', `오늘의 빈칸 퀴즈 ${q.idx + 1}`),
      quickReply('🕳️ 빈칸 맞히기', `${q.ref} 빈칸 추정`),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'quiz-answer',
  });
}

// ── 새 놀이 입구 — 타임머신 · 옛날 계약서 구경 ───────────────────────────
// 👑 임금님을 골라 그 시절 문서로 가는 카드. 숫자는 데이터에서 센다(지어내지 않는다).
function timemachineAnswer() {
  const all = KINGS.map(([name, from, to]) => ({ name, from, to, n: docsInRange(from, to).length, blurb: kingBlurb(name) }));
  const byName = new Map(all.map((k) => [k.name, k]));
  // 문서가 있는 임금님만 세운다 — '0장' 카드는 누르면 빈손이 되니 넣지 않는다.
  const kings = TIME_KINGS.map((name) => byName.get(name)).filter((k) => k && k.n > 0).slice(0, 5);
  for (const k of [...all].sort((a, b) => b.n - a.n)) {
    if (kings.length >= 5) break;
    if (k.n > 0 && !kings.includes(k)) kings.push(k);
  }
  return response({
    outputs: [
      simpleText('👑 조선 왕조 타임머신이 출발해요!\n어느 임금님 때로 갈까요? 누르면 그 시절 옛 문서를 보여 줄게요.'),
      listCard({
        headerTitle: '어디로 갈까요?',
        items: kings.map((k) => ({
          title: `👑 ${k.name} 임금님`,
          description: `${k.from}~${k.to}년 · 옛 문서 ${k.n}장 · ${k.blurb} 임금님`,
          messageText: `${k.name} 때 문서`,
        })),
        buttons: [msgButton('왕 다 보기', '조선시대 문서'), webButton('1분 체험실', SITE.studio)],
      }),
    ],
    quickReplies: [
      quickReply('세종 때', '세종 때 문서'),
      quickReply('영조 때', '영조 때 문서'),
      quickReply('정조 때', '정조 때 문서'),
      quickReply('17세기', '17세기 문서'),
      QUICK.today,
      QUICK.help,
    ],
    intent: 'timemachine',
  });
}

// 🏠 쉬운 말로 고르는 갈래 — 누르면 그 계열 문서가 카드로 나온다.
function galleryAnswer() {
  const cards = GALLERY_CARDS.map((g) => {
    const hit = g.everyday ? everydayLookup(g.say) : null;
    const n = hit ? docsOfTypes(hit.entry.types).length : searchDocs({ query: g.say, scope: 'series', limit: 1 }).total;
    return { ...g, n };
  });
  return response({
    outputs: [
      simpleText('🏠 옛날 계약서랑 합격증을 구경하러 왔구나!\n궁금한 것을 골라 봐. 진짜 옛 문서 사진을 보여 줄게.'),
      listCard({
        headerTitle: '무엇을 구경할까요?',
        items: cards.map((c) => ({ title: `${c.emoji} ${c.title}`, description: `${c.desc} · ${c.n}장`, messageText: c.say })),
        buttons: [msgButton('인기 질문', '인기 질문'), webButton('전시관 열기', SITE.exhibit)],
      }),
    ],
    quickReplies: [QUICK.quiz, QUICK.timemachine, QUICK.today, QUICK.studio, QUICK.help],
    intent: 'gallery',
  });
}

// 뜻밖의 말(재밌는 거·먹는 거·이순신) — 재치 있게 받아 넘기고 바로 누를 카드를 준다.
function funAnswer(topic) {
  return response({
    outputs: [
      simpleText(topic.lead),
      listCard({
        headerTitle: '이건 어때요?',
        items: topic.items.map(([title, desc, say]) => ({ title, description: desc, messageText: say })),
        buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
      }),
    ],
    quickReplies: [QUICK.quiz, QUICK.timemachine, QUICK.gallery, QUICK.today, QUICK.help],
    intent: 'fun',
  });
}

function noResultAnswer(query) {
  const q = str(query);
  const out = OUT_OF_SCOPE.find(([k]) => q.includes(k));
  const sugg = suggestionsFor(q);
  const gibberish = /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(q.replace(/\s/g, '')) || [...q.replace(/\s/g, '')].length <= 1;
  const rows = [];
  if (gibberish) rows.push(`‘${clip(q, 20)}’ — 글자가 잘못 눌린 것 같아! 😄`);
  else rows.push(`‘${clip(q, 20)}’${hasBatchim(q) ? '은' : '는'} 우리 보물창고에 없어요. 😅`);
  if (out) rows.push(`${out[1]}, 우리 보물창고 ${C.docs}장에는 들어 있지 않아요.`);
  if (sugg.length) rows.push('', '비슷한 낱말로 찾아봤어 — 아래에서 골라 봐!');
  rows.push(
    '',
    `우리 보물창고에는 ${C.span[0]}~${C.span[1]}년 옛 문서 ${C.docs}장이 있어. 임명장·합격증·계약서·편지·빈칸 퀴즈까지 다 있어!`,
    '',
    '이렇게 물어봐도 돼',
    '· “임명장”, “과거 합격증”, “집 판 문서”',
    '· “영조 때 문서”, “이언적”',
    '· “빈칸 맞히기 퀴즈”',
  );
  const list = sugg.length
    ? listCard({
      headerTitle: '혹시 이걸 찾았어?',
      items: sugg.map((s) => ({ title: s.title, description: s.description, messageText: s.messageText })),
      buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
    })
    : listCard({
      headerTitle: '이건 어때요?',
      items: [
        { title: '🧩 빈칸 맞히기 퀴즈', description: '빈칸에 들어갈 글자를 맞혀 봐요', messageText: '빈칸 맞히기 퀴즈' },
        { title: '👑 조선 왕조 타임머신', description: '임금님 시대 문서를 골라 봐요', messageText: '조선 왕조 타임머신' },
        { title: '🏠 옛날 계약서 구경', description: '집 산 계약서·합격증 구경', messageText: '옛날 계약서·합격증 구경' },
        { title: '✨ 오늘의 옛 문서', description: '오늘은 어떤 문서가 나올까요?', messageText: '오늘의 재미있는 옛날 문서' },
      ],
      buttons: [msgButton('인기 질문', '인기 질문'), webButton('1분 체험실', SITE.studio)],
    });
  return response({
    outputs: [simpleText(rows.join('\n')), list],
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
    // 0) 퀴즈 힌트 · 정답 — '빈칸'이 들어 있어도 퀴즈가 먼저다(오늘의 빈칸 퀴즈).
    const hint = said.match(RE_QUIZ_HINT);
    if (hint) return run(() => quizHint({ now, idx: hint[1] ? Number(hint[1]) : 1 }));
    const ans = said.match(RE_QUIZ_ANSWER);
    if (ans) {
      const idx = ans[1] ? Number(ans[1]) : 1;
      const payloadText = str(ans[3]);
      const reveal = !payloadText || /^(보기|공개|알려|알려줘|알려주세요|정답|해설)$/.test(payloadText);
      return run(() => quizCheck({ now, idx, answer: reveal ? '' : payloadText, reveal }));
    }
    const quizIdx = said.match(/퀴즈\s*(\d{1,2})/);
    if (RE_QUIZ.test(text)) return run(() => quizAnswer({ now, idx: quizIdx ? Number(quizIdx[1]) : 1 }));

    // 0-b) 눈높이 놀이 입구 — 타임머신·옛날 계약서 구경 (초등학생 버튼)
    if (RE_TM.test(`${said} ${query}`)) return run(() => timemachineAnswer());
    if (RE_GALLERY.test(`${said} ${query}`)) return run(() => galleryAnswer());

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
    // 이 코퍼스에 없는 대표 사료(승정원일기·조선왕조실록 등)는 범위를 밝힌다 — 시대 표보다 먼저.
    if (OUT_OF_SCOPE.some(([k]) => said.includes(k))) return run(() => noResultAnswer(said));

    // 2) 시대 — '영조 때'·'17세기'·'1800년대'는 실제 연도 범위로 건다(문서가 없으면 가장 가까운 해).
    const period = parsePeriod(`${said} ${query}`);
    if (period) return run(() => eraAnswer(period, periodRemainder(`${said} ${query}`, period)));

    // 3) 일상어 — '집 판 문서'·'임명장'처럼 요즘 말로 물어도 옛 문서 이름으로 답한다.
    const everyday = everydayLookup(`${said} ${query}`.trim());
    if (everyday) {
      const a = everydayAnswer(everyday, said || query);
      if (a) return run(() => a);
    }

    // 4) '관고 문서'처럼 유형 이름을 그대로 부르면 그 유형만 모아 최신순으로.
    const typeName = typeNameOf(said || query);
    if (typeName) {
      const a = typeAnswer(typeName);
      if (a) return run(() => a);
    }

    // 5) 소장처·가문·지역·종류 — '진주류씨'·'경성당'·'제주'·'사찰'.
    //    가문 표지가 없으면 일반 검색으로 이미 건질 수 있을 때만 양보한다(동명 인물을 가로지지 않게).
    const hq = said || query;
    const ht = holderTarget(hq);
    if (ht && (FAMILY_MARK.test(hq) || ht.mode !== 'clan' || searchDocs({ query: trimTail(hq), scope: 'series', limit: 1 }).total <= 2)) {
      const a = holderAnswer(ht);
      if (a) return run(() => a);
    }

    if (RE_HELP.test(said) || RE_HELP.test(query)) return run(() => helpAnswer({ now }));
    if (RE_TODAY.test(text) && !RE_LACUNA.test(text)) return run(() => todayAnswer({ now }));
    if (RE_STATS.test(text)) return run(() => statsAnswer());
    if (RE_STUDIO.test(text) && said.length <= 20) return run(() => studioAnswer());

    // 6) 뜻밖의 말(재밌는 거·먹는 거·이순신·학교) — 막히지 않게 재치 있게 받아 남긴다.
    const funT = funTopicOf(said || query);
    if (funT) {
      const term = trimTail(said || query);
      if (funT.search && term) {
        const rr = searchDocs({ query: term, scope: 'series', limit: 1 });
        if (rr.hits.length) return run(() => searchAnswer(term, { lead: funT.lead }));
      }
      return run(() => funAnswer(funT));
    }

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
        const easyLead = easyType(term);
        const lead = easyLead.matched ? easyLead.note : (meaning && meaning !== str(term) && meaning.length >= 4 ? meaning : '');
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
  today: ['오늘의 재미있는 옛날 문서'],
  quiz: ['빈칸 맞히기 퀴즈', '퀴즈 1 힌트', '퀴즈 2 정답 遠'],
  browse: ['인기 질문', '테마로 찾기'],
  help: ['안녕', '처음', '도움말', '뭐야'],
  timemachine: ['조선 왕조 타임머신'],
  gallery: ['옛날 계약서·합격증 구경'],
  fun: ['재밌는 거', '먹는 거', '이순신', '학교'],
  everyday: ['집 판 문서', '임명장', '과거 합격증', '유산', '세금', '노비'],
  era: ['영조 때 문서', '정조', '17세기 문서', '1800년대 문서'],
  type: ['관고 문서', '시권 문서'],
  holder: ['진주류씨', '경성당', '제주', '사찰'],
};

// 모듈 초기화 때 색인을 한 번 데운다 — 첫 요청이 스캔 비용을 떠안지 않게(첫 호출 < 100ms).
// 구워 둔 data/kakao_index.json 이 있으면 수 ms, 없으면 여기서 0.2초를 쓰고 이후 요청은 빠르다.
// 실패해도 요청 때 lazy 로 다시 만들 뿐이니 import 만으로 서버가 죽지 않게 감싼다.
try {
  index();
  boxesIndex();
  quizLibrary();
} catch {
  /* lazy 경로로 넘어간다 */
}
