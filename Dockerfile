# 진단 릴리즈 v1.0.10 — 실제 10도구 정의(이름·설명·스키마)는 v1.0.8과 같고, 도구 응답만 고정 문장.
# v1.0.9(도구 1개) 결과에 따라 원인을 '도구 정의'와 '응답 데이터'로 가르기 위한 구성.
# 의존성 0(node:http · 스냅숏만) — 이미지가 작고 빌드가 빠르다.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8000 \
    HOSTNAME=0.0.0.0 \
    MCP_PLATFORM=1
COPY mcp/server.mjs ./server.mjs
COPY mcp/app/mcp/mcp-tools.snapshot.mjs ./app/mcp/mcp-tools.snapshot.mjs
RUN chown -R node:node /app
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1 || exit 1
CMD ["node", "server.mjs"]
