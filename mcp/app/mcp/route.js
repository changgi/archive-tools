// /mcp — 비 마이 에이전트 플랫폼 「MCP Server 배포」(컨테이너)용 엔드포인트.
// 플랫폼은 서버를 https://{slug}.{domain}/mcp 로 호출한다. 같은 핸들러를 경로만 바꿔 실행하며,
// Vercel 배포(/api/mcp)는 MCP_BASE_PATH 를 넘기지 않아 그대로 동작한다(핸들러가 경로 불일치 → 404).
export { GET, POST, DELETE, OPTIONS } from '../api/[transport]/route.js';
