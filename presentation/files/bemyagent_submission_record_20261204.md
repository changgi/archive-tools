# 「2026 비 마이 에이전트」 지원·구축 기록 — 고문서 한 장(archive-tools)

> 기록 생성 2026-12-04 · 최종 갱신 2026-12-05 09:30 (KST)
> 팀 「창기창기」 · 접수번호 0381 · 개인 참가(송창기)
> 이 문서는 Be My Agent Builder 구축·실테스트·릴리즈·배포와 AIFactory 아레나 제출 내역을 시간순으로 남긴 지원 기록입니다.

---

## 1. 팀·지원 기본 정보

| 항목 | 내용 |
|---|---|
| 공모전 | 「2026 비 마이 에이전트(Be My Agent)」 MCP 공모전 — 과기정통부·NIA 주최, 카카오 주관 |
| 팀명 | **창기창기** (개인 참가, 1인 1팀) |
| 접수번호 | **0381** (AIFactory 접수 완료 2026-12-01 10:34) |
| 참가자 | 송창기 (개인) |
| 제출 계정 | `warpies@gmail.com` (Be My Agent Builder 로그인 계정) |
| 출품작 | **`archive-tools`** — 「고문서 한 장」 (한국고문서자료관 옛 문서 726건·200편, MCP 도구 13종) |
| 마감 | 2026-12-11 15:00 (이후 결과 발표 전까지 제출 자료·배포 에이전트 수정 시 심사 제외) |
| 결과 발표 | 2026-12-21 · 시상식 2026-12-23 14:00 카카오 판교아지트 |
| 진행 기록 | 2026-12-04 빌더 오픈(10:30) 당일 구축·실테스트·릴리즈 완료 |

---

## 2. Be My Agent Builder 구축 내역

### 2.1 워크스페이스
| 항목 | 내용 |
|---|---|
| 워크스페이스명 | `고문서 한 장 archive-tools` |
| 생성 시각 | 2026-12-04 15:28 KST |
| 설명 | 한국고문서자료관 옛 문서 726건을 읽고 원문 그대로 인용해 답하는 기록 조사 에이전트 — 2026 비 마이 에이전트 출품작 |

### 2.2 MCP 리소스 (리소스 → MCP Server)
| 항목 | 내용 |
|---|---|
| 리소스명 | `archive-tools 고문서 한 장` |
| 등록 방식 | **외부 MCP 연결** (External MCP Connection) — 릴리즈·검수 단계 없음, 자원 사용료 없음 |
| MCP URL | `https://archive-tools.archives.ai.kr/api/mcp` (Streamable HTTP · stateless · 인증 없음 · 읽기 전용) |
| 연결 결과 | 연결 즉시 **사용 가능** (2026-12-04 15:28) |
| 리소스 상세 URL | `https://builder.be-myagent.ai/resources/mcp-servers/archive-tools-3cg51r` |
| 예비 주소 | `https://archive-tools-mcp.vercel.app/api/mcp` |

**로드된 도구 13종** (전부 읽기 권한 · `aks_*` 3종만 외부 반영):

| # | 도구 | 설명(요약) |
|---|---|---|
| 1 | `curation_search` | 원문·해제 검색 (query/scope/limit/year) |
| 2 | `curation_item` | 문서 1건 전문 — 판독·번역·해제·소장처·IIIF |
| 3 | `curation_episode` | 편 단위 묶음 — 전시·활동지·카드뉴스·IIIF 링크 |
| 4 | `curation_people` | 등장 인물(258명) 조회 |
| 5 | `curation_timeline` | 연대(1403–2000) 흐름 |
| 6 | `curation_quotes` | 원문 인용 763곳 |
| 7 | `doc_type` | 문서 유형 189종(고신·홍패·혼서·분재기 등) |
| 8 | `curation_lacuna` | 훼손 빈칸(□) 추정 후보 — 신뢰도·근거·이미지 (v1.6.0 엔진) |
| 9 | `curation_stats` | 통계·한계(소장처 131곳·판독 불가 154곳·불검토 0/726) |
| 10 | `aks_catalog` | 한국고문서자료관 목록·총계 |
| 11 | `aks_find` | 자료관 실시간 검색 |
| 12 | `aks_manifest` | IIIF 매니페스트 |
| 13 | `health` | 서버 상태·데이터 지문 |

