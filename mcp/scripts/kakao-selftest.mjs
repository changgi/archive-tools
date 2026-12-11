#!/usr/bin/env node
// 카카오 스킬 자체 점검 — 카카오 payload 그대로 스킬 로직에 넣어 응답 한도를 검사한다.
//   1) 로컬: node scripts/kakao-selftest.mjs
//   2) 라이브: node scripts/kakao-selftest.mjs --url https://archive-tools.archives.ai.kr/api/kakao/skill
// 실패가 하나라도 있으면 종료 코드 1(CI에서 그대로 쓴다).
//
// 검사 항목 (Skill v2.0 한도 전수 + 이 스킬의 UX 계약)
//   · 버전·outputs 1~3·quickReplies ≤10·라벨 14자·딥링크 https·30,720B
//   · simpleText ≤1,000자(모바일 접힘 방지로 520자 소프트 검사)
//   · basicCard 제목 50자·설명 230자·가로 버튼 2개(라벨 8자)·fixedRatio
//   · listCard 헤더·항목 5개·항목 messageText·버튼 2개
//   · carousel type=basicCard·항목 2~10장·모든 카드 1:1(fixedRatio)·카드별 한도
//   · 막다른 칩 금지 — 응답이 내놓은 quickReply·listCard 항목·카드 버튼의 발화를 실제로 다시 보내
//     'empty'·'error'·'timeout' 으로 끝나지 않는지(처음 온 사람이 눌렀을 때 빈손이 되지 않게)
//   · 퀴즈 — 같은 날 같은 문제·정답 1개·'정답 보기'가 같은 정답을 말하는지
//   · 사실성 — 빈칸 응답은 □·미확정 안내를 반드시 포함
import { readFileSync } from 'node:fs';
import { routeKakao, LIMIT, healthResponse } from '../lib/kakao.js';
import { DATASET_SHA256 } from '../lib/core.js';

// 모듈 초기화(엔진 코퍼스 + 빈칸 색인 + 퀴즈 보관소 데우기)까지 걸린 시간
const BOOT_MS = Math.round(process.uptime() * 1000);
// 구워 둔 색인을 쓰는지 — 지문이 다르면 첫 호출이 0.2초 느려질 뿐 답은 같다
const INDEX_NOTE = (() => {
  try {
    const idx = JSON.parse(readFileSync(new URL('../data/kakao_index.json', import.meta.url), 'utf8'));
    if (idx.datasetSha256 !== DATASET_SHA256) return '색인 지문 불일치 — 그 자리에서 다시 계산(느림). scripts/build_kakao_index.mjs 를 돌리세요';
    return `색인 사용 · 빈칸 문서 ${idx.boxes.docs}건/${idx.boxes.slots}자리 · 퀴즈 후보 ${idx.quiz.length}개`;
  } catch {
    return '색인 파일 없음 — 그 자리에서 다시 계산(느림). scripts/build_kakao_index.mjs 를 돌리세요';
  }
})();

const URL_ARG = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : '';
const NOW = new Date('2026-12-12T09:00:00+09:00');

const payload = (utterance, params = {}, extra = {}) => ({
  intent: { id: 'test', name: '고문서' },
  userRequest: {
    timezone: 'Asia/Seoul',
    block: { id: 'test-block', name: '고문서' },
    utterance,
    lang: 'ko',
    user: { id: 'test-user-0001', type: 'botUserKey', properties: { botUserKey: 'test-user-0001' } },
  },
  bot: { id: 'test-bot', name: '고문서 한 장' },
  action: { id: 'test-action', name: '고문서 스킬', params, detailParams: {}, clientExtra: {} },
  ...extra,
});

