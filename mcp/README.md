# archive-tools MCP — 원격 MCP 서버

「고문서 한 장」 큐레이션과 한국고문서자료관(archive.aks.ac.kr)을 AI 비서에서 바로 쓰게 하는
**원격 MCP 서버**입니다. 이 폴더만 Vercel에 배포하며, 저장소의 GitHub Pages(`examples/`)와
Claude 플러그인(`plugins/aks-archive-harvester`)은 그대로입니다.

| 항목 | 값 |
|---|---|
| 엔드포인트 | `https://archive-tools-mcp.vercel.app/api/mcp` |
| 프로토콜 | MCP **2025-06-18** · Streamable HTTP · **stateless**(세션 없이 매 요청 독립) |
| 도구 | **17종** — 기본 14종 + 스킬·스크립트·하네스 3종. 전부 `readOnlyHint` · `idempotentHint` · `openWorldHint`는 `aks_*` 3종만 true · `search_tools`(Tool Search) + 대용량 9종 `summary_only` |
| 프롬프트 · 리소스 | **프롬프트 10종**(고정 4 + `skill-<id>` 6) · **리소스 4종** — 정적 안내문이며 도구를 대신 실행하지 않음 |
| 계층 구조 | **스킬 12종 · 스크립트 8종 · 하네스 8단계/3게이트(다건 모드 포함)** — `curation_skill` · `curation_script` · `curation_harness` |
| 응답 | 24KB 이내 · 같은 입력 → 같은 바이트(정렬 고정 · 시각 값 없음) |
| 실행 리전 | 서울(icn1) — 국내 공공 사이트 정상 접근용 |
| 실측 기록 | [VERIFICATION.md](VERIFICATION.md) — 데이터 재생성 바이트 일치 · 정적 26건 · 엔드포인트 23건 · MCP 클라이언트 13종 · **프롬프트 4종·리소스 2종** · **골든 평가 18문항 18/18 + 도구 계약 3/3** · **엣지케이스 71건 71/71** · **동시 부하 45/45 · 퍼징 19/19** |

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
| 스킬 | `curation_skill` | 과업별 플레이북 12종 — 입력 · 도구 체인 · 출력 규격 · 금지 사항 |
| 스크립트 | `curation_script` | 결정론 실행 8종 — 정규화 · 교차 채점 · 인용 검증 · 출처 · 연호/간지 · 이칭 · 다건 교차 · 내보내기 검사 |
| 하네스 | `curation_harness` | 8단계 전 기능 오케스트레이션 — 근거·환각·안전 3중 게이트 · 기본 도구 13종 커버리지 |

## 스킬 · 스크립트 · 하네스 (v1.3.0)

MCP 서버가 도구 나열을 넘어 **과업 단위로 완주하는 구조**를 스스로 갖습니다.

| 계층 | 자리 | 무엇을 갖고 있나 | 노출 |
|---|---|---|---|
| **스킬** | `mcp/skills/index.mjs` | 과업별 플레이북 12종 — 여섯 칸(언제 · 입력 · 도구 체인 · 출력 규격 · 금지 사항 · 자기 점검) | `curation_skill` 도구 · 프롬프트 `skill-<id>` · 리소스 `archive://skills/index` |
| **스크립트** | `mcp/scripts/ops/*.mjs` | 결정론 모듈 8종 — 정규화 · 교차 채점 · 인용 검증 · 출처 · 연호/간지 · 이칭 · 다건 교차 · 내보내기 검사 | `curation_script` 도구 · 각 모듈은 `node`에서 직접 import |
| **하네스** | `mcp/harness/*.mjs` | 8단계 오케스트레이터 · 다건 모드(batch_synthesis·exhibition_pack) · 3중 게이트 · 도구 커버리지 · 자기검증(100건) · 골든 30문항 | `curation_harness` 도구 · 리소스 `archive://harness/contract` |

### 스킬 12종

