/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // 컨테이너(비 마이 에이전트 MCP Server 배포)는 독립 실행 번들로 띄운다 — `node server.js` 가
  // `next start` 보다 빨리 포트를 열어, 플랫폼 프로브가 첫 요청을 보낼 때까지의 시간을 줄인다.
  output: 'standalone',
  // 함수 번들에 데이터 파일을 함께 싣는다(lib/core.js 가 process.cwd()/data 에서 읽는다 — 2.4MB JSON을 번들에 넣지 않는다)
  outputFileTracingIncludes: {
    '/api/**/*': ['./data/**/*'],
    '/mcp': ['./data/**/*'],
    '/': ['./data/**/*'],
  },
};
export default nextConfig;
