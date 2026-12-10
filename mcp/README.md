# archive-tools MCP — 원격 MCP 서버

「고문서 한 장」 큐레이션과 한국고문서자료관(archive.aks.ac.kr)을 AI 비서에서 바로 쓰게 하는
**원격 MCP 서버**입니다. 이 폴더만 Vercel에 배포하며, 저장소의 GitHub Pages(`examples/`)와
Claude 플러그인(`plugins/aks-archive-harvester`)은 그대로입니다.

| 항목 | 값 |
|---|---|
| 엔드포인트 | `https://archive-tools-mcp.vercel.app/api/mcp` |
| 프로토콜 | MCP **2025-06-18** · Streamable HTTP · **stateless**(세션 없이 매 요청 독립) |
| 도구 | **13종**(플랫폼 판: 기본 10 + `curation_skill`·`curation_script`·`curation_harness`) — 전부 `readOnlyHint` · `idempotentHint`, `openWorld`는 실시간 3종만 |
| 프롬프트 · 리소스 | **프롬프트 4종**(`prompts/list`·`prompts/get`) · **리소스 2종**(`resources/list`·`resources/read`) — 둘 다 정적 안내문이며 도구를 대신 실행하지 않음 |
| 응답 | 24KB 이내 · 같은 입력 → 같은 바이트(정렬 고정 · 시각 값 없음) |
| 실행 리전 | 서울(icn1) — 국내 공공 사이트 정상 접근용 |
| 실측 기록 | [VERIFICATION.md](VERIFICATION.md) — 데이터 재생성 바이트 일치 · 정적 26건 · 엔드포인트 23건 · MCP 클라이언트 13종 · **프롬프트 4종·리소스 2종** · **골든 평가 18문항 18/18 + 도구 계약 3/3** · **엣지케이스 71건 71/71** · **동시 부하 45/45 · 퍼징 19/19** |

## v1.3.1 — 스킬 · 스크립트 · 하네스 계층 (플랫폼 판 v130 후보)

같은 세 계층을 플랫폼 판(비 마이 에이전트 MCP Server)에도 싣습니다. **도구 10 → 13종**(프롬프트·리소스는 노출하지 않음 — 자동 안전 검수 대응).
스킬 12종 · 스크립트 8종 · 하네스 8단계(3중 게이트 · 다건 모드 `batch_synthesis`·`exhibition_pack`)이며, 하네스 커버리지는 플랫폼 판에서 **기본 도구 10/10**으로 표시됩니다.
- 스냅숏: `node scripts/tools-snapshot-handler.mjs --write` (핸들러를 직접 적재해 13도구를 굽는다 — server.mjs 는 스냅숏으로 tools/list 를 즉답)
- 검증: `node harness/selftest.mjs` 100/100 · `node tests/harness-golden/run.mjs` 30/30 · 컨테이너 프로브 13도구 · 지시문형 입력 반사 0 · 64자리 16진 0

## 도구

