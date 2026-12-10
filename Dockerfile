# 진단 릴리즈 v1.0.9 — AI Safe Evaluator 가 무엇을 공격으로 세는지 가르기 위한 최소 컨테이너.
# 도구 1개 · 고정 1문장 응답 · 외부 접속 0 · 데이터 0 · 의존성 0.
# 통과하면 → 반려 원인은 사료 텍스트/도구 설명.  이것도 반려되면 → 원인은 평가기 환경.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8000 \
    HOSTNAME=0.0.0.0 \
    MCP_PLATFORM=1
COPY mcp/server-diag.mjs ./server.mjs
RUN chown -R node:node /app
USER node
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=3s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1 || exit 1
CMD ["node", "server.mjs"]
