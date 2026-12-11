#!/usr/bin/env node
// 콜백 경로 점검 — 5초 한도를 넘길 때 쓰는 useCallback 응답과 callbackUrl POST 를 실제로 확인한다.
//   node scripts/kakao-callback-test.mjs
// 로컬 HTTP 서버를 세워 postCallback 이 보내는 본문·헤더를 그대로 받아 검사한다(외부로 나가지 않는다).
import http from 'node:http';
import { CALLBACK_ACK, isAllowedCallbackUrl, postCallback } from '../lib/kakao-callback.js';

let pass = 0;
const fails = [];
const ok = (cond, label, detail = '') => {
  if (cond) pass += 1;
  else fails.push(`${label}${detail ? ` — ${detail}` : ''}`);
};

// 1) 접수 응답 형식 — 카카오 문서: version 2.0 + useCallback true, template 없음
ok(CALLBACK_ACK.version === '2.0', 'CALLBACK_ACK.version');
ok(CALLBACK_ACK.useCallback === true, 'CALLBACK_ACK.useCallback');
ok(!('template' in CALLBACK_ACK), 'CALLBACK_ACK.template 없음');
ok(JSON.stringify(CALLBACK_ACK) === '{"version":"2.0","useCallback":true}', 'CALLBACK_ACK 직렬화', JSON.stringify(CALLBACK_ACK));

// 2) 콜백 주소 허용 규칙 — 카카오가 준 https 공인 주소만
const allow = [
  'https://kapi.kakao.com/v1/bot/callback?token=abc',
  'https://callback.kakao.com/x',
];
const deny = [
  'http://kapi.kakao.com/cb', 'https://127.0.0.1/cb', 'https://10.0.0.5/cb', 'https://192.168.0.2/cb',
  'https://172.20.1.1/cb', 'https://localhost/cb', 'https://foo.local/cb', 'https://169.254.169.254/latest',
  'file:///etc/passwd', '', 'not-a-url',
];
for (const u of allow) ok(isAllowedCallbackUrl(u) === true, `허용 ${u}`);
for (const u of deny) ok(isAllowedCallbackUrl(u) === false, `거부 ${u}`);

// 3) 실제 POST — 본문·헤더·Content-Type
const received = [];
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    received.push({ method: req.method, url: req.url, headers: req.headers, body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"status":"SUCCESS"}');
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const url = `http://127.0.0.1:${port}/cb?t=1`;

const skillResponse = {
  version: '2.0',
  template: { outputs: [{ simpleText: { text: '최종 답' } }], quickReplies: [{ label: '도움말', action: 'message', messageText: '도움말' }] },
};
const r = await postCallback(url, skillResponse, 'tok-123');
ok(r.ok === true, 'postCallback 응답', `status ${r.status}`);
ok(received.length === 1, '서버 수신 1건', String(received.length));
const got = received[0] || { headers: {}, body: '' };
ok(got.method === 'POST', 'POST 방식', got.method);
ok(String(got.headers['content-type'] || '').toLowerCase().startsWith('application/json'), 'Content-Type', got.headers['content-type']);
ok(got.headers['x-bot-callback-token'] === 'tok-123', 'X-Bot-Callback-Token 전달');
ok(JSON.parse(got.body || '{}').version === '2.0', '본문 version 2.0');
ok(JSON.parse(got.body || '{}').template.outputs[0].simpleText.text === '최종 답', '본문 내용 일치');

server.close();

console.log(`\n카카오 콜백 점검 — 통과 ${pass} · 실패 ${fails.length}`);
for (const f of fails) console.log(`  FAIL ${f}`);
if (fails.length) process.exitCode = 1;