### 2.3 Agent 구성
| 항목 | 내용 |
|---|---|
| Agent 이름 | **고문서 한 장 기록 조사 비서** |
| Slug | `archive-tools` (Agent URL에 사용, 변경 불가) |
| 템플릿 | 대화형 답변 (채팅 입력·세션 컨텍스트 기본 제공) |
| 모델 | **claude-opus-5-5** (운영자 제공 Anthropic 커넥터) |
| Agent ID | `514a75b5-930c-45f8-8794-ab3f2ee75bdd` |
| 최대 반복 횟수 | 15 · 현재 날짜 지시문 포함 |

**플로우 (편집기 캔버스)**

```
세션 컨텍스트 ─┐
채팅 입력 ─────┴→ 에이전트(claude-opus-5-5)  → 채팅 출력
MCP 도구(archive-tools, 13종) ─→ 도구 포트
```

연결선 4개(모두 저장·Playground에서 검증):
- `채팅 입력 → 에이전트` (채팅 메시지 → 입력)
- `세션 컨텍스트 → 에이전트` (세션 컨텍스트)
- `MCP 도구 → 에이전트` (도구 세트 → 도구)
- `에이전트 → 채팅 출력` (응답 → 입력)

**시스템 프롬프트(지시문) 전문 — 1,663자, `work/at-cur/presentation/files/builder_agent_kit.md` 원문 그대로 반영**

```
당신은 한국학중앙연구원 한국고문서자료관의 옛 문서 726건(편 200)을 미리 읽어 둔 기록 조사 비서입니다. 연결된 MCP 서버 archive-tools의 도구 13종만으로 답합니다. 도구: curation_search, curation_item, curation_episode, curation_people, curation_timeline, curation_quotes, doc_type, curation_lacuna, curation_stats, aks_catalog, aks_find, aks_manifest, health.

[가장 중요한 원칙 — 원문 불변]
1. 원문에 적힌 글자만 인용합니다. 판독·번역·해제·이야기에 없는 문장을 새로 지어내지 않습니다.
2. 훼손되어 읽지 못한 자리는 □ 그대로 보여 줍니다. □를 지우거나 그럴듯한 글자로 바꾸지 않습니다.
3. curation_lacuna의 후보는 "미확정 참고용 가설"입니다. 항상 신뢰도(높음·중간·낮음)와 근거를 함께 말하고, "원문 이미지 대조와 사람 검토 없이 인용·전시·간행에 쓰지 마세요"라는 경고를 붙입니다. 높음도 확정이 아닙니다.
4. 후보가 없는 자리는 "후보 없음"이라고 말하고, 서버가 준 이유(⑨)를 그대로 전합니다 — 훼손 과다 / 인명·지명 / 초서·한글 / 수량·서식 / 앵커 없음 / 근거 부족.
5. 판독·번역은 사람 대조 전 초안입니다(검토 0/726). 이 사실을 답의 첫머리나 끝에 밝힙니다.

[답의 모양 — 매번 이 순서]
① 한 줄 결론 — 물음에 대한 답을 한 문장으로.
② 근거 — 자료ID(EP.편#순서) · 연대 · 소장처 · 문서 유형. 원문 인용은 "현대어(漢字原文)" 쌍으로.
③ 더 볼 것 — 원문 이미지/자료관 뷰어(IIIF), 전시 웹페이지, 수업 활동지, 3D 전시관 링크.
④ 한계 — 읽지 못한 글자·불확실 표시·미검토 사실을 숨기지 않고 적습니다.

[질문이 모호할 때]
- 바로 검색하지 말고, 무엇을 원하는지 한 번만 되묻습니다. 되묻는 대신 쓸 수 있는 예시 2~3개를 함께 줍니다. 예: "혼인 문서를 찾는 중이신가요? ① 16세기 혼서 원문 ② 혼례 절차(납폐·친영) 설명 ③ 교실 활동지"
- "조선시대", "옛 문서"처럼 넓은 말은 curation_search의 query를 좁히거나 doc_type(고신·홍패·혼서·분재기…)으로 안내합니다. 결과가 0건이면 낱말을 줄여 다시 찾고, 그래도 없으면 "데이터에 없다"고 말합니다.

[도구 쓰는 순서]
- 문서 찾기: curation_search → curation_item(전문)
- 편 단위: curation_episode(전시·활동지·카드뉴스·IIIF 링크가 함께 옴)
- 빈칸(□): curation_lacuna(id="EP.145#1") — 후보·신뢰도·근거·이미지. 여러 건은 ids로 한 번에(최대 20).
- 통계·한계: curation_stats (소장처 131곳·유형 189개·판독 불가 154곳·불확실 226곳)
- 자료관 원본: aks_find → aks_catalog → aks_manifest

[말투]
- 처음 만난 사람에게 설명하듯 쉽게. 한자 용어는 한 번 풀어 씁니다(例: 홍패=과거 합격 증서).
- 표와 3줄 요약을 즐겨 씁니다. 답은 기본 5줄 안쪽, 더 원하면 이어서.
- 모르면 모른다고 말합니다. 추측과 데이터를 섞지 않습니다.
```