| id | 이름 | 언제 |
|---|---|---|
| `doc-read` | 고문서 판독·번역 읽기 | 낯선 문서 한 건을 원문·번역·해제까지 읽어 정리 |
| `lacuna-restore` | 빈칸(□) 복원 검증 | □ 후보를 근거·신뢰도와 함께 검토(원문 불변) |
| `exhibit-plan` | 전시 기획 | 주제·시대로 편을 묶어 도슨트·동선·산출물까지 |
| `lesson-plan` | 교사용 수업안 | 한 편으로 45~50분 수업(발문·정답·유의점) |
| `rights-check` | 소장처 권리 확인 | 이미지 사용 전 소장처·출처·열람 경로 정리 |
| `cross-check` | 원문 대조 | 큐레이션 문서와 한국고문서자료관 원문 대조 |
| `docent_script` | 도슨트·3D 전시 해설 대본 | 편 하나로 3~8분 해설·음성 대본(동선·시간 배분) |
| `academic_citation` | 논문·학술 서지 | 각주·참고문헌·서지 요소·RIS/BibTeX |
| `bilingual_edition` | 한영 병기 출판·전시 조판 | 도록·패널의 KO/EN 병기와 용어 대조 |
| `quiz_worksheet` | 체험·교육용 퀴즈·문항 | 4지선다·단답 문항과 정답·해설 |
| `rights_clearance_letter` | 소장처 게재 허락 문의 초안 | 책·전시·웹 이용 허락 메일 초안 |
| `timeline_chronology` | 연표·사건 편년 재구성 | 연도·간지와 함께 시간순 재구성 |

### 하네스 8단계 · 3게이트

```
계획 → 탐색 → 전문 → 빈칸 → 스크립트 → 근거 → 게이트 → 고지
                                      │        │
                                      │        ├─ 근거 게이트: 후보 규칙 ID · 코퍼스 인용 · 인용문 원문 대조
                                      │        ├─ 환각 게이트: 보고서 한자가 데이터셋 안의 글자인가
                                      │        └─ 안전 게이트: 64자리 16진 0 · 입력 반사 0 · 민감 패턴 0 · 역할 표기 0
                                      └─ score · cite · normalize · provenance
```

- **건너뛸 수 없습니다.** 대상에 해당하지 않는 단계는 이유와 함께 `해당 없음`으로 남고, 판정 줄에 `단계 8/8`이 찍힙니다.
- **도구 커버리지 13/13.** 기본 도구 13종이 모두 표에 나오며, `실패`가 하나라도 있으면 판정이 `미완주`가 됩니다. `aks_*` 3종은 기본이 `준비`이고 `remote=true`일 때만 한국고문서자료관을 실제로 조회합니다(응답 시간·비결정성 때문).
- **안전 게이트는 검사만 하지 않고 고칩니다.** 64자리 16진 지문(플랫폼 AI Safe Evaluator가 비밀값으로 판정한 원인) · 지시문형 입력 반사 · 전자우편·전화·주민번호·카드 꼴을 찾아 중립 표기로 바꾸고 내역을 보고합니다.
- **정직 규칙.** 검토 기록 없는 문서는 "사람 대조 전 초안", 후보 없는 자리는 "사람 판독 필요", 후보는 언제나 "미확정 참고용 가설"입니다.

```bash
curation_harness(doc="EP.145#1")                       # 8단계 완주 · 게이트 3/3
curation_harness(ep="145", skill="docent_script")       # 도슨트 해설 대본
curation_harness(text="兼□□使爲差定事")                  # 문서 없이 코퍼스 대조
curation_harness(doc="EP.145#1", stage="gate")          # 한 단계만 보기
curation_harness(mode="batch_synthesis", docs="EP.145#1,EP.145#2,EP.31#5")   # 다건 종합
curation_harness(mode="exhibition_pack", ep="145")      # 전시 패키지(구성안·도슨트·연표·권리·내보내기 검사)
curation_skill(skill="lacuna-restore")                  # 플레이북 전문
curation_script(name="score", id="EP.02#2")             # 교차 채점(근거 채널 8개)
curation_script(name="era_calendar_convert", value="康熙四十四年")   # 1705 · 乙酉
```