// 기대 의도와 함께 보낼 발화들 — 카카오 블록 발화로 그대로 쓸 수 있는 문장
const CASES = [
  ['홍패', 'search'],
  ['분재기', 'search'],
  ['노비', 'everyday'],
  ['편지', 'search'],
  ['이언적', 'search'],
  ['혼인 문서', 'search'],
  ['1650년 문서', 'year'],
  ['혼인 납폐서', 'search'],
  ['빈칸 추정 예시', 'lacuna'],
  ['EP.145#1 빈칸 추정', 'lacuna'],
  ['17편 3번 빈칸', 'lacuna'],
  ['EP.62#1', 'doc'],
  ['EP.145#1', 'doc'],
  ['17편', 'episode'],
  ['EP.01', 'episode'],
  ['고신이 뭐야', 'glossary'],
  ['차첩 뜻', 'glossary'],
  ['납폐서', 'glossary'],  ['오늘의 고문서', 'today'],
  ['오늘의 빈칸 퀴즈', 'quiz'],
  ['인기 질문', 'browse'],
  ['테마로 찾기', 'browse'],
  ['주제로 찾기', 'browse'],
  ['도움말', 'help'],
  ['안녕하세요', 'help'],
  ['웹 체험실', 'studio'],
  ['통계', 'stats'],
  ['승정원일기', 'empty'],
  ['ㅁㄴㅇㄹ', 'empty'],
  // v1.2 — 일상어
  ['집 판 문서', 'everyday'],
  ['땅문서', 'everyday'],
  ['임명장', 'everyday'],
  ['과거 합격증', 'everyday'],
  ['유산', 'everyday'],
  ['세금', 'everyday'],
  ['족보', 'everyday'],
  ['호적등본', 'everyday'],
  // v1.2 — 왕·세기·연대
  ['영조 때 문서', 'era'],
  ['정조', 'era'],
  ['숙종', 'era'],
  ['세종 때', 'era'],
  ['17세기 문서', 'era'],
  ['1800년대 문서', 'era'],
  ['조선시대 혼인 문서', 'era'],
  // v1.2 — 소장처·가문·지역·유형
  ['진주류씨', 'holder'],
  ['경성당', 'holder'],
  ['제주', 'holder'],
  ['사찰', 'holder'],
  ['관고 문서', 'type'],
  // v1.2 — 퀴즈 힌트
  ['퀴즈 1 힌트', 'quiz-hint'],
  ['힌트', 'quiz-hint'],
];

let pass = 0;
const fails = [];
const note = (ok, label, detail) => {
  if (ok) pass += 1;
  else fails.push(`${label} — ${detail}`);
};
const softText = 520; // 카톡이 '전체 보기'로 접지 않는 실용 상한

