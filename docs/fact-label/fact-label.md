# AI 신뢰성 사실 라벨 — archive-tools v1.3.1 (MCP 도구 16종)

- 종합 등급 **B** (최저 E) · claim 8 × TCM 7
- L1 2 · L2 6 · L3 0 · 실측 6 · 측정불가 3
- 전송 **0바이트 무전송** · 승인 게이트 P0 읽기(전 도구 readOnly) / P1 후보를 사람이 승인한 뒤 문서에 반영 / P2 외부 쓰기 없음 · 강등 sLLM 없음 → 규칙 엔진 86종(토큰 0) → 후보 없음으로 표시하고 원문 □ 유지(추정값을 지어내지 않음)

| claim | 값 | 등급 | 근거 |
|---|---|---|---|
| 고문서 판독·번역·해제 726건 · 편 200편 (L2/measured) | 726 건 | B | https://github.com/changgi/archive-tools/blob/main/mcp/VERIFICATION.md |
| 빈칸(□) 후보 판정 — 756자리 가운데 373자리 (L2/measured) | 373 자리 | B | https://github.com/changgi/archive-tools/blob/main/README.md |
| 후보를 내지 않은 383자리는 비워 둠(초서·인명·지명) (L2/measured) | 383 자리 | B | https://github.com/changgi/archive-tools/blob/main/README.md |
| 원격 MCP 도구 16종(읽기 전용) (L2/measured) | 16 종 | B | https://archive-tools.archives.ai.kr/api/mcp |
| 운영 MCP 단건 판정 중앙값 0.194초 (L2/measured) | 194 밀리초 | B | https://github.com/changgi/archive-tools/blob/main/README.md |
| 로컬 MCP(127.0.0.1)에서 외부 전송 0바이트로 같은 판정 (L2/measured) | 0 바이트 | B | https://github.com/changgi/archive-tools/blob/main/mcp/scripts/local-mcp-server.mjs |
| 원문의 □는 한 글자도 고치지 않고 후보·근거만 제시 (L1/code) | — | D | https://github.com/changgi/archive-tools/blob/main/plugins/lacuna-inference/SKILL.md |
| sLLM은 요약·설명 문장만 쓰고 □ 확정·근거 없는 인용은 하지 않음 (L1/ai) | — | E | — |

## 측정불가 (감점 없음)
- 빈칸 추정 정밀도·재현율 — 사람이 원본과 대조해 정답을 확정한 표본이 아직 없다 — 미측정을 100%로 적지 않는다
- 동시 100호출 처리량 — 부하 시험 표본이 없다 — 단건 왕복 시간만 쟀다
- aks_* 실시간 조회 응답 시간 — 한국고문서자료관 서버 상태에 따라 매번 달라져 고정값을 주장하지 않는다
