# archive-tools MCP 서버 — 비 마이 에이전트 「MCP Server 배포」(Git 소스 빌드)용 컨테이너.
#
# · 전송: MCP Streamable HTTP (플랫폼 요건) · 경로 /mcp · 포트 8000 (8080 불가)
# · 도구: 13종 (curation_* 9 · health · curation_skill · curation_script · curation_harness)
#   — 정의는 mcp/lib/register.mjs, 계층 3종은 mcp/harness·mcp/skills·mcp/scripts/ops 에 있다.
#
# v1.0.8(2026-12-10) — 콘솔에 「제공 도구 0개」로 잡히던 원인(첫 응답 지연) 대응.
#   · Next 런타임을 컨테이너에서 걷어냈다 — `next build`·`node server.js` 대신 순수 node:http(server.mjs).
#     포트는 프로세스 기동 즉시 열리고(스냅숏만 import), initialize·tools/list 는 수 ms 안에 응답한다.
#     (Next 는 첫 요청마다 2초 안팎이 걸렸고, 1 vCPU 컨테이너에서 프로브가 그 전에 끝나 0개로 보였다.)
#   · tools/call 은 mcp-handler + 등록 정의를 지연 적재해 처리한다 — Vercel 배포와 같은 코드 경로.
#   · 기동 직후 health 도구를 한 번 불러 데이터 2.5MB·규칙 색인을 예열한다.
#
# Vercel 배포(mcp/vercel.json, /api/mcp)는 이 파일과 무관하게 그대로 동작한다.

FROM node:24-alpine AS deps
WORKDIR /app
COPY mcp/package.json mcp/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8000 \
    HOSTNAME=0.0.0.0 \
    MCP_PLATFORM=1
COPY --from=deps /app/node_modules ./node_modules
COPY mcp/package.json ./package.json
COPY mcp/server.mjs ./server.mjs
COPY mcp/lib ./lib
COPY mcp/harness ./harness
COPY mcp/skills ./skills
COPY mcp/scripts/ops ./scripts/ops
COPY mcp/app/mcp/mcp-tools.snapshot.mjs ./app/mcp/mcp-tools.snapshot.mjs
COPY mcp/data ./data
RUN chown -R node:node /app
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1 || exit 1
CMD ["node", "server.mjs"]