function checkButtons(label, btns, horizontal) {
  note(Array.isArray(btns) && btns.length >= 1, label, '버튼 없음');
  note(btns.length <= (horizontal ? 2 : 3), label, `버튼 ${btns.length}개(가로 ${horizontal})`);
  for (const b of btns) {
    note(typeof b.label === 'string' && b.label.length > 0, label, 'button label 없음');
    note(b.label.length <= (horizontal ? LIMIT.buttonLabelPair : LIMIT.buttonLabel), label, `button label "${b.label}" ${b.label.length}자`);
    note(['webLink', 'message', 'phone', 'block', 'share'].includes(b.action), label, `button action ${b.action}`);
    if (b.action === 'webLink') note(/^https:\/\//.test(b.webLinkUrl || ''), label, `webLinkUrl ${b.webLinkUrl}`);
    if (b.action === 'message') note(!!b.messageText, label, 'button messageText 없음');
  }
}

// basicCard 본문(캐러셀 항목은 감싸는 키가 없다) — 같은 규칙으로 검사한다.
function checkCardBody(label, c, where = 'basicCard') {
  note(typeof c.title === 'string' && c.title.length > 0 && c.title.length <= LIMIT.title, label, `${where} title ${c.title?.length}자`);
  note(typeof c.description === 'string' && c.description.length <= LIMIT.description, label, `${where} description ${c.description?.length}자`);
  note(typeof c.thumbnail?.imageUrl === 'string' && c.thumbnail.imageUrl.startsWith('https://'), label, `${where} thumbnail.imageUrl 은 https 여야 함`);
  note(c.thumbnail.fixedRatio === true || c.thumbnail.fixedRatio === false, label, `${where} thumbnail.fixedRatio`);
  const horizontal = c.thumbnail.fixedRatio === true || c.buttonLayout === 'horizontal';
  checkButtons(label, c.buttons || [], horizontal);
}

function checkShape(label, res) {
  const r = res.response;
  note(r && r.version === '2.0', label, 'version 이 "2.0" 이 아님');
  const outs = r.template?.outputs;
  note(Array.isArray(outs) && outs.length >= 1 && outs.length <= LIMIT.outputs, label, `outputs 개수 ${outs?.length}`);
  const qr = r.template?.quickReplies || [];
  note(qr.length <= LIMIT.quickReplies, label, `quickReplies ${qr.length}개 > 10`);
  for (const q of qr) {
    note(typeof q.label === 'string' && q.label.length > 0 && q.label.length <= LIMIT.buttonLabel, label, `quickReply 라벨 길이(${q.label})`);
    note(q.action === 'message' || q.action === 'block', label, 'quickReply action');
    if (q.action === 'message') note(typeof q.messageText === 'string' && q.messageText.length > 0, label, `quickReply messageText 없음(${q.label})`);
  }
  for (const o of outs || []) {
    if (o.simpleText) {
      note(typeof o.simpleText.text === 'string' && o.simpleText.text.length > 0, label, 'simpleText 비어 있음');
      note(o.simpleText.text.length <= LIMIT.text, label, `simpleText ${o.simpleText.text.length}자 > 1000`);
      note(o.simpleText.text.length <= softText, label, `simpleText ${o.simpleText.text.length}자 > ${softText}(모바일 접힘)`);
    } else if (o.basicCard) {
      checkCardBody(label, o.basicCard);
    } else if (o.listCard) {
      const c = o.listCard;
      note(typeof c.header?.title === 'string' && c.header.title.length > 0, label, 'listCard header.title 없음');
      note(Array.isArray(c.items) && c.items.length >= 1 && c.items.length <= LIMIT.listItems, label, `listCard items ${c.items?.length}개`);
      for (const it of c.items || []) {
        note(typeof it.title === 'string' && it.title.length > 0 && it.title.length <= 40, label, `listCard item title ${it.title?.length}자`);
        note(!it.description || it.description.length <= 60, label, `listCard item description ${it.description?.length}자`);
        note(['message', 'block', undefined].includes(it.action), label, `listCard item action ${it.action}`);
        if (it.action === 'message') note(typeof it.messageText === 'string' && it.messageText.length > 0, label, `listCard item messageText 없음(${it.title})`);
        if (it.imageUrl) note(/^https:\/\//.test(it.imageUrl), label, 'listCard item imageUrl 은 https');
      }
      checkButtons(label, c.buttons || [], true);
    } else if (o.carousel) {
      const c = o.carousel;
      note(c.type === 'basicCard', label, `carousel type ${c.type}`);
      note(Array.isArray(c.items) && c.items.length >= 2 && c.items.length <= LIMIT.carouselItems, label, `carousel items ${c.items?.length}개(2~10)`);
      note((c.items || []).every((it) => it.thumbnail?.fixedRatio === true), label, 'carousel 카드 이미지가 모두 1:1(fixedRatio) 이 아님');
      note((c.items || []).every((it) => it.buttonLayout !== 'vertical'), label, 'carousel 카드에 세로 버튼');
      for (const it of c.items || []) checkCardBody(label, it, 'carousel.basicCard');
    } else {
      note(false, label, `알 수 없는 출력 컴포넌트 ${Object.keys(o).join(',')}`);
    }
  }
  const size = Buffer.byteLength(JSON.stringify(r), 'utf8');
  note(size <= LIMIT.bytes, label, `응답 ${size}B > 30,720B`);
  return size;
}

async function callLocal(p, now = NOW) {
  return routeKakao(p, { now });
}

async function callLive(url, p) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
  const body = await res.json();
  return { response: body, intent: '(live)', status: res.status };
}

const call = async (utterance, params) => (URL_ARG ? callLive(URL_ARG, payload(utterance, params)) : callLocal(payload(utterance, params)));
const textOf = (res) => (res.response?.template?.outputs || []).filter((o) => o.simpleText).map((o) => o.simpleText.text).join('\n');
const chipsOf = (res) => [
  ...(res.response?.template?.quickReplies || []).map((q) => q.messageText),
  ...(res.response?.template?.outputs || []).flatMap((o) => (o.listCard ? o.listCard.items.map((it) => it.messageText) : [])),
  ...(res.response?.template?.outputs || []).flatMap((o) => (o.listCard ? (o.listCard.buttons || []).filter((b) => b.action === 'message').map((b) => b.messageText) : [])),
  ...(res.response?.template?.outputs || []).flatMap((o) => (o.basicCard ? (o.basicCard.buttons || []) : [])).filter((b) => b.action === 'message').map((b) => b.messageText),
  ...(res.response?.template?.outputs || []).flatMap((o) => (o.carousel ? o.carousel.items.flatMap((c) => c.buttons || []) : [])).filter((b) => b.action === 'message').map((b) => b.messageText),
].filter(Boolean);

const samples = [];
const latencies = [];
for (const [utterance, expectIntent] of CASES) {
  const t0 = Date.now();
  const p = payload(utterance);
  const res = URL_ARG ? await callLive(URL_ARG, p) : await callLocal(p);
  latencies.push(Date.now() - t0);
  const label = `"${utterance}"`;
  if (res.status) note(res.status === 200, label, `HTTP ${res.status}`);
  const size = checkShape(label, res);
  if (!URL_ARG) note(res.intent === expectIntent, label, `의도 ${res.intent} (기대 ${expectIntent})`);
  samples.push({ utterance, intent: res.intent, size, response: res.response });
}

// 파라미터로만 온 경우(블록에서 엔티티를 뽑아 보낼 때)
for (const [params, label] of [[{ query: '홍패' }, 'params.query=홍패'], [{ doc: 'EP.145#1', field: 'original' }, 'params.doc=EP.145#1'], [{ query: '고신' }, 'params.query=고신']]) {
  const p = payload('고문서', params);
  const res = URL_ARG ? await callLive(URL_ARG, p) : await callLocal(p);
  checkShape(label, res);
}

// 이상한 payload — 200·유효 응답이어야 한다
for (const [p, label] of [[{}, '빈 payload'], [{ userRequest: {} }, 'utterance 없음'], [{ userRequest: { utterance: '   ' } }, '공백 발화']]) {
  const res = URL_ARG ? await callLive(URL_ARG, p) : await callLocal(p);
  if (res.status) note(res.status === 200, label, `HTTP ${res.status}`);
  checkShape(label, res);
}

// ── 막다른 칩 금지 — 응답이 내놓은 발화를 다시 보내 본다 ─────────────────────
// 처음 온 사람이 화면에 보이는 칩만 눌러도 계속 대화가 이어지는지가 이 검사의 목적이다.
if (!URL_ARG) {
  const seen = new Set();
  const queue = [];
  for (const s of samples) for (const c of chipsOf({ response: s.response })) if (!seen.has(c)) { seen.add(c); queue.push(c); }
  const replay = queue.slice(0, 60);
  for (const utter of replay) {
    const res = await callLocal(payload(utter));
    checkShape(`칩 "${utter}"`, res);
    note(!['empty', 'error', 'timeout'].includes(res.intent), `칩 "${utter}"`, `막다른 응답(${res.intent})`);
  }
  note(replay.length >= 20, '칩 재생', `재생한 칩 ${replay.length}개`);
}

// ── 퀴즈 — 같은 날 같은 문제·정답 하나·'정답 보기' 일치 ──────────────────────
if (!URL_ARG) {
  const a = await callLocal(payload('오늘의 빈칸 퀴즈'));
  const b = await callLocal(payload('오늘의 빈칸 퀴즈'));
  const ta = textOf(a);
  note(ta === textOf(b), '퀴즈 결정성', '같은 날 두 번 호출의 문제가 다름');
  const opts = (a.response.template.quickReplies || []).map((q) => q.messageText).filter((m) => /^퀴즈 \d+ 정답 .+$/.test(m));
  note(opts.length === 3, '퀴즈 선지', `선지 ${opts.length}개`);
  const verdicts = [];
  for (const m of opts) {
    const r = await callLocal(payload(m));
    checkShape(`퀴즈 답 "${m}"`, r);
    note(r.intent === 'quiz-answer', `퀴즈 답 "${m}"`, `의도 ${r.intent}`);
    verdicts.push({ m, t: textOf(r), right: textOf(r).includes('정답이에요') });
  }
  note(verdicts.filter((v) => v.right).length === 1, '퀴즈 정답 유일성', `정답으로 판정된 선지 ${verdicts.filter((v) => v.right).length}개`);
  const correct = verdicts.find((v) => v.right);
  const reveal = await callLocal(payload('퀴즈 1 정답'));
  checkShape('퀴즈 정답 보기', reveal);
  note(textOf(reveal).includes('정답은'), '퀴즈 정답 보기', '정답 문장 없음');
  if (correct) {
    const pick = (correct.m.match(/정답 (.+)$/) || [])[1] || '';
    note(textOf(reveal).includes(pick), '퀴즈 정답 일치', `'정답 보기'(${textOf(reveal).slice(0, 40)}…) ≠ 정답 선지 ${pick}`);
  }
  // 다음 문제로 이어지는지
  const next = await callLocal(payload('오늘의 빈칸 퀴즈 2'));
  checkShape('퀴즈 #2', next);
  note(textOf(next).includes('#2'), '퀴즈 #2', '두 번째 문제 표시 없음');
}

// ── v1.2 시대 — 세기·연대는 실제 연도 범위로, 없는 왕은 '가장 가까운 해'를 밝힌다 ────
if (!URL_ARG) {
  const c17 = textOf(await callLocal(payload('17세기 문서')));
  note(c17.includes('1601–1700'), '17세기 범위', c17.split('\n')[0]);
  const d1800 = textOf(await callLocal(payload('1800년대 문서')));
  note(d1800.includes('1800–1899') && d1800.includes('19세기'), '1800년대 범위', d1800.split('\n')[0]);
  const yeongjo = await callLocal(payload('영조 때 문서'));
  const yt = textOf(yeongjo);
  note(yt.includes('1724–1776'), '영조 재위 범위', yt.split('\n')[0]);
  note(/문서 \d+건/.test(yt), '영조 건수 안내', yt.split('\n')[0]);
  const sejong = await callLocal(payload('세종 때 문서'));
  const st = textOf(sejong);
  note(st.includes('없어요'), '세종 — 문서 없음 고지', st.split('\n')[0]);
  note(st.includes('가장 가까운 해'), '세종 — 가까운 해 안내', st.split('\n')[0]);
  note(/\d{4}년\(\d+건\)/.test(st), '세종 — 가까운 해 건수', st.split('\n')[1] || '');

  // 시대 + 낱말 — 범위 안에서 다시 걸러진다
  const mix = await callLocal(payload('조선시대 혼인 문서'));
  note(mix.intent === 'era', '시대+낱말', `의도 ${mix.intent}`);
  note(/안에서 \d+건/.test(textOf(mix)), '시대+낱말 건수', textOf(mix).split('\n')[0]);

  // 일상어 — 옛 문서 이름과 건수를 함께 말한다(지어내지 않는다)
  for (const [u, term] of [['집 판 문서', '명문'], ['임명장', '고신'], ['과거 합격증', '홍패'], ['유산', '분재기'], ['세금', '호구단자']]) {
    const t = textOf(await callLocal(payload(u)));
    note(t.includes(term), `일상어 "${u}"`, `‘${term}’ 설명 없음`);
    note(/데이터셋 \d+건 가운데 \d+건/.test(t), `일상어 "${u}"`, '건수 안내 없음');
  }

  // 소장처 — 같은 문중 이름이 여러 편에 나뉘어 있어도 '곳'과 '문서'를 따로 센다
  const clan = await callLocal(payload('진주류씨'));
  const ct = textOf(clan);
  note(/소장처 \d+곳/.test(ct), '소장처 안내', ct.split('\n')[0]);
  note(/문서 \d+건/.test(ct), '소장처 문서 수', ct.split('\n')[0]);

  // 빈 결과 — 비슷한 용어를 제안한다(자모가 아니라 실제 용어로)
  const none = await callLocal(payload('서찰'));
  const ncard = (none.response.template.outputs || []).find((o) => o.listCard);
  note(!!ncard, '빈 결과 제안', 'listCard 없음');
  note((ncard?.listCard.items || []).some((it) => ['간찰', '서간'].includes(it.messageText)), '빈 결과 제안', (ncard?.listCard.items || []).map((i) => i.messageText).join(','));
}

// ── v1.2 문서 카드 — 누가·언제·왜 + 같은 시대·같은 유형 칩 ──────────────────
if (!URL_ARG) {
  const dd = await callLocal(payload('EP.01#1'));
  const dt = textOf(dd);
  for (const k of ['누가 —', '언제 —', '왜 —']) note(dt.includes(k), `문서 카드 ${k}`, '항목 없음');
  note(dt.includes('고종'), '문서 카드 연호', dt.split('\n').find((l) => l.startsWith('언제')) || '');
  note(dt.length <= 520, '문서 카드 분량', `${dt.length}자`);
  const chips = (dd.response.template.quickReplies || []).map((q) => q.messageText);
  note(chips.some((c) => /^\d{4}년대 문서$/.test(c)), '문서 카드 같은 시대 칩', chips.join(','));
  note(chips.includes('관고 문서'), '문서 카드 같은 유형 칩', chips.join(','));
  const era2 = await callLocal(payload(chips.find((c) => /^\d{4}년대 문서$/.test(c)) || '1890년대 문서'));
  note(era2.intent === 'era' && /1890–1899/.test(textOf(era2)), '같은 시대 칩 응답', textOf(era2).split('\n')[0]);
  const typ = await callLocal(payload('관고 문서'));
  note(typ.intent === 'type' && /관고’ 문서 \d+건/.test(textOf(typ)), '같은 유형 칩 응답', textOf(typ).split('\n')[0]);
}

// ── v1.2 퀴즈 힌트 — 정답 글자를 밝히지 않고 근거 한 줄 + 다시 고르기 ──────────
if (!URL_ARG) {
  const q = await callLocal(payload('오늘의 빈칸 퀴즈'));
  const opts = (q.response.template.quickReplies || []).map((r) => r.messageText).filter((m) => /^퀴즈 \d+ 정답 .+$/.test(m));
  const hint = await callLocal(payload('퀴즈 1 힌트'));
  const ht = textOf(hint);
  note(hint.intent === 'quiz-hint', '퀴즈 힌트 의도', hint.intent);
  note(ht.includes('힌트'), '퀴즈 힌트 표기', ht.split('\n')[0]);
  note(ht.includes('자리 —'), '퀴즈 힌트 위치', ht.split('\n').slice(0, 4).join(' | '));
  note(/근거 —/.test(ht), '퀴즈 힌트 근거', ht.split('\n').slice(0, 5).join(' | '));
  const hintOpts = (hint.response.template.quickReplies || []).map((r) => r.messageText).filter((m) => /^퀴즈 1 정답 .+$/.test(m));
  note(hintOpts.length === 3 && hintOpts.every((m) => opts.includes(m)), '퀴즈 힌트 재선택', `${hintOpts.length}개`);
  // 정답 글자는 힌트 '설명'에 남으면 안 된다 — 선지 목록(①②③)은 다시 고르라고 보여 주는 것이니 뺀다
  const reveal = textOf(await callLocal(payload('퀴즈 1 정답')));
  const m = reveal.match(/정답은 (.+?)이에요/);
  const answer = m ? m[1] : '';
  note(!!answer, '퀴즈 정답 표기', reveal.split('\n')[0]);
  const hintBody = ht.split('\n').filter((line) => !/①/.test(line)).join('\n');
  note(!answer || !hintBody.includes(answer), '퀴즈 힌트 비밀', `힌트 설명이 정답 ${answer}를 밝힘: ${hintBody.slice(0, 80)}`);
  // 채점 뒤 '다음 문제' 칩으로 1→2 연속 도전
  const graded = await callLocal(payload('퀴즈 1 정답'));
  const next = (graded.response.template.quickReplies || []).find((r) => r.label === '다음 문제');
  note(!!next, '퀴즈 연속 도전 칩', (graded.response.template.quickReplies || []).map((r) => r.label).join(','));
  note(!!next && /2$/.test(next.messageText), '퀴즈 연속 도전 발화', next?.messageText || '');
  const q2 = await callLocal(payload(next ? next.messageText : '오늘의 빈칸 퀴즈 2'));
  note(q2.intent === 'quiz' && textOf(q2).includes('#2'), '퀴즈 #2 이어짐', textOf(q2).split('\n')[0]);
}

// ── 사실성 — 빈칸 응답은 □와 '미확정' 안내를 반드시 남긴다 ───────────────────
if (!URL_ARG) {
  for (const [utter] of [['빈칸 추정 예시'], ['EP.145#1 빈칸 추정'], ['17편 3번 빈칸']]) {
    const res = await callLocal(payload(utter));
    const t = textOf(res);
    note(t.includes('□'), `사실성 "${utter}"`, '□ 표기 없음');
    if (t.includes('후보 ')) note(t.includes('미확정'), `사실성 "${utter}"`, '미확정 가설 안내 없음');
  }
}

// 헬스체크(로컬은 객체, 라이브는 GET)
if (URL_ARG) {
  const res = await fetch(URL_ARG);
  const j = await res.json();
  note(res.status === 200 && j.ok === true, 'GET 헬스체크', `HTTP ${res.status} / ok=${j.ok}`);
} else {
  const h = healthResponse();
  note(h.ok === true && h.service === 'archive-tools-kakao-skill', 'healthResponse', 'ok/service');
  note(h.skillVersion && h.components?.includes('carousel(basicCard)'), 'healthResponse', 'UX 컴포넌트 표기 없음');
  note(h.intents.includes('era') && h.intents.includes('everyday') && h.intents.includes('quiz-hint') && h.intents.includes('holder'), 'healthResponse', `intents ${h.intents.join(',')}`);
}

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0;
};
console.log(`\n카카오 스킬 점검 ${URL_ARG ? `(라이브 ${URL_ARG})` : '(로컬)'}`);
console.log(`통과 ${pass} · 실패 ${fails.length}`);
if (!URL_ARG) {
  console.log(`응답 시간 p50 ${pct(latencies, 0.5)}ms · p95 ${pct(latencies, 0.95)}ms · 최대 ${Math.max(...latencies)}ms · 첫 호출 ${latencies[0]}ms`);
  console.log(`모듈 준비 ${BOOT_MS}ms · ${INDEX_NOTE}`);
  if (latencies[0] > 100) console.log(`  주의 첫 호출 ${latencies[0]}ms — 100ms 아래를 목표로 합니다(색인 파일 확인)`);
}
for (const f of fails) console.log(`  FAIL ${f}`);
for (const s of samples.filter((x) => ['인기 질문', 'EP.62#1', '빈칸 추정 예시'].includes(x.utterance))) {
  console.log(`\n── "${s.utterance}" [${s.intent}] ${s.size}B`);
  console.log(JSON.stringify(s.response, null, 1).slice(0, 1600));
}
if (fails.length) process.exitCode = 1;