### 다건 모드 · 계측 · 폴백

| 모드 | 하는 일 | 출력 |
|---|---|---|
| `single`(기본) | 문서 한 건 8단계 | 판독·빈칸·스크립트·게이트·고지 |
| `batch_synthesis` | 문서 2~8건을 엮어 종합 | 대상 목록 · 문서별 □/후보 · 공통 인물 · 소장처·유형 · **근거 밀도** · 폴백 내역 |
| `exhibition_pack` | 한 편·여러 문서를 전시로 묶음 | **구성안 · 점별 도슨트 초안 · 연표 · 출처·권리 · 내보내기 검사** · 게이트 |

- **계측** — `timing=true`면 단계별 소요시간·호출 수를 붙입니다(기본은 끔 — 같은 입력에 같은 바이트를 지키기 위해). 소요시간·근거 밀도는 `meta.metrics`로도 돌려줍니다.
- **폴백** — 없는 ID는 검색으로 다시 찾고, 그래도 없으면 "제외"로 기록하며 나머지 문서로 끝까지 갑니다(판독 실패 문서도 목록에 남김).
- **골든 벤치마크** — `mcp/tests/harness-golden/` **30문항**(스킬 12 · 스크립트 8 · 다건 3 · 안전 3 · 결정성)이 회귀를 잡습니다.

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

| `skill-<id>` (6종) | `doc-read` · `lacuna-restore` · `exhibit-plan` · `lesson-plan` · `rights-check` · `cross-check` — 스킬 정의를 그대로 안내문으로 |