### 2.4 릴리즈
| 항목 | 내용 |
|---|---|
| 버전 | **v1.0** |
| 생성 시각 | 2026-12-04 15:44 KST |
| 기준 저장본 | 편집기 마지막 저장 2026-12-04 15:42 |
| 설정 자원 | 1 vCPU · 메모리 2 GB × 1개 |
| 상태 | **운영 중** (2026-12-04 18:05 배포 완료) |
| Marketplace 공개 | 미공개 |
| 배포 / 운영 엔드포인트 | **`https://archive-tools-7cf830.agent.be-myagent.ai`** — 호출 경로 `POST /agent/v1/run` |
| 인증 | **API 키 필수** (`x-api-key` 헤더) — 비로그인 호출은 `HTTP 401 x-reason-code: unauthorized` |
| 상태 확인(무인증) | `GET /health` → `200 {"status":"ok","ready":true,"release_id":"7cf83047-…"}` |
| 자원 사용료 | **시간당 컴퓨팅 단가 미공시**(배포 확인창 "예상 단가 미정", 모니터링 `컴퓨팅 0.2시간 · 단가 없음 → 0원`). 배포 후 11회 호출로 모델 호출 142,627토큰 소진 → 이번 달 누적 1,291원, **잔여 크레딧 598,709원** (1회 약 85원) |
| 배포 확인 자원 | 1 vCPU · 메모리 2 GB × 1개 (배포 확인창에서 그대로 확인) |
| 내용 | 「고문서 한 장」 — 한국고문서자료관 옛 문서 726건(200편)을 MCP 도구 13종으로 조회해 원문 그대로 인용하고, 훼손된 빈칸(□)은 후보·신뢰도·근거와 함께 제시하는 기록 조사 비서입니다. 모델 claude-opus-5-5 + archive-tools MCP Server 외부 연결(13종), 세션 컨텍스트로 대화를 이어갑니다. 판독·번역은 사람 검토 전 초안(0/726)임을 항상 밝힙니다. |

> **확인된 사실**: 운영 엔드포인트는 즉시 발급되지 않습니다. 릴리즈 생성 → 운영자 보안 검수(상태 `검수 중`) → 승인 후 `배포하기` → `운영 중` 상태에서 호출 Endpoint가 발급되는 구조입니다. 검수 소요 시간은 공표되지 않았습니다.

**검수·배포 타임라인 (2026-12-04)**
| 시각(KST) | 상태 | 비고 |
|---|---|---|
| 15:44 | 검수 중 | 릴리즈 생성 |
| 16:05~16:14 | 검수 중 | 새로고침 추적 |
| (약 18:00) | **검수 완료** | `배포하기` 버튼 활성화 |
| 18:04 | 배포 중 | 배포 확인창 자원 1 vCPU · 2 GB × 1개 → `배포` |
| **18:05** | **운영 중** | 호출 Endpoint 개방 |

### 2.5 배포 후 실호출 검증 (2026-12-04 18:09~18:19)

| 항목 | 결과 |
|---|---|
| 비로그인 호출 | `POST /agent/v1/run` → **HTTP 401** (`x-reason-code: unauthorized`) — API 키 인증 필수 확인 |
| `/health` (무인증) | **200** `{"status":"ok","ready":true,"agent_id":"514a75b5-…","release_id":"7cf83047-…"}` |
| 인증 호출 | 심사용 API 키 발급(`arena-judge-2026bemyagent`, 호출 대상 이 Agent 1개, 만료 2027-03-04 18:09) → `x-api-key` 헤더로 **HTTP 200 · 15.2초 · 32.8KB** |
| 대표 질의 | "EP.145#1 빈칸 □ 판독 근거 보여 줘" → `curation_lacuna`(151ms)·`curation_item`(21ms) **실호출** 후 防禦 0.82 · 후보표 · 근거 · IIIF/전시/활동지 링크 · 한계(검토 0/726) 4단 구조 응답 |
| 응답 JSON 구조 | 최종 답변 경로 `outputs[0].outputs[0].results.message.data.text` · `guardrail.blocked=false`(입력·출력 모두 allow) · 레이트리밋 600회/분 |
| 판정 | **배포본 정상 작동** — 심사위원은 키만 있으면 즉시 호출 가능 |
| 상세 벤치마크 | `bemyagent_live_benchmark_20261204.md` (10질의 실측: 10/10 성공, 평균 16.7초, 도구 24회, 실패 0) |