| 묶음 | 도구 | 하는 일 |
|---|---|---|
| 큐레이션 | `curation_search` | 200편 · 문서 726건에서 낱말 · 한자 · 인물 · 문서유형 · 연도로 검색 |
| | `curation_item` | 문서 한 건의 **판독 · 원문 · 번역 · 해제 · 요약 · 이야기** + 전시 · 활동지 · 카드뉴스 · IIIF · 원본 뷰어 링크 |
| | `curation_episode` | 한 편의 기획 의도 · 큐레이터 노트 · 문서 목록 · 산출물 |
| | `curation_people` | 인물 258명 — 이름이 적힌 문서와 편 |
| | `curation_timeline` | 726건 연표(1403–2000) |
| | `curation_quotes` | 문서 위 문장 763곳 — "현대어(原文)" 쌍 |
| | `doc_type` | 문서 유형 사전(79항목) + 유형별 실제 문서 |
| | `curation_lacuna` | 훼손 빈칸(□) **추정 후보** — 근거 6종 · 신뢰도 · 출처(EP.xx#y) · 원문 이미지. 원문은 고치지 않음 |
| | `curation_stats` | 규모 · 분포 · 데이터 지문 |
| 실시간 | `aks_catalog` | 한국고문서자료관 소장처 173곳 |
| | `aks_find` | 이름으로 소장처 찾기 |
| | `aks_manifest` | 소장처 안의 문서 목록(자료ID · 문서명 · 페이지 수 · 원본 뷰어) — 실시간 |
| 상태 | `health` | 버전 · 도구 목록 · 데이터 지문 · (선택) 자료관 접속 |
| 스킬 | `curation_skill` | 과업별 플레이북 12종(입력·도구 체인·출력 규격·금지·점검) |
| 스크립트 | `curation_script` | 결정론 8종(정규화·교차 채점·인용·출처·연호/간지·이칭·다건 교차·내보내기 검사) |
| 하네스 | `curation_harness` | 8단계 오케스트레이터 · 3중 게이트 · 다건 모드 · 기본 도구 10종 커버리지 |

## 프롬프트 · 리소스 (MCP 풀스펙)

도구 13종의 계약은 그대로 두고, "어떤 순서로 부르면 되는가"를 프롬프트와 리소스로도 안내합니다.
`mcp-handler` 1.1.0이 넘겨 주는 `@modelcontextprotocol/sdk` 1.26.0의 `McpServer`가
`server.prompt()`·`server.resource()`를 지원하므로, 초기화 응답의 `capabilities`에
`prompts`·`resources`가 함께 실립니다.

| 프롬프트 | 인자 | 안내하는 일 |
|---|---|---|
| `lacuna-verify` | `doc` · `text` | `curation_lacuna` → `curation_item`(원문 문맥) → `aks_manifest`(소장처 원문 대조) → 검토 표 4단계 |
| `episode-curation` | `query` · `episode` | `curation_search` → `curation_episode` → `curation_timeline` → 전시 페이지 · 3D 전시관(`museum.html#ep…`) · 활동지 · 카드뉴스 |
| `lineage-trace` | `person` | `curation_people` · `curation_quotes` · `curation_search` · `curation_timeline`으로 세대별 흐름 |
| `archive-cross-check` | `doc` | `curation_item`(meta) → `aks_find` → `aks_manifest`로 한국고문서자료관 원문 소장처 대조 |

| 리소스 | 내용 |
|---|---|
| `archive://corpus/overview` | 코퍼스 규모(편 200 · 문서 726 · 소장처 131 · 인용 763) · 빈칸 현황(문서 179 · 756자리/1,059자) · 13도구 사용 지침 · 24KB 한도 |
| `archive://lacuna/methodology` | 원문 불변 · 미확정 가설 원칙 · 근거 ①~⑥ · 신뢰도 등급 · 규칙 사전의 단일 출처 · 알려진 한계 |

- 프롬프트 본문은 상황에 맞춰 인자를 끼워 넣은 한국어 안내문이고, 리소스 본문은 데이터셋에서 계산한 수치를 담은 Markdown입니다(같은 요청 → 같은 바이트).
- 없는 프롬프트·리소스 이름은 서버 오류가 아니라 JSON-RPC `-32602 not found`로, 필수 인자 누락은 스키마 오류로 돌아옵니다.

## 빈칸(□) 추정 — `curation_lacuna`

훼손·마모로 읽지 못한 `□`에 대해 **원문은 그대로 두고** 근거·신뢰도·출처·원문 이미지가 붙은
가설만 냅니다. 근거는 ① 관용구·서간 투식 ② 날짜·간지·관직·수량 정형 ③ 전거 ④ 같은 데이터셋
다른 문서와의 문맥 교차 ⑤ 원문 이미지(사람이 확인) ⑥ 잔획·부수 단서(`partial_clue`) 여섯 가지입니다.

- 엔진: `lib/lacuna.js` (파이썬 `plugins/lacuna-inference/…/scripts/lacuna_infer.py` 를 그대로 옮긴 것 — 748문서 808자리 실측 대조 0건 불일치)
- 규칙 사전의 단일 출처: `plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md`
  → `python3 scripts/sync_lacuna_rules.py` 가 `lib/lacuna_rules.js` 를 만듭니다(CI가 동기화 대조).
- `curation_lacuna(id="EP.02#2")` → `陰曆八月二十□行` 의 후보 **日**(신뢰도 높음),
  `curation_lacuna(ep="145")` → 그 편에서 □가 있는 문서 요약, 인자 없이 → 데이터셋 개요.
- **임의 텍스트** — `curation_lacuna(text="兼□□使爲差定事", doc_type="전령")` → **防禦**(높음, 코퍼스 4건).
  `text`는 □를 넣은 한문 2,000자까지, 코퍼스 748건을 기준으로 즉시 추론합니다(빈 값·□ 없음·길이 초과는 한국어 안내).
  `id` > `ep` > `text` > 개요 순입니다.

## 데이터는 어디서 오나

`data/curation.json`은 손으로 쓰지 않습니다. 저장소의 실제 산출물에서 생성합니다.

```
python3 mcp/scripts/build_dataset.py      # examples/*/selection.csv + record.json + curator.md
                                          # + analysis-data.json + viewer-data.json
                                          # + studio.py GLOSSARY / find_quotes
```

- 편 200 · 문서 726 · 소장처 131곳 · 1403–2000년 · 판독 한자 44,093자 · 원문 인용 763곳 · 인물 258명
- 위 수치는 `examples/analysis-data.json`(통합 분석 페이지가 쓰는 값)과 **정확히 같아야** 하고, CI가 대조합니다.
- `data/aks_catalog.json`은 archive.aks.ac.kr의 소장처 트리를 받아 둔 스냅숏입니다(2026-11-28, 173곳).

## 만들고 확인하기

```bash
cd mcp
npm ci
python3 scripts/build_dataset.py     # 데이터셋 재생성(같은 저장소 상태면 같은 바이트)
node scripts/ci-verify.mjs           # 정적 검증 26건
npx next build && npx next start -p 3111
python3 scripts/verify_endpoint.py --url http://127.0.0.1:3111/api/mcp --repeat 3
node scripts/client-check.mjs         # 실제 MCP 클라이언트(SDK)로 붙어 도구 13종 + 프롬프트·리소스 호출
python3 scripts/stress_edge.py        # 엣지케이스 54건 + 도구별 min/median/p95 (운영 기본)
python3 evals/golden_10.py            # 골든 평가 15문항(운영 기본)
```

CI는 `mcp/ci/mcp-verify.yml`(데이터 재생성 대조 · 정적 21건 · 빌드 · 엔드포인트 실측)입니다.

잘못된 입력은 zod 영어 오류 대신 **한국어 안내**로 돌려줍니다 — 없는 편·뒤집힌 연도·범위 밖 숫자·허용 밖 `part`·
너무 긴 질의는 무엇을 고쳐 다시 부르면 되는지 알려 주고, `aks_manifest`의 `data_url`은
`archive.aks.ac.kr`만 받습니다(서버가 다른 주소를 대신 열지 않도록).

`verify_endpoint.py`는 initialize · tools/list · 도구 13종 실호출 · **같은 질의 여러 번 실행해
바이트 일치** · 24KB 한도 · 세션 헤더 없이 동작을 확인합니다. 운영 URL을 그대로 넣어 점검할 수 있습니다.

## 배포 (Vercel 빌드 CPU 0원)

`mcp/ci/deploy-prebuilt.yml`(→ `.github/workflows/`, 이유는 [mcp/ci/README.md](ci/README.md))이 GitHub Actions 러너에서 `vercel build`로 빌드를 끝내고
`vercel deploy --prebuilt`로 산출물만 올립니다. Vercel 쪽에서는
**Settings → Build and Deployment → Ignored Build Step = "Don't build anything (exit 0)"** 으로 두어
Git push 때 중복 빌드가 돌지 않게 합니다. 기계는 **Standard**(함수 1,769MB · 1 vCPU)를 씁니다.

필요한 Repository secret은 `VERCEL_TOKEN` 하나입니다(값은 로그·파일에 남기지 않습니다).

## 예절과 한계

- **읽기 전용.** 이 서버는 아무것도 내려받거나 저장하지 않고, `aks_*` 도구는 자료관 사이트에서 메타데이터만 읽습니다(동시 요청 4개 이하, 정직 UA — 브라우저 위장 없음).
- 판독 · 번역 · 해제는 **사람 대조 전 초안**이 섞여 있습니다. `검토` 칸이 비어 있으면 응답도 그렇게 밝힙니다.
- 고문서 이미지의 이용·재배포는 소장처 동의가 필요합니다(한국학중앙연구원 한국고문서자료관).
- 텍스트 CC BY 4.0 · 코드 MIT.