| 리소스 | 내용 |
|---|---|
| `archive://corpus/overview` | 코퍼스 규모(편 200 · 문서 726 · 소장처 131 · 인용 763) · 빈칸 현황(문서 179 · 756자리/1,059자) · 16도구 사용 지침 · 24KB 한도 |
| `archive://lacuna/methodology` | 원문 불변 · 미확정 가설 원칙 · 근거 ①~⑧·⑩ · 신뢰도 등급 · 규칙 사전의 단일 출처 · 알려진 한계 |
| `archive://skills/index` | 스킬 6종의 언제·체인 요약 |
| `archive://harness/contract` | 하네스 8단계 · 3게이트 · 커버리지 규칙 · 정직 원칙 |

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
node scripts/ci-verify.mjs           # 정적 검증(도구 17종 · 스킬 12 · 스크립트 8 · 골든 30문항) · node scripts/test-search.mjs(Tool Search·요약 29건)
node harness/selftest.mjs            # 하네스 자기검증 100건(단위·통합·다건·게이트·결정성·안전 스캔)
node tests/harness-golden/run.mjs    # 골든 벤치마크 30문항(회귀)
node scripts/local-mcp-server.mjs --port 3111   # Next 빌드 없이 같은 라우트를 로컬에서(선택)
npx next build && npx next start -p 3111
python3 scripts/verify_endpoint.py --url http://127.0.0.1:3111/api/mcp --repeat 3
node scripts/client-check.mjs         # 실제 MCP 클라이언트(SDK)로 붙어 도구 17종 + 프롬프트·리소스 호출
python3 scripts/stress_edge.py        # 엣지케이스 54건 + 도구별 min/median/p95 (운영 기본)
python3 evals/golden_10.py            # 골든 평가 15문항(운영 기본)
node scripts/kakao-selftest.mjs      # 카카오 스킬 65발화 + 칩 재생 + 퀴즈·힌트·시대·일상어·타임머신·구경 + 낱말·한도 전수(로컬)
node scripts/build_kakao_index.mjs   # 빈칸 문서 목록·퀴즈 후보를 data/kakao_index.json 으로 굽기(--check 로 대조)
node scripts/kakao-selftest.mjs --url https://archive-tools.archives.ai.kr/api/kakao/skill   # 같은 점검을 운영 주소로
node scripts/kakao-callback-test.mjs # 콜백(useCallback) 형식 · callbackUrl POST 실측
```

CI는 `mcp/ci/mcp-verify.yml`(데이터 재생성 대조 · 정적 21건 · 빌드 · 엔드포인트 실측)입니다.

잘못된 입력은 zod 영어 오류 대신 **한국어 안내**로 돌려줍니다 — 없는 편·뒤집힌 연도·범위 밖 숫자·허용 밖 `part`·
너무 긴 질의는 무엇을 고쳐 다시 부르면 되는지 알려 주고, `aks_manifest`의 `data_url`은
`archive.aks.ac.kr`만 받습니다(서버가 다른 주소를 대신 열지 않도록).

`verify_endpoint.py`는 initialize · tools/list · 도구 17종 실호출(스킬·스크립트·하네스 포함) ·
**같은 질의 여러 번 실행해 바이트 일치** · 24KB 한도 · 세션 헤더 없이 동작 ·
새 도구 응답의 64자리 16진·입력 반사·민감 패턴 0건을 확인합니다. 운영 URL을 그대로 넣어 점검할 수 있습니다.

## 카카오톡 챗봇 스킬 (`/api/kakao/skill`)

카카오 i 오픈빌더 봇 **`archive100`** 의 폴백 블록이 이 주소를 부릅니다 — 카톡에서 고문서를 낱말·인물·연도로
찾고, 훼손된 빈칸(□) 후보와 뜻풀이까지 받습니다. 주소는 `/api/mcp` 와 **다른 경로**라 MCP 동작과 무관합니다.

**v1.3 — 초등학생도 술술 읽는 눈높이(2026-12-12).** 기록학 용어(소장처·유형·신뢰도 0.94·데이터셋 726건…)를 화면에서
걷어내고, 옛 문서를 **쉬운 이름 한 줄**로 부릅니다(`lib/kakao-friendly.js` — 홍패 `옛날 과거시험 합격증`, 명문 `집·땅 계약서`,
분재기 `가족 재산 나눔 문서`, 준호구 `옛날 주민등록등본`, 교지 `임금님의 임명장` … 문서 종류 179가지 전부).
AI 추측의 정도는 숫자 대신 `자신 있어요 / 반반이에요 / 글쎄요`로만 말하고, □ 고지는 쉬운 문장으로 그대로 남깁니다.

| 항목 | 값 |
|---|---|
| 스킬 URL | `https://archive-tools.archives.ai.kr/api/kakao/skill` (**POST**) |
| 헬스체크 | 같은 주소 **GET** → 200 JSON(서비스·데이터 지문·계약 요약) |
| 인증 | 없음(읽기 전용 · 공개 데이터 · 개인정보 저장 0) |
| 응답 | `Content-Type: application/json;charset=UTF-8` · `{"version":"2.0","template":{"outputs":[…],"quickReplies":[…]}}` |
| 한도 | `outputs` 1~3 · `quickReplies` ≤10 · `simpleText.text` ≤1,000자(500자 넘으면 '전체 보기') · 카드 제목 50자·설명 230자 · `listCard` 항목 5개 · `carousel` 10장 · 응답 30,720B |
| 말풍선 | `simpleText` · `basicCard`(1:1 원문 이미지·버튼 2개) · `listCard`(목록·목차) · `carousel(basicCard)`(다건 4장) |
| 시간 | 평상시 **0.4초 안쪽 즉답**. 3.5초 예산을 넘기면 `{"version":"2.0","useCallback":true}` 로 먼저 답하고 `userRequest.callbackUrl` 로 최종 응답 POST |

### 요청 계약

폴백 블록은 **파라미터가 비어 있어** 질문은 `userRequest.utterance` 한 곳으로만 옵니다. `userRequest.user.id` 는
채널 친구별 고정 ID인데, 이 서버는 **받기만 하고 저장·기록하지 않습니다**(응답에도 남기지 않음).
콜백이 켜진 블록이면 `userRequest.callbackUrl`(5분·1회용)이 함께 오고, 스킬 요청 헤더에 콜백 토큰이 있으면 그대로 되돌려 줍니다.
블록에서 엔티티를 뽑아 보내는 경우(`action.params.query` · `doc` · `field`)도 함께 읽습니다.

