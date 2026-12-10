#!/usr/bin/env node
// 로컬 MCP 엔드포인트 — Next 빌드 없이 Vercel 라우트와 **같은 모듈**을 그대로 띄운다.
//
//   node mcp/scripts/local-mcp-server.mjs --port 3111
//
// `app/api/[transport]/route.js` 는 Next 전용 API를 쓰지 않는다(zod · mcp-handler · lib/*).
// 그래서 node:http 로 Request/Response 만 옮겨 주면 `next start` 와 같은 핸들러를 그대로 시험할 수 있다.
// (CI는 `next build` + `next start` 로도 검증한다 — 이 스크립트는 개발·빠른 회귀용이다.)
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROUTE = join(HERE, '..', 'app', 'api', '[transport]', 'route.js');

const argOf = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};
const PORT = Number(argOf('port', '3111'));

// 파일 이름의 대괄호는 URL 로 읽히면 안 되므로 pathToFileURL 로 넘긴다.
const route = await import(pathToFileURL(ROUTE).href);

const toRequest = async (req) => {
  const url = `http://127.0.0.1:${PORT}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === 'string') headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(', '));
  }
  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    body = Buffer.concat(chunks);
  }
  return new Request(url, { method: req.method, headers, body });
};

const server = createServer(async (req, res) => {
  try {
    const request = await toRequest(req);
    const handler = req.method === 'GET' ? route.GET
      : req.method === 'POST' ? route.POST
        : req.method === 'DELETE' ? route.DELETE
          : req.method === 'OPTIONS' ? route.OPTIONS : null;
    if (!handler) {
      res.writeHead(405).end();
      return;
    }
    const response = await handler(request);
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()));
    if (!response.body) {
      res.end();
      return;
    }
    for await (const chunk of response.body) res.write(Buffer.from(chunk));
    res.end();
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`local-mcp-server: ${e && e.message ? e.message : e}`);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`local-mcp-server: http://127.0.0.1:${PORT}/api/mcp\n`);
});