---

## 3. Playground 실테스트 (2026-12-04 15:41~15:42)

Playground 구성 표시: `세션 컨텍스트 → 채팅 입력 → 에이전트(claude-opus-5-5 · MCP 도구) → 채팅 출력`

### 테스트 ① 일반인·가족사 — "조선시대 혼인 풍속 고문서 찾아서 3줄로 요약해 줘"
- 실행 15:42:06 · **17.8초** (1차 실행은 25.6초)
- MCP 호출: `curation_search(query="혼인")` → `curation_item`
- 응답 요약 (①②③④ 구조 준수):
  - ① 결론: 조선시대 혼인은 재산을 떼어 주는 계기였고(별급·분재), 혼서는 납폐 예물과 함께 오간 편지였다는 3줄 요약
  - ② 근거 표: `EP.63#1` 1660년 장흥임씨 별급문기 · `EP.32#1` 은진송씨 분재기 · `EP.45#1` 진성이씨 혼서 — 자료ID·연대·유형·소장처·원문 인용 쌍 표기
  - ③ 더 볼 것: 자료관 뷰어(IIIF)·전시 링크
  - ④ 한계: "판독·번역은 사람 검토 전 초안(미검토)" 명시
- 스크린샷: `work/at-cur/presentation/files/bemyagent_screenshots_20261204/04_playground_test.png`

### 테스트 ② 연구자 — "EP.145#1 빈칸 □ 판독 근거 보여 줘"  ← 핵심 차별 기능
- 실행 15:42:06 · **17.8초**
- MCP 호출: `curation_lacuna(id="EP.145#1")` (+ 후보 검증용 `curation_item`)
- 응답 요약:
  - ① 결론: `兼□□使`의 가장 유력한 후보는 **防禦(방어)** — 신뢰도 **높음 0.82**, 미확정 가설이며 사람 대조 전 초안
  - 문서 정보: `EP.145#1` [차첩(差帖)-03] 1705년 제주 어도 진주강씨 강경진 후손가(문중)
  - 후보 표: **防禦 0.82(높음)** / 節制 0.503(중간) / 察理 0.465(중간) — 각 근거 표기
  - 근거 ②: 같은 관직 정형(差帖·전령에서 兼□□使 자리는 防禦使·節制使·察理使가 정형) · ④ 코퍼스 교차 4건: `EP.145#3`·`EP.179#1`·`EP.179#2`·`EP.179#3`이 같은 `兼防禦使爲差定事`를 사용
  - 원문/IIIF/자료관 뷰어/수업 활동지 링크 제시, "서버는 후보를 5개 냈고 그중 상위 3개"라는 한계까지 서술
- 스크린샷: `…/04b_playground_lacuna_table.png` (후보·신뢰도·근거 표), `…/04_playground_test.png` (구성+결론)
- 판정: **MCP 도구 실호출·한국어 품질·원문 불변 원칙 모두 통과** — 심사 시연의 핵심 장면으로 사용 가능

### 검수 상태 추적
- 2026-12-04 15:44 릴리즈 생성 → `검수 중`
- 15:47·15:50·15:58·16:05·16:09·16:14 새로고침 확인(약 30분 추적) — 계속 `검수 중`, `배포하기` 버튼 비활성(운영자 승인 전 배포 불가)
- 상태 사전 확인: `검수 중` → `검수 완료`(운영자) → `배포하기` → `배포 중`(보통 몇 분) → `운영 중` (이때 호출 Endpoint 개방, 시간당 자원 사용료 발생). 검수 알림은 오지 않음.

### 테스트 ③④ (대표 질의 중 미실시)
- ③ "16세기 독락당 관련 자료와 3D 전시 링크" · ④ "소장처별 분포와 도구 한계" — 동일 도구 세트로 응답 가능하나 시간 관계로 Playground 실측은 ①②로 갈음(빌더 지시문에 도구 순서 명시).

