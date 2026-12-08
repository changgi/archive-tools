# 보안 정책 · 취약점 제보

`archive-tools`는 공개 MCP 엔드포인트(`https://archive-tools.archives.ai.kr/api/mcp`)와 정적 전시 사이트, 그리고 원문 자료를 처리하는 도구 묶음입니다. **공개 이슈 대신** 아래 비공개 경로로 알려 주세요. 판독 오류·번역 제보는 보안 문제가 아니므로 [CONTRIBUTING.md](CONTRIBUTING.md)의 「판독 고침 제보」를 써 주세요.

## 제보하는 방법

| 경로 | 주소 |
|---|---|
| **GitHub 비공개 제보** (권장) | 저장소 → **Security** 탭 → **Report a vulnerability** → https://github.com/changgi/archive-tools/security/advisories/new |
| **메일** | **chgsong@naver.com** — 제목 앞에 `[SECURITY]` |

담아 주시면 좋은 것:

- 무엇이 문제인지 한 줄 요약, 영향받는 곳(예: MCP 도구 `curation_item`, `examples/` 페이지, `plugins/aks-archive-harvester/scripts/`))
- 재현 방법 — **실제 소장처 자료나 개인정보는 넣지 말고** 공개된 예제나 가짜 값으로
- 영향(정보 노출 · 위조 · 실행 · 서비스 거부)과 확인한 환경(브라우저 · Python 판본 · MCP 클라이언트)

## 다루는 범위

| 범위 안 | 범위 밖 |
|---|---|
| MCP 서버(`mcp/`)와 도구 13종 — 입력 검증, 업스트림 요청, 응답 처리 | 한국고문서자료관 · 각 소장처 시스템 자체의 결함(해당 기관에 알려 주세요) |
| `plugins/aks-archive-harvester/` 스크립트(수집·판독·검토·빌드) | MCP 클라이언트(Claude Desktop · Cursor 등)의 결함 |
| `examples/` · `presentation/` 정적 페이지(브라우저 안에서 도는 검색·내보내기) | Vercel · GitHub Pages 플랫폼 자체 |
| 생성 파일(CSV · DOC · ZIP · ICS · 자막)의 처리 | 판독 내용의 학술적 정확성(→ 판독 고침 제보) |

특히 관심 있게 보는 것:

- **프롬프트 주입**: 문서 본문·메타데이터에 심긴 지시문이 MCP 도구의 판단이나 출력(인용·요약)을 바꾸는 경우
- **경로·URL 처리**: 도구가 입력에서 받은 경로·URL로 예상 밖의 파일·호스트에 접근하는 경우(SSRF 포함)
- **생성 문서**: 브라우저에서 만드는 `.doc`·`.zip`·`.csv`에 스크립트가 섞여 들어가거나, 외부로 전송되는 경우(설계상 전송 0건)
- **개인정보**: 근대 명부의 실명 등이 예상 밖의 파일(로그·캐시·내보내기)로 새는 경우
- **소장처 예의**: 자료관 서버 동시 접속 수 기본값을 넘기는 요청을 유발하는 결함

## 이 저장소에 없는 것

- **비밀 키가 없습니다.** 공개 엔드포인트는 키 없이 동작합니다. 키처럼 보이는 값이 보이면 그것부터 알려 주세요.
- **원본 이미지를 재배포하지 않습니다.** 이미지 저작권은 소장처에 있습니다 — [NOTICE.md](NOTICE.md).

## 응답

| 단계 | 목표 |
|---|---|
| 접수 확인 | 3일 안 |
| 영향·심각도 1차 판단 | 7일 안 |
| 고침·배포 | 심각도에 따라 — 개인정보 노출 · 프롬프트 주입에 의한 오판은 우선 |
| 공개 | 고침이 배포된 뒤, 제보자와 시점을 합의해 GitHub Security Advisory로 공개 |

혼자 운영하는 저장소라 위 기간을 넘길 수 있습니다. 넘길 것 같으면 먼저 알려 드립니다.

## 신고자 보호

선의로 제보해 주신 분에게 법적 조치를 취하지 않습니다. 다만 **다른 사람의 자료·개인정보를 열람·보관·공개하는 행위**, 서비스 중단, 소장처·기관 시스템에 대한 침해 시도는 이 보호에 포함되지 않습니다. 재현은 **공개 예제나 본인이 만든 값**으로, 부하를 주지 않는 선에서 해 주세요(자료관 동시 접속 수 기본값 유지).

---

### English summary

Please report vulnerabilities **privately** — GitHub **Security → Report a vulnerability** (https://github.com/changgi/archive-tools/security/advisories/new) or **chgsong@naver.com** with `[SECURITY]`. In scope: the MCP server and its 13 tools, the harvesting/reading scripts, the static exhibition pages, and the documents they generate in the browser. Highest severity: prompt injection from document text that changes a tool's output, SSRF or path access through tool inputs, and personal data leaking into logs or exports. Out of scope: the holding institutions' own systems, MCP clients, and hosting platforms. Misreadings and translation errors are **not** security issues — use the 「판독 고침 제보」 flow instead. Acknowledgement within 3 days, initial assessment within 7. Good-faith reports will not lead to legal action; please keep requests within the archive's concurrency limits.
