# archive-tools MCP 서버 — 비 마이 에이전트 「MCP Server 배포」(Git 소스 빌드)용 컨테이너.
#
# · 전송: MCP Streamable HTTP (플랫폼 요건)
# · 경로: POST/GET /mcp  (플랫폼은 서버를 https://{slug}.{domain}/mcp 로 호출한다)
# · 포트: 8000 (플랫폼 규칙 1024~65535, 8080 은 플랫폼이 사용)
# · 도구: 13종 (curation_* 9 · aks_* 3 · health) — 정의는 mcp/app/api/[transport]/route.js 한 곳에만 있다.
#
# Vercel 배포(mcp/vercel.json, /api/mcp)는 이 파일과 무관하게 그대로 동작한다.
# MCP_PLATFORM=1 이면 핸들러가 /mcp 에서 응답하고(app/mcp/route.js), 주지 않으면 Vercel 과 같이 /api/mcp 그대로다.

FROM node:24-alpine AS deps
WORKDIR /app
COPY mcp/package.json mcp/package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY mcp/ ./
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8000 \
    HOSTNAME=0.0.0.0 \
    MCP_PLATFORM=1
COPY --from=build /app/.next ./.next
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/data ./data
COPY mcp/package.json ./package.json
COPY mcp/next.config.mjs ./next.config.mjs
RUN chown -R node:node /app
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 || exit 1
CMD ["sh", "-c", "exec ./node_modules/.bin/next start -p \"${PORT}\" -H \"${HOSTNAME}\""]