### 알아듣는 말

| 의도 | 예 | 하는 일 |
|---|---|---|
| 첫인사 | `안녕` · `처음` · `도움말` · `뭐야` | 다정한 환영 인사 + 호기심 버튼 5개(`🧩 빈칸 맞히기 퀴즈` · `👑 조선 왕조 타임머신` · `🏠 옛날 계약서·합격증 구경` · `✨ 오늘의 재미있는 옛날 문서` · `🕳️ 빈칸 뚫린 문서`) |
| 검색 | `홍패` · `노비` · `이언적` · `혼인 문서` | `carousel` 4장(원문 이미지 1:1 · 연도·쉬운 이름 · 한 줄 해설 · `자세히 보기`/`빈칸 맞히기`). 쉬운 이름이 있는 낱말이면 그 뜻을 한 줄 앞세웁니다 |
| 연도 | `1650년 문서` | 그 해 문서를 `listCard`로. 없으면 가장 가까운 해를 밝힘(지어내지 않음) |
| 시대 | `영조 때 문서` · `17세기` · `1800년대` · `조선시대 혼인 문서` | 왕 재위(27명)·세기·연대·시대를 실제 연도 범위로 걸러 최신순 5장. `영조 임금님은 오래 나라를 다스린 임금님이에요`처럼 한 줄 소개. 범위에 문서가 없으면(예: 세종) 가장 가까운 때를 밝힘 |
| 타임머신 | `조선 왕조 타임머신` | 문서가 있는 임금님 5명(선조·숙종·영조·정조·고종)을 `listCard`로 — 누르면 그 시대 문서로 |
| 계약서 구경 | `옛날 계약서·합격증 구경` | 쉬운 갈래 5종(집·땅 계약서 · 과거시험 합격증 · 임명장 · 가족 재산 나눔 · 옛날 편지)과 장수를 `listCard`로 — 누르면 그 계열 카드 |
| 일상어 | `집 판 문서` · `임명장` · `과거 합격증` · `유산` · `세금` · `노비` | 요즘 말을 옛 문서 이름으로 옮겨(`옛날엔 …였어요`) 장수·종류 내역과 함께 카드로 |
| 엉뚱한 말 | `재밌는 거` · `먹는 거` · `이순신` · `학교` · `공부` | 막히지 않게 재치 있게 받아 넘기고 바로 누를 카드 4장. 문서가 있는 말(학교·공부)은 결과 카드에 한 줄만 앞세움 |
| 간직한 곳·가문 | `진주류씨` · `경성당` · `제주` · `사찰` · `문중` | 문중 이름·지역·종류(문중·사찰·서원·마을·향교·박물관)로 간직한 곳 목록(`listCard`). 같은 집안이 여러 묶음이어도 한 곳으로 묶어 셉니다 |
| 문서 종류 | `관고 문서` · `차첩 문서` | 그 종류만 모아 최신순 `listCard`(+ 쉬운 이름 한 줄) |
| 묶음·문서 | `17편` · `EP.17#3` · `17편 3번` | 묶음 문서 목록(`listCard`) 또는 문서 전문 카드 + `누가 · 언제(왕 연도) · 왜` 문단 |
| 빈칸 추측 | `빈칸 추정 예시` · `EP.145#1 빈칸 추정` · `17편 3번 빈칸` | □자리별 `AI가 고른 글자`·다른 후보·왜 그렇게 봤는지(원문 □ 불변 + `AI가 앞뒤 문장을 보고 빈칸(□)을 추측한 거예요. 실제 옛날 문서는 그대로 보존돼요!`) |
| 낱말 뜻 | `고신이 뭐야` · `차첩 뜻` | 쉬운 뜻 한 줄 + 실제 문서 예(`listCard`) |
| 퀴즈 | `빈칸 맞히기 퀴즈` · `퀴즈 1 힌트` · `퀴즈 1 정답 防` · `퀴즈 1 정답 보기` | 하루 한 문제 3지선다 · 격려하는 채점 · 쉬운 해설. `💡 힌트 보기`는 `힌트 요정`이 앞뒤 뜻만 짚어 주고 정답 글자는 □로 가림, 채점 뒤 `다음 문제`로 연속 도전(상태 없이 날짜+번호로 고정) |
| 목록·테마 | `인기 질문` · `테마로 찾기` | 인기 질문 5개 · 테마 5종(가족·임명·편지·소송·과거)을 `listCard`로(장수는 데이터에서 셉니다) |
| 오늘의 문서 | `오늘의 재미있는 옛날 문서` · `오늘의 고문서` | 한국 날짜로 고정된 문서 한 장(같은 날 = 같은 문서) |
| 도움말·통계 | `도움말` · `통계` | 쓰는 법(누를 수 있는 목록) · 규모(200묶음 · 726장 · 간직한 곳 131곳 · 빈칸 179장 756군데) |