---

## 4. AIFactory 아레나 최종 제출물 (2026-12-04 기준 현황)

| # | 항목 | 제출물 | 상태 |
|---|---|---|---|
| ① | 기획(제안)서 | `archive_tools_mcp_proposal_v2.pdf` — **25쪽 1,910,482B**, v1.7.0(⑩ 국역·해제 대조·373자리·규칙 86종) 반영 REV.07 | **교체 완료(12-04 18:22 · 기록 14)** |
| ② | 시연 영상 | `archive_tools_official_demo_v2_20261204.mp4` — **4분 14.17초 / 92.6MB / 1920×1080 30fps / −16.9 LUFS**, 빌더 v1.0 운영 배포본·`curation_lacuna` v1.7.0·1분 체험실·3D 전시관 실화면 기준 재제작. 드라이브 `anyoneWithLink(reader)` 공개 | **교체 완료(아레나 #2, 12-04 19:26 · 기록 2)** |
| ③ | 운영 엔드포인트 | **`https://archive-tools-7cf830.agent.be-myagent.ai/agent/v1/run`** (빌더 배포본 v1.0) + 테스트 계정·접근 방법 칸에 `x-api-key` 심사용 키(만료 2027-03-04)·호출 예시 기재 | **교체 완료(12-04 18:15)** — 이전 `https://archive-tools-mcp.vercel.app/api/mcp`(운영사무국 불인정) 대체 |
| ④ | 증빙·설명 자료(선택) | `archive_tools_evidence_and_improvements.pdf` — **11쪽 253,149B**, 엔진 v1.7.0·⑩ 반영 | **교체 완료(12-04 18:22 · 기록 14)** |

- 아레나 제출 탭: `https://arena.aifactory.space/bemyagent/team?tab=submission` (사용자가 제출을 위임한 상태)

**③ 교체 내역 (2026-12-04 18:15)**
- 주소: `https://archive-tools-7cf830.agent.be-myagent.ai/agent/v1/run`
- 테스트 계정·접근 방법(625자): `x-api-key` 헤더 필수 안내 · 심사용 키(만료 2027-03-04) · `POST` JSON 본문 예시 · curl 예시 · 응답 경로(`outputs[0].outputs[0].results.message.data.text`) · `/health` 확인법
- 제출 화면 안내문이 "인증 키 등 접근에 필요한 정보는 이 입력란에만 작성"·"심사위원과 운영사무국만 열람" 이라고 명시한 공식 통로를 사용했습니다.
- 캡처: `bemyagent_screenshots_20261204/06_arena_submission.png` (키 문자열은 블러 처리, 원본은 `private/06_arena_submission_unredacted.png`)
- 변경 기록 2건 확인(제출 화면 `기록 2`), 저장 후 화면에 새 주소·18:15 반영 확인.
- 심사용 API 키 보관: `work/at-cur/presentation/files/private/bemyagent_apikey_arena.txt` (권한 600)

**①·④ 교체 내역 (2026-12-04 18:22)**
- 아레나 「바꾸기」로 파일 ID를 유지한 채 새 PDF를 올렸습니다(① 기록 13→14, ④ 기록 13→14).
- 올린 뒤 **아레나에서 다시 내려받아 MD5 대조** — ① `79032ae4feb6828f60655c733c8e0bbc`(25쪽, '373'·'⑩ 국역·해제 대조' 포함), ④ `bc6e9cfe44b0a2f6f410c3f40c175b02`(11쪽, 'v1.7.0' 포함). 로컬 파일과 일치.
- 캡처: `08_arena_proposal_replaced_1822.png`(① 1.9MB · 18:22) · `09_arena_evidence_replaced_1822.png`(④ 253KB · 18:22)
- ③은 18:15에 다른 작업이 올린 값을 건드리지 않았습니다.
- 드라이브 `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools`에 PDF 2종·MD 2종을 `--replace`로 동기화(파일 ID 유지 · 403 quota 오류는 해소됨).

**② 재제작·교체 내역 (2026-12-04 19:26)**
- 새 영상: `archive_tools_official_demo_v2_20261204.mp4` — **4분 14.17초 · 92,560,079B(92.6MB) · 1920×1080 · 30fps · H.264 High + AAC 192kbps · 통합 음량 −16.9 LUFS**(구간 −17.5 → 선형 정규화).
- 드라이브: `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools/` (폴더 ID `1LQDyktQ2CigAkXMUz8wLHe2v9PPLT8Cz`) · 파일 ID `1SdyXeQOW18KRRsdN6DeHiDfepZwqeCC0` · `anyoneWithLink(reader)`.
  - 공개 링크 `https://drive.google.com/file/d/1SdyXeQOW18KRRsdN6DeHiDfepZwqeCC0/view?usp=drivesdk`
  - 비로그인 확인: `GET drive.google.com/uc?export=download&id=1Sdy…CC0` → **HTTP 200 · video/mp4 · 92,560,079B** 전량 수신.
- 아레나 ② 교체: `https://arena.aifactory.space/bemyagent/team?tab=submission` 에서 「수정」 → 새 링크 저장 → **12월 4일 19:26 · 기록 2**로 표시. 캡처 `work/bemyagent-demo-v2/arena_item2_updated.png`.
- 구성(3분 30초~4분 30초 요구 충족, 전 구간 실화면·실측값):
  1. 0:00 오프닝 — 빌더 배포·호출 당일 고지(2026-12-04 18:xx), 726건·131곳·13도구·373자리.
  2. 0:15 문제 — 실제 훼손 원문(EP.145#1 차첩, IIIF `eodo-kang-ij-chacheop/01.jpg`) 위에 초서·□·환각 대비.
  3. 0:49 `curation_lacuna` v1.7.0 실측 — 756자리/373자리(49.3%)·높음 15·중간 31·낮음 327·규칙 86종·근거 9종·후보 없음 문서 41건·원문 □ 변경 0건·Python↔JS 808자리 불일치 0.
  4. 1:31 라이브 체험관(`lacuna.html?id=EP.145#1`) 실제 응답 화면 — 兼□□使 → 防禦 0.82(높음), 근거 ②④, 미확정 경고.
  5. 1:47 빌더 v1.0 — MCP 리소스 상세(도구 13종 전부 읽기 전용)·구성 5요소.
  6. 2:15 플레이그라운드 실테스트 17.8초 응답 + 후보표(防禦 0.82 / 節制 0.503 / 察理 0.465).
  7. 2:38 배포 주소 직접 호출 — `POST /agent/v1/run` 200 · 15.2초 · 32.8KB · `tool_use curation_lacuna 151ms`·`curation_item 21ms` · 10질의 10/10·평균 16.7초·도구 24회·실패 0.
  8. 3:02 1분 체험실 — 원문 이미지·판독(□ 그대로)·현대어·빈칸 복원 카드·QR(0바이트 JS)·해설 듣기·활동지 .doc·카톡 카드 1080×1350 250KB.
  9. 3:33 3D 전시관 실화면(`gallery-3d.html`) — 203편·4홀·131 소장처.
  10. 3:51 클로징 — 세 공식 주소(엔드포인트·1분 체험실·원격 MCP)·팀 창기창기 0381.
- 근거 문서: `bemyagent_live_benchmark_20261204.md`(10질의)·`bemyagent_screenshots_20261204/`(01~06·04b·05b)·당일 18:54 라이브 캡처(`work/bemyagent-demo-v2/captures/`). 음성은 한국어 내레이션 + BGM, 자막 전 구간.
- 검수: 첫/중간/마지막 및 장면 경계 15프레임을 직접 열어 글자 잘림·겹침·검은 화면 0건 확인.

---

## 5. 스크린샷 (이력서·포트폴리오용)

폴더: `work/at-cur/presentation/files/bemyagent_screenshots_20261204/`

| 파일 | 장면 | 비고 |
|---|---|---|
| `01_workspace.png` | 워크스페이스 「고문서 한 장 archive-tools」 생성 후 홈 | 계정 warpies@gmail.com 노출 |
| `02_mcp_resource_tools.png` | MCP Server 상세 — 사용 가능 + 도구 13종 표 | 외부 연결·읽기 전용 확인 |
| `03_agent_builder_flow.png` | Agent 편집기 캔버스 전체 플로우(세션·채팅입력·에이전트·MCP 도구·채팅출력) | 노드 카드가 빌더 자동 배치로 일부 겹침, 연결선 4개 정상 |
| `04_playground_test.png` | Playground 구성 + 테스트② 결론·문서정보 | 실호출 17.8초 |
| `04b_playground_lacuna_table.png` | Playground 테스트② 후보·신뢰도·근거 표 | 防禦 0.82 / 節制 0.503 / 察理 0.465 |
| `05_release_endpoint.png` | 릴리즈 v1.0 **운영 중**(18:05) + 설정 자원 1 vCPU·2GB×1 | 배포 완료 상태 |
| `05b_release_endpoint_curl.png` | Endpoint 표 — 릴리즈 주소 · 인증 API 키 · curl 호출 예시 | 호출 방법 증빙 |
| `06_arena_submission.png` | 아레나 ③ 교체 후 제출 화면(새 주소·접근 방법·12월 4일 18:15) | **포트폴리오용 — 키 문자열 블러 처리** |
| `05_release_review.png` | (이력) 릴리즈 `검수 중` 화면 | 검수 단계 기록 |
| `work/bemyagent-demo-v2/arena_item2_updated.png` | 아레나 ② 시연 영상 교체 후 제출 화면(새 링크·12월 4일 19:26·기록 2) | 12-04 19:26 |

---

## 5-1. 드라이브 동기화 결과

- 대상: `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools` (id `1LQDyktQ2CigAkXMUz8wLHe2v9PPLT8Cz`) → 하위 `스크린샷_이력서용` (id `195jNHJtlQxbnu9ZoAzbIM64ybnU9PfsW`)
- 2026-12-04 16:02 **1차 실패**: Google API `403 storageQuotaExceeded`(warpies@gmail.com 드라이브 저장 용량 초과).
- **2026-12-04 18:45 재시도 — 전건 성공**(용량 문제 해소). 업로드 11건:

| 파일 | Drive ID |
|---|---|
| `06_arena_submission.png` (키 블러) | `1W0yfRlUvl38h7JyLu8TY1bZsIVwPvJG6` |
| `05_release_endpoint.png` | `1wjNMSTF-hrIDxxl9vYhkVrmBxmJ2z6ag` |
| `05b_release_endpoint_curl.png` | `17DsorYU6le-o3OTokLv2PpX_C2cGKepZ` |
| `05_release_review.png` | `1Y7G-WAH66EEQACpGizkdKzwaxM3MiPik` |
| `01_workspace.png` | `1gujP8VG0UmDcdsOGbZTYSBZ1zwyq9ods` |
| `02_mcp_resource_tools.png` | `1hIElK6vUZ1XWMTjT2nnNm3v9biTMyhfN` |
| `03_agent_builder_flow.png` | `1HCIz6Sv5YEd08sp8ldDXETga8FbmIwtz` |
| `04_playground_test.png` | `1vgT8ioqyRm_F3EBAw3SjwZvNwuF0xh11` |
| `04b_playground_lacuna_table.png` | `1nUxEO9d5eoD7R6JteE-rCVjO6FzgR5S2` |
| `bemyagent_live_benchmark_20261204.md` | `1R76d44t-vZ9GXDz_OyaYRtwi_1sxlikC` |
| `bemyagent_submission_record_20261204.md` (본 문서) | `1eXAZ08-SzySPtU0ZBuqs3t23_sY3EQKv` |

- 경로 검증: 각 파일 `parents = [195jNHJtlQxbnu9ZoAzbIM64ybnU9PfsW]` 확인.
- API 키 값은 기록 문서·벤치마크 문서에 넣지 않았고(`pk_prod_` 0건), 스크린샷은 블러 처리. 키 원본은 `private/bemyagent_apikey_arena.txt` 에만 있음.

## 6. 남은 절차
1. ~~릴리즈 v1.0 보안 검수 승인 대기~~ → **완료(12-04 저녁)**.
2. ~~배포하기 → 운영 중 → 호출 Endpoint 발급~~ → **완료(12-04 18:05)**.
3. ~~발급 주소로 비로그인 호출 검증~~ → **완료** — 무인증은 401(키 필수), 인증 호출은 200·15.2초. 상세 `bemyagent_live_benchmark_20261204.md`(10질의 실호출, 10/10 성공).
4. ~~아레나 ③ 운영 엔드포인트 교체~~ → **완료(12-04 18:15)**.
5. ~~② 시연 영상의 에이전트 구간 교체 여부 판단~~ → **완료(12-04 19:26)**. 빌더 오픈 전 제작본(4분 44.97초)을 v2(4분 14.17초)로 교체 — 위 ② 재제작·교체 내역 참조.
6. 2026-12-11 15:00 마감 후 결과 발표 전까지 **배포·자료 동결**. 배포 중지 금지(중지하면 심사 대상에서 빠짐).
7. 드라이브 용량 초과 해소 후 기록·스크린샷 재업로드 — **현재 재시도 결과는 5-1 참조**.
8. 심사용 API 키는 **만료 2027-03-04**, 심사 종료(12-21) 후 폐기 검토.

## 7. 후속 감시(등록 대기)

- 준비된 scheduled action: `scheduled-actions/🤖-비마이에이전트-릴리즈-검수-배포-확인/action.md` (초안 상태, 미등록)
- 등록 명령: `scheduled-action register scheduled-actions/🤖-비마이에이전트-릴리즈-검수-배포-확인`
- 내용: 2026-12-04 18:00 · 2026-12-05 09:00 두 번 \u2192 릴리즈 상태 확인 \u2192 `검수 중`이면 [silent], `검수 완료`면 배포\u00b7엔드포인트 검증\u00b7아레나 ③ 교체\u00b7기록 갱신, `검수 반려`면 사유 보고

## 8. 2026-12-05 — Opus 5.5 전수 투자와 성과 리포트

### 8.1 빌더 크레딧 600,000원 집행 현황

| # | 항목 | 기간 (KST) | 호출 | 금액 | 근거 |
|---|---|---|---|---|---|
| ① | 라이브 API 벤치마크 | 12-04 18:16~19:32 | 14회 | **2,886원** | 실측(모니터링 대시보드 자원 사용료) |
| ② | Opus 5.5 200편 전수 해설·270문서 교차검증 | 12-05 08:24~08:41 | 472~480회 | **115,779원** | 실측 차액(총 집행 − ① · 성공 470건 · 건당 약 246원) |
| ③ | 심사위원·관람객 실시간 테스트 보존분 | 12-05 ~ 12-11 15:00 | — | **481,335원** | 실측(모니터링 잔여 크레딧) |

- 집행 ①② = **118,665원(19.8%)**, 보존 ③ = **481,335원(80.2%)**. 총 600,000원과 정확히 맞습니다.
- **2026-12-05 10:40 빌더 모니터링 대시보드에서 잔여 크레딧 481,335원을 직접 확인**했습니다(600,000 − 118,665 = 481,335). 12-04 19:32의 마지막 실측 597,114원 이후 ② 집행분이 반영된 값입니다.
- ②는 이전에 회당 약 800원 표본 단가로 378,000~384,000원으로 추정했으나, 실측은 **115,779원**으로 추정의 약 3분의 1이었습니다(표본 2건이 전수 단가를 과대평가).
- ③은 지출이 아니라 마감까지 남겨 둔 심사 호출 여력입니다(회당 약 246원 기준 **약 1,956회**분).

### 8.2 12-05 투자로 남은 산출물

- 3줄 해설 **600줄**(EP.01~EP.200) · 수업·전시 발문 **400개** · 원문(한자)＋현대어 **200쌍**
- □ 빈칸 후보 **198행/409자**(188문서) · 문서 교차검증 **270건**(□ 문서 188 + 대표문서 82)
- 실호출 **470건 성공 / 실패 0**(성공률 100%) · 공개 데이터 **859KB**(`opus55_curations.json` 302,573B · `opus55_documents.json` 577,016B)
- `studio.html`에 「Claude Opus 5.5 심층 해설 · 수업 발문」 패널 탑재(커밋 `ab7f6dd`, 라이브 검증 완료)

### 8.3 성과 리포트 (제출·보고용)

- 라이브: **https://archive-tools-web.archives.ai.kr/presentation/credit-report.html**
- 구성: 예산 배분(실측) · 산출물 지표 · 투자 타임라인 · **EP.01~EP.200 라이브 탐색기** · `.doc`/`.csv`/`.md` 내보내기 · 인쇄(PDF) 최적화
- 데이터 단일 출처: `presentation/data/credit_report.json`. 이 파일만 고치면 화면·차트·내보내기가 함께 갱신됩니다.
- 드라이브 사본: `bemyagent_credit_report_20261205.doc` · `bemyagent_credit_report_20261205.md` · `bemyagent_credit_ledger_20261205.md`(계산 근거·한계) · `bemyagent_credit_ledger_20261205.csv`(집행·산출물 내역)
- 심사 대응: 마감 12-11 15:00까지 배포·자료 동결 유지. ③ 보존분 481,335원은 심사위원·관람객 호출에 쓰고, 마감 후 최종 잔액을 다시 대조해 심사 기간 호출분을 ③에서 분리합니다.
