#!/usr/bin/env node
// 카카오 스킬 자체 점검 — 카카오 payload 그대로 스킬 로직에 넣어 응답 한도를 검사한다.
//   1) 로컬: node scripts/kakao-selftest.mjs
//   2) 라이브: node scripts/kakao-selftest.mjs --url https://archive-tools.archives.ai.kr/api/kakao/skill
// 실패가 하나라도 있으면 종료 코드 1(CI에서 그대로 쓴다).
import { routeKakao, LIMIT, healthResponse } from '../lib/kakao.js';

const URL_ARG = process.argv.includes('--url') ? process.argv[process.argv.indexOf('--url') + 1] : '';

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
  ['홍패', 'glossary'],
  ['분재기', 'glossary'],
  ['노비', 'search'],
  ['이언적', 'search'],
  ['1650년 문서', 'year'],
  ['혼인 납폐서', 'search'],
  ['빈칸 추정 예시', 'lacuna'],
  ['EP.145#1 빈칸 추정', 'lacuna'],
  ['17편 3번 빈칸', 'lacuna'],
  ['고신이 뭐야', 'glossary'],
  ['차첩 뜻', 'glossary'],
  ['납폐서', 'glossary'],
  ['오늘의 고문서', 'today'],
  ['도움말', 'help'],
  ['안녕하세요', 'help'],
  ['웹 체험실', 'studio'],
  ['통계', 'stats'],
  ['승정원일기', 'empty'],
  ['ㅁㄴㅇㄹ', 'empty'],
];

let pass = 0;
const fails = [];
const note = (ok, label, detail) => {
  if (ok) pass += 1;
  else fails.push(`${label} — ${detail}`);
};

function checkShape(label, res) {
  const r = res.response;
  note(r && r.version === '2.0', label, 'version 이 "2.0" 이 아님');
  note(Array.isArray(r.template?.outputs) && r.template.outputs.length >= 1 && r.template.outputs.length <= LIMIT.outputs,
    label, `outputs 개수 ${r.template?.outputs?.length}`);
  const qr = r.template?.quickReplies || [];
  note(qr.length <= LIMIT.quickReplies, label, `quickReplies ${qr.length}개 > 10`);
  for (const q of qr) {
    note(typeof q.label === 'string' && q.label.length > 0 && q.label.length <= LIMIT.buttonLabel, label, `quickReply 라벨 길이(${q.label})`);
    note(q.action === 'message' || q.action === 'block', label, 'quickReply action');
    if (q.action === 'message') note(typeof q.messageText === 'string' && q.messageText.length > 0, label, `quickReply messageText 없음(${q.label})`);
  }
  for (const o of r.template.outputs) {
    if (o.simpleText) {
      note(typeof o.simpleText.text === 'string' && o.simpleText.text.length > 0, label, 'simpleText 비어 있음');
      note(o.simpleText.text.length <= LIMIT.text, label, `simpleText ${o.simpleText.text.length}자 > 1000`);
    } else if (o.basicCard) {
      const c = o.basicCard;
      note(typeof c.title === 'string' && c.title.length <= LIMIT.title, label, `basicCard title ${c.title?.length}자`);
      note(typeof c.description === 'string' && c.description.length <= LIMIT.description, label, `basicCard description ${c.description?.length}자`);
      note(typeof c.thumbnail?.imageUrl === 'string' && c.thumbnail.imageUrl.startsWith('https://'), label, 'thumbnail.imageUrl 은 https 여야 함');
      const btns = c.buttons || [];
      const horizontal = c.thumbnail.fixedRatio === true || c.buttonLayout === 'horizontal';
      note(btns.length <= (horizontal ? 2 : 3), label, `버튼 ${btns.length}개(가로 ${horizontal})`);
      for (const b of btns) {
        note(typeof b.label === 'string' && b.label.length > 0, label, 'button label 없음');
        note(b.label.length <= (horizontal ? LIMIT.buttonLabelPair : LIMIT.buttonLabel), label, `button label "${b.label}" ${b.label.length}자`);
        note(['webLink', 'message', 'phone', 'block', 'share'].includes(b.action), label, `button action ${b.action}`);
        if (b.action === 'webLink') note(/^https:\/\//.test(b.webLinkUrl || ''), label, `webLinkUrl ${b.webLinkUrl}`);
        if (b.action === 'message') note(!!b.messageText, label, 'button messageText 없음');
      }
      note(c.thumbnail.fixedRatio === true || c.thumbnail.fixedRatio === false, label, 'thumbnail.fixedRatio');
    } else {
      note(false, label, `알 수 없는 출력 컴포넌트 ${Object.keys(o).join(',')}`);
    }
  }
  const size = Buffer.byteLength(JSON.stringify(r), 'utf8');
  note(size <= LIMIT.bytes, label, `응답 ${size}B > 30,720B`);
  return size;
}

async function callLocal(p) {
  return routeKakao(p);
}

async function callLive(url, p) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
  const body = await res.json();
  return { response: body, intent: '(live)', status: res.status };
}

const samples = [];
for (const [utterance, expectIntent] of CASES) {
  const p = payload(utterance);
  const res = URL_ARG ? await callLive(URL_ARG, p) : await callLocal(p);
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

// 헬스체크(로컬은 객체, 라이브는 GET)
if (URL_ARG) {
  const res = await fetch(URL_ARG);
  const j = await res.json();
  note(res.status === 200 && j.ok === true, 'GET 헬스체크', `HTTP ${res.status} / ok=${j.ok}`);
} else {
  const h = healthResponse();
  note(h.ok === true && h.service === 'archive-tools-kakao-skill', 'healthResponse', 'ok/service');
}

console.log(`\n카카오 스킬 점검 ${URL_ARG ? `(라이브 ${URL_ARG})` : '(로컬)'}`);
console.log(`통과 ${pass} · 실패 ${fails.length}`);
for (const f of fails) console.log(`  FAIL ${f}`);
for (const s of samples.slice(0, 4)) {
  console.log(`\n── "${s.utterance}" [${s.intent}] ${s.size}B`);
  console.log(JSON.stringify(s.response, null, 1).slice(0, 1200));
}
if (fails.length) process.exitCode = 1;