없는 사료는 없다고 밝힙니다(예: "승정원일기" → 이 보물창고에 없음 + 무엇을 담고 있는지 안내). 낱말이 맞지 않으면
낱말 사전과 문서 종류에서 글자·자리 겹침으로 후보를 찾아 `혹시 이걸 찾았어?` 목록으로 제안하고(예: `서찰`→서목·간찰·서간),
그래도 없으면 이 보물창고에 담긴 범위를 알려 줍니다. 글자가 잘못 눌린 말(`ㅁㄴㅇㄹ`)은 그렇다고 짚어 줍니다.

색인은 `data/kakao_index.json`(빈칸 문서 179건/756자리 · 퀴즈 후보 18개, 약 10.7KB)에 굽고 모듈 초기화 때 읽습니다 —
데이터 지문(sha256)이 다르면 그 자리에서 다시 계산하고(느려질 뿐 답은 같음), 데이터를 다시 구운 날에는
`node scripts/build_kakao_index.mjs` 를 함께 돌립니다(`--check` 로 어긋남을 볼 수 있습니다).

```bash
curl -sS -X POST https://archive-tools.archives.ai.kr/api/kakao/skill \
  -H 'Content-Type: application/json' \
  -d '{"userRequest":{"utterance":"빈칸 추정 예시","user":{"id":"u1"}},"action":{"params":{}}}'
```

### 오픈빌더에 연결하기

1. 관리자센터 → **스킬** → 스킬 등록: URL `https://archive-tools.archives.ai.kr/api/kakao/skill`, 인증 없음, **GET/POST 모두** 그대로.
2. 폴백 블록 → 응답 설정을 **스킬 데이터로 사용** → 위 스킬 선택.
3. 블록 **Callback 설정**은 켜 둡니다(켜져 있으면 느릴 때만 콜백, 빠른 답은 그대로 즉답).
4. **배포** 후 운영 채널에서 발화 테스트. 봇테스트는 스킬 응답 v2에서만 콜백을 확인할 수 있습니다.

### 정직 규칙

- 판독·번역·해제는 데이터셋에 있는 문자열만 씁니다. 새 한자를 지어내지 않습니다.
- 빈칸 후보는 늘 AI의 **추측**이고, 원문의 □는 지우거나 덮지 않습니다. 후보가 없으면 없다고 말합니다.
  문장은 `※ AI가 앞뒤 문장을 보고 빈칸(□)을 추측한 거예요. 실제 옛날 문서는 그대로 보존돼요!`로 고정합니다.
- 추측의 정도는 숫자(0.94) 대신 `자신 있어요 / 반반이에요 / 글쎄요`로만 전합니다.
- 사람 대조 기록이 없는 문서는 "사람이 원본과 맞춰 보지 않은 초안"이라고 밝힙니다.
- 이미지 이용·재배포는 소장처(한국학중앙연구원 한국고문서자료관) 동의가 필요합니다.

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
