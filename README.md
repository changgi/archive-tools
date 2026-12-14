# archive-tools

[![selftest](https://github.com/changgi/archive-tools/actions/workflows/selftest.yml/badge.svg)](https://github.com/changgi/archive-tools/actions/workflows/selftest.yml)

조선시대 고문서 726건·200편을 판독·번역·해제하고, 훼손 빈칸(□)의 후보를 근거·신뢰도와 함께 내는 Claude 플러그인·MCP 모음입니다. 원문은 한 글자도 고치지 않습니다.

▶ **바로 보기** — [갤러리 200편](https://changgi.github.io/archive-tools/examples/) · [3D 전시관](https://changgi.github.io/archive-tools/presentation/gallery-3d.html) · [발표 자료](https://changgi.github.io/archive-tools/presentation/) · [MCP 서버](https://archive-tools-mcp.vercel.app/)

## 10초 — 공공기관 담당자가 매달 반복하는 일을 줄입니다

공공기관·지자체 담당자가 매달 반복하는 일이 있습니다. 흩어진 기록을 모으고, 읽지 못한 글자를 확인하고, 근거를 붙여 보고서로 정리하는 일입니다. 이 저장소는 그 세 가지를 **수작업 30분에서 자동 0.2초**로 바꿉니다. 기관 이름은 두 번째 문장부터 나옵니다 — 데이터 폴더와 열 이름만 바꾸면 우리 기관 문서에 그대로 씁니다.

| 반복 업무 | 지금 (수작업) | 이 도구 (자동) |
|---|---|---|
| 고문서 한 장 판독·번역·해설 정리 | 담당자 1명 30분 *(가정값)* | 운영 MCP 판정 **0.19초**(중앙값) |
| 흩어진 문서를 유형·연대별로 대조 | 표로 옮겨 손으로 맞추기 | 문서 748건 전수 **1.5~1.8초**, 같은 입력 같은 답 |
| 읽지 못한 글자(□)의 근거 정리 | 사람마다 다른 판단, 기록 없음 | 후보 **373자리** · 근거 10채널 · 원문 □는 한 글자도 고치지 않음 |

숫자는 표본·측정 조건·한계와 함께 [실측 벤치마크](#실측-벤치마크--표본--조건--한계)에 적었고, 망분리 망에서 쓰는 길은 [로컬 sLLM 안내](#망분리--로컬-sllm에서도-같은-일)에 있습니다.

## 실측 벤치마크 — 표본 · 조건 · 한계

2026-12-14에 이 저장소에서 직접 돌린 값입니다. 같은 명령을 다시 돌리면 같은 값이 나옵니다.

| 항목 | 표본 | 측정 조건 | 측정값 | Before → After | 한계 · 가정 |
|---|---|---|---|---|---|
| 빈칸(□) 후보 판정 | 문서 748건 가운데 본문 □ **179건 · 756자리**(상자 1,059) | Python 3.12.16 · Linux · 규칙 86종 · `python3 tools/lacuna_doc_coverage.py --stats` · 같은 입력 2회 실행 | 후보 **373자리**(높음 15 · 중간 31 · 낮음 327) · 후보 없음 383자리 · 1회 **1.5~1.8초** · 두 번 출력 **동일** | 사람이 문서 한 장 대조 30분(가정) → 179건 1.8초 | 후보 없음 383자리는 초서·인명·지명이라 **비워 둡니다**. **정밀도·재현율은 측정하지 않았습니다** — 사람이 원본과 대조해 정답을 확정한 표본이 아직 없습니다 |
| 운영 MCP 응답 | `curation_lacuna` 단건 **12회** · `curation_search` **6회** | 2026-12-14 19:02 KST · 이 작업 환경 → `https://archive-tools.archives.ai.kr/api/mcp` · HTTPS · 웜 상태 | 단건 **0.184~0.703초**(중앙값 0.194초, 느린 3회는 콜드) · 검색 **0.189~0.327초**(중앙값 0.200초) | 문서를 찾아 확인하는 30분(가정) → 0.2초 | **왕복 시간**이며 서버 내부 처리시간이 아닙니다. 콜드 스타트가 섞였습니다 |
| 망분리 로컬 MCP | `curation_lacuna` 단건 1회 · initialize 1회 | 2026-12-14 · `node mcp/scripts/local-mcp-server.mjs --port 3111` · **127.0.0.1**만 호출 · 외부 도메인 없음 | initialize **0.040초**(200) · 판정 **0.094초**(200, `防禦 0.82`) | 원격 0.194초 → 로컬 0.094초 | 이 PC 1회 측정값입니다. 서버를 켜는 시간(수 초)은 빼고 쟀고, 모델(sLLM)은 쓰지 않았습니다 |
| 정적 검증 | 데이터·도구·프롬프트·리소스 **60항목** | node 22.14 · `node mcp/scripts/ci-verify.mjs` | **60/60 통과** · 데이터 지문 `sha256 5fe988d2…` | — | 코드 계약(선언·참조·지문) 검사이며 **사람 판독 정확도가 아닙니다** |
| 플러그인 자체 시험 | 하위 명령 **33항목** | `python3 plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts/selftest.py` | **33/33 통과** (`studio.py record --verify` 포함) | — | 시험용 픽스처 기준입니다 |

정밀도(precision)·재현율(recall)을 쓰지 않은 이유는 분명합니다 — 이 저장소에는 사람이 원본과 대조해 정답을 확정한 표본이 아직 없습니다. **미측정을 100%라고 적지 않습니다.** 사람 검토 표본이 쌓이면 이 표에 미탐·과잉과 함께 추가합니다.

## 망분리 · 로컬 sLLM에서도 같은 일

망분리 기관에서는 원본을 밖으로 보낼 수 없습니다. 이 도구는 **모델이 없어도 핵심이 돕니다** — 빈칸 후보·근거·인용 대조는 규칙 엔진(결정적, 토큰 0)이 하고, sLLM은 요약·설명 문장만 맡습니다.

1. **원본은 나가지 않습니다** — MCP 서버를 내 PC에서 띄웁니다: `node mcp/scripts/local-mcp-server.mjs --port 3111` → `http://127.0.0.1:3111/api/mcp`. 데이터는 `mcp/data/curation.json` 한 파일이고, `curation_*` 도구의 외부 전송은 **0바이트**입니다(한국고문서자료관을 실시간으로 읽는 `aks_*` 도구만 인터넷이 필요합니다).
2. **모델은 이 PC 안에** — Ollama `http://127.0.0.1:11434/v1` · vLLM `--host 127.0.0.1` · llama.cpp `--host 127.0.0.1`(셋 다 OpenAI 호환). 원격 주소는 기본 거부로 둡니다.
3. **모델 선택** — EXAONE 3.5(한국어 행정 문서) · Gemma 3(다국어·경량) · HyperCLOVA X SEED(국내 라이선스 확인) · Qwen2.5(범용). GPU·라이선스·반입 심사는 기관 규정을 먼저 봅니다.
4. **사람이 판단합니다** — `temperature 0`, 모델은 서술만, 계산·근거·인용은 코드가. 결과에는 늘 「미확정 참고용 가설」 표시를 붙입니다.
5. **판독·탈초** — sLLM은 사람이 옮긴 판독 초안의 어절·문어체·현대어·해제 초안만 다듬고, □ 확정·근거 없는 인용·원본 칸 덮어쓰기는 금지입니다(절차·프롬프트 예는 [문서 3-1절](docs/offline-local-sllm.md#3-1-판독탈초에서-sllm이-하는-일-연동-절차)).

설치 3경로·모델 표·장애 대응·검증 절차는 [docs/offline-local-sllm.md](docs/offline-local-sllm.md)에 있습니다.

| 플러그인 | 하는 일 |
|---|---|
| [aks-archive-harvester](plugins/aks-archive-harvester) | 한국고문서자료관 고문서 ① 수집 ② 큐레이션 ③ 에디팅(문구 · 전달) ④ 매개(전시 웹페이지·카드뉴스·수업 활동지·영상) ⑤ 시리즈 사이트·통합 분석·연구 패키지·여러 문중 비교 연구 |
| [lacuna-inference](plugins/lacuna-inference) | 고문서 훼손 빈칸(□) 근거 기반 추정 — 관용구·서간 투식 · 날짜·간지·관직·수량 정형 · 경전 전거 · 코퍼스 교차 · 원문 이미지 · 잔획·부수 단서(⑥). 원문은 고치지 않고 후보·근거·신뢰도만 낸다 |

**원격 MCP 서버 ([mcp/](mcp))** — 위 결과물을 AI 비서에서 바로 쓰게 하는 커넥터. 판독 · 번역 · 해제 726건을 검색·인용하고,
한국고문서자료관 소장처 173곳의 문서 목록을 실시간으로 읽고, 훼손 빈칸(□)의 추정 후보를 근거와 함께 냅니다(시리즈가 다룬 소장처는 131곳). `curation_lacuna`는 규칙 64종·임의 텍스트·잔획·부수 단서(`partial_clue`="氵")를 받고, 파이썬 판과 자바스크립트 판이 같은 답을 냅니다.
주소 `https://archive-tools-mcp.vercel.app/api/mcp` · 도구 13종 · MCP `2025-06-18` · 읽기 전용 ·
실측 [23/23 PASS · 골든 평가 10/10 + 도구 계약 3/3](mcp/VERIFICATION.md).

## 한눈에 보기 — 여기 있는 것 전부

| 하려는 일 | 바로 가기 |
|---|---|
| 👀 구경하기 | [갤러리 첫 화면](https://changgi.github.io/archive-tools/examples/) · [「고문서 한 장」 200편](https://changgi.github.io/archive-tools/examples/#browse)(번호 전 기획 예시 3편 포함 203편) · [1분 소개 릴스](https://changgi.github.io/archive-tools/examples/#series) |
| 🏛️ 걸어서 보기 | [3D 전시관](https://changgi.github.io/archive-tools/presentation/gallery-3d.html) — 한옥 서원 복도에 걸린 203점의 액자 · [3D 웹 필름](https://changgi.github.io/archive-tools/presentation/3d.html) — 고문서가 입체로 솟는 7장면 · [발표자료](https://changgi.github.io/archive-tools/presentation/) · [21쪽 기획서 PDF](https://changgi.github.io/archive-tools/presentation/files/archive_tools_mcp_proposal.pdf) |
| 📊 전체를 한 장에 | [**통합 분석**](https://changgi.github.io/archive-tools/examples/analysis.html) — 문서 726건 · 소장처 131곳 · 1403–2000년 · 판독 한자 44,093자 · 원문 인용 763곳 |
| 🌏 English | [English overview](https://changgi.github.io/archive-tools/examples/en.html) — what the series is and how to explore it |
| 📦 데이터 | [전체 데이터 묶음 ZIP](https://changgi.github.io/archive-tools/examples/data.zip) — 판독 · 번역 · 해제 · 노트 · 분석 집계(이미지 없음) |
| 🔎 찾기 | [전체 검색](https://changgi.github.io/archive-tools/examples/search.html) — 문서 726건의 판독 · 번역 · 해제 · 이야기 전문에서 낱말 · 한자로 · [문서 유형 사전](https://changgi.github.io/archive-tools/examples/types.html) |
| 🗂️ 모아 보기 | [종이에 적힌 문장 763곳](https://changgi.github.io/archive-tools/examples/quotes.html) · [전체 연표](https://changgi.github.io/archive-tools/examples/timeline.html) · [인물 찾아보기 258명](https://changgi.github.io/archive-tools/examples/people.html) — 광해군 · 이언적 · 박의장처럼 여러 편에 걸친 인물 · [남겨 둔 질문 카드(인쇄용)](https://changgi.github.io/archive-tools/examples/questions.html) |
| ✍️ 함께 고치기 | 갤러리 「원문 읽기」 · 전시 웹페이지의 「판독 고침 제보」 → GitHub 이슈 · [기여 안내](CONTRIBUTING.md) |
| ✅ 원본과 대조하기 | [검토 현황](https://changgi.github.io/archive-tools/examples/review.html) 「검토 기록하기」에서 대조한 문서에 표시 → `reviews.csv` 내려받기 → 이슈로 보내거나 `studio.py review --from` |
| 📜 원문 읽기 | 편마다 판독 · 번역 · 해제 · 요약 · "현대어(原文)" 이야기 (갤러리 각 편 「원문 읽기」) |
| 🧑‍🏫 수업 · 🏛️ 전시 | 편마다 활동지 · 전시 웹페이지 · 카드뉴스 · CSV — [전체 결과물 표](https://changgi.github.io/archive-tools/examples/#alltable) · [활용 가이드](https://changgi.github.io/archive-tools/examples/use.html) |
| 🗃️ 기록 꾸러미 | 편마다 `record.json`(맥락 · 출처 · 파생물 · 고정값 · 작업 이력) · [전체 목록 JSONL](https://changgi.github.io/archive-tools/examples/records.jsonl) · [Dublin Core CSV](https://changgi.github.io/archive-tools/examples/records-dc.csv) · [제작 도구](tools/series/README.md) |
| ✍️ 기획 · 비하인드 | [기획 노트](https://changgi.github.io/archive-tools/examples/about.html) · 편별 큐레이터 노트 · 비하인드 카드 · 전달 에디팅 |
| 📢 홍보 | [채널별 홍보 가이드](https://changgi.github.io/archive-tools/examples/promote.html) · 편별 `channels.md` · [시리즈 게시 문구](examples/series/promo.md) |
| 🛠️ 직접 만들기 | [플러그인 설치](#설치) · [처음부터 끝까지 따라하기](examples/tutorial/README.md) · [완성 사이트](https://changgi.github.io/archive-tools/examples/tutorial/site/index.html) |

## 예시 보기

▶ **https://changgi.github.io/archive-tools/examples/** — 실제로 만든 전시 웹페이지·카드뉴스·수업 활동지·비교 리포트

| 혼인과 호적 (에디팅 후) | 송준길의 생애 (에디팅 전) | 땅과 관청 사이 (다른 소장처) |
|---|---|---|
| [![](examples/dongchundang-marriage/cards/00_표지.jpg)](examples/dongchundang-marriage/) | [![](examples/dongchundang-songjungil/cards/00_표지.jpg)](examples/dongchundang-songjungil/) | [![](examples/yuhoedang-land/cards/00_표지.jpg)](examples/yuhoedang-land/) |

| 절을 짓고 다시 세운 기록 (사찰) | 섬마을에 내려온 약속 (마을) | 서원을 지키고 꾸린 기록 (서원) | 왕비의 편지 (박물관) |
|---|---|---|---|
| [![](examples/jikjisa-temple/cards/00_표지.jpg)](examples/jikjisa-temple/) | [![](examples/susanri-village/cards/00_표지.jpg)](examples/susanri-village/) | [![](examples/namgye-seowon/cards/00_표지.jpg)](examples/namgye-seowon/) | [![](examples/myeongseong-letters/cards/00_표지.jpg)](examples/myeongseong-letters/) |

🔎 **읽기 도움:** 옛 한자·이두·흘림 글씨·한글 편지를 현대인이 읽을 수 있게, 문서마다 **원문 전문 판독(한자 위 한글 독음) · 원문 해석 · 해제 · 내용 요약**을 전시 웹페이지와 수업 활동지에 넣습니다.

📜 **원문으로 읽는 이야기 10편 (EP.17–EP.26):** 회재 이언적 · 류성룡의 비답 · 양동 손소 공신교서 · 임청각과 정약용 편지 · 학봉 종가 한글 편지 · 서계 박세당 · 우복 정경세 · 황윤석 집안의 흉년 문서 · 거창향교 · 명성황후의 꽃 편지지 — 원문 전문 판독 + 해석 + 원문 인용 스토리텔링 → [보기](https://changgi.github.io/archive-tools/examples/)

📜 **원문으로 읽는 이야기 24편 더 (EP.27–EP.50):** 강릉 선교장 · 점필재 · 여헌 장현광 · 하회 소년의 경성 유학 엽서 · 박의장 · 진주 사창 사건 · 수당 이남규 · 옥천사 · 제주 해녀 절목 · 최진립 · 김홍욱 · 오윤겸 · 과거 시험지 · 일주일 뒤의 부름 · 숙종이 보낸 숯 · 하위지의 조카 · 기러기와 장터 · 덕남서원 소나무 · 굶주림의 명문 · 큰물과 투장 · 김해 향안 · "술은 석 잔까지" · 효종의 답장 · 송규렴의 한글 편지 → [보기](https://changgi.github.io/archive-tools/examples/)

📜 **원문으로 읽는 이야기 50편 더 (EP.51–EP.100):** 귀화 일본 장수 사여모 · 유희의 『물명고』 · 제주의 종이 신분증 지패 · 공명첩 · 사또의 성적표 포폄 · 밀부 제34부 · 험천의 김홍익 · 1919년 만일계 · 1592년 안동 의병 일지 · 이완용 서명의 관고 · 농암 이현보의 양로연 · 류성룡 증손녀의 호적 · 몰래 무덤 산송 · 1904년 향교 완문 · 하홍도의 여름 편지 외 — 문중 · 서원 · 향교 · 사찰 · 제주 문서까지 → [보기](https://changgi.github.io/archive-tools/examples/) · 첫 화면 「결과물 한눈에 보기」에서 영상 · 전시 · 활동지 · 카드뉴스 · CSV · 홍보 글로 바로 가기

📜 **원문으로 읽는 이야기 38편 더 (EP.101–EP.138):** 섬마을 훈장의 통정대부 · 해남 김선지의 임진년 고신 · 묵재 이문건의 『양아록』 · 술과 음식의 한글 책 「쥬식방문」 · 단종의 조카가 받은 사패 · 1910년 8월 28일의 마지막 칙명 · 굶주린 해 서천 군수의 유서 · 제주 9편(급제 60년의 회방 홍패 · 말 열 필과 선산 · 아버지와 아들의 같은 시험 · 흉년의 납속 · "해유에 흠이 없다") · 장서각의 왕실 문서(왕자 시절 영조의 교지 · 정조의 암행어사 봉서와 "밥을 먹다가 수저를 멈추었다" · 궁녀 엄씨의 교지) · 경주 이씨 집안의 혼서와 대한제국 호적표 외 → [보기](https://changgi.github.io/archive-tools/examples/)

📜 **EP.1 · EP.2 · EP.200 — 처음과 끝을 한 사람으로:** 시리즈 번호를 EP.1–EP.200으로 맞췄습니다. 법부주사 유원성이 1895–1906년 받은 임명장(연호가 개국 · 건양 · 광무로 바뀐 세 장과 개천군수 칙명), 장례원이 보낸 제사 차첩(향로 · 대야 · 도마 · 상여), 그리고 1907년 개천 군민이 떠난 군수를 붙잡으려 올린 원류소. 소개 영상 두 편과 편 번호 전에 만든 기획 예시 세 편은 번호 없이 갤러리에 그대로 있습니다.

📜 **원문으로 읽는 이야기 61편 더 (EP.139–EP.199) — 「고문서 한 장」 200편 완성:** 효장세자 어머니 이씨의 교지 · 제주 강씨 집안의 준호구 · 혼서 · 분재기 · 망기 · 최진립의 고신과 추증 · 1887년 산송과 산도 · 김훤을 부른 유지와 말 하사 첩자 · 1905년 고원의 고목 · 경무감옥서의 붉은 서식 · 예조 계후입안 · 강릉 민유산림약도 · 1919년 선산 청원서 · 같은 날 두 아내의 교지 · 시호가 정해지기까지 · 중종반정 전후의 이조정랑 · 특승당상 외 → [200편 한 페이지](https://changgi.github.io/archive-tools/examples/200.html) · [연속 보기 · IIIF 뷰어](https://changgi.github.io/archive-tools/examples/viewer.html)

🗃️ **기록 꾸러미 · 제작 도구 공개:** 편마다 맥락 · 출처 · 파생물 · SHA-256 고정값 · 검증 · 검토 · 작업 이력을 담은 `record.json`과 전체 목록([records.jsonl](https://changgi.github.io/archive-tools/examples/records.jsonl) · [Dublin Core CSV](https://changgi.github.io/archive-tools/examples/records-dc.csv)), 푸시마다 고정값 대조(CI) — [설명](plugins/aks-archive-harvester/skills/aks-archive-harvester/references/records.md). 이 시리즈를 만든 스크립트와 원고는 [`tools/series/`](tools/series/README.md)에 그대로 공개해 누구나 다시 만들 수 있습니다.

🧭 **처음부터 끝까지 따라하기 (실제 예제):** 「임금이 보낸 종이 세 장」 — 찾기 → 받기 → 문구 에디팅 → 큐레이터 노트 → 전달 에디팅 → 전시·카드·활동지·비하인드 → 릴스·가로 영상 → 원본 묶음 → 시리즈 사이트까지, 단계마다 자동 초안과 다듬은 결과를 나란히 → [따라하기](examples/tutorial/README.md) · [완성된 사이트](https://changgi.github.io/archive-tools/examples/tutorial/site/index.html)

✍️ **큐레이터 노트 · 기획 노트:** 편마다 왜 골랐고 무엇을 전하려 했는지, 만들며 있었던 일까지 — [기획 노트](https://changgi.github.io/archive-tools/examples/about.html) · 갤러리 각 편 「비하인드」 탭

📢 **2차 홍보 · 채널 · 활용:** [시리즈 비하인드 릴스·카드](https://changgi.github.io/archive-tools/examples/#series) · [채널별 홍보 가이드](https://changgi.github.io/archive-tools/examples/promote.html) · [패키지 활용 가이드](https://changgi.github.io/archive-tools/examples/use.html)

🎭 **문구 에디팅 + 전달 에디팅:** 무엇을 말할지에 더해, 고른 기록을 어떤 정서 · 장면 · 물질 · 통로 · 매개로 전할지 — 갤러리 각 편 「전달 에디팅」 탭 · [기획 노트](https://changgi.github.io/archive-tools/examples/about.html#delivery)

📖 **이야기가 있는 기록 10편 (EP.7–EP.16):** 왕실 가족의 편지 · 운조루의 시간 · 되찾은 제사 땅 · 섬마을의 호소 · 윤음에서 금융조합까지 · 기도와 살림의 기록 · 200년의 상소 · 나아가지 않은 선비 · 서원을 움직인 사람들 · 학자의 벼슬길 → [보기](https://changgi.github.io/archive-tools/examples/)

명령을 하나씩 따라 하는 예제는 [`examples/tutorial/README.md`](examples/tutorial/README.md)(전 과정)와 [`examples/README.md`](examples/README.md)에 있습니다.

🎬 **홍보 영상:** [소개 1 · 흩어진 기록을, 다시 이야기로(83초)](https://changgi.github.io/archive-tools-next/media/promo-reel.mp4) · [소개 2 · 만든 것 보기(48초)](https://changgi.github.io/archive-tools-next/media/promo-reel-ep2.mp4) · EP.3–EP.6 예시 세트 영상은 [예시 README](examples/README.md#예시-세트-영상-ep3ep6) · 이미지 출처: 한국학중앙연구원 한국고문서자료관(이미지 재사용은 자료관 문의, 소장처 동의 필요)

## 신뢰 표기 — 사실 라벨 · 철회 기록 · 온보딩

AI 신뢰성 사실 라벨(AI-TFL)로 **어느 정도 믿어도 되는지**를 한 장에 적었습니다. 등급은 근거·실측·검증 단계에서 계산하고, 확인하지 못한 항목은 감점 없이 «측정불가»로 따로 적습니다. 화면에도 같은 라벨이 붙어 있습니다 — [첫 화면 「신뢰 표기」](https://archive-tools-web.archives.ai.kr/#trust).

### AI 신뢰성 사실 라벨 (AI-TFL)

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

### 철회·수정 기록

### 철회·수정 기록 3건

- 공개 철회 **3건** 수정 3
- 판정 대조 0건 · 판정 **PASS** · 엔진 1.0.0

| 항목 | 이전 판정 | 현재 | 사유 | 근거 | 확인일 |
|---|---|---|---|---|---|
| 빈칸(□)이 있는 문서 수 — 191건 (`AT-R01`) | 문서 191건(후보 있음 134 · 없음 45)으로 집계 | 수정 | 범례(해설 문구 속 기호)만 있는 문서 12건을 빈칸 있는 문서로 세었다 — 본문 □만 세도록 고쳐 179건으로 바로잡았다 | mcp/VERIFICATION.md §20-3 「문서 수 집계 정정」 (2026-12-04) | 2026-12-04 |
| 소장처 자료를 여는 경로 — 「독락당」 낱말 검색 (`AT-R02`) | 소장처 이름을 검색어로 넣으면 그 소장처 자료가 나온다고 안내 | 수정 | 소장처 이름은 문서 본문이 아니어서 「독락당」 검색은 EP.33#1 1건만 잡는다 — 편 번호로 여는 것이 정확한 경로라고 안내를 고쳤다 | mcp/VERIFICATION.md §21-1 ③의 정정 · builder_agent_kit.md ③ | 2026-12-04 |
| 정적 데이터만 읽는 도구 9종의 성격 표기(openWorldHint) (`AT-R03`) | 정적 데이터셋 도구까지 «외부 세계를 조회하는 도구»로 표기 | 수정 | curation_* 7종·doc_type·health는 저장소 안 데이터만 읽는다 — 외부를 실제로 조회하는 aks_* 3종만 열린 세계로 표기하도록 정정했다 | mcp/VERIFICATION.md §7 「도구 주석 재실측 — 2026-12-01」 | 2026-12-01 |

판정: 철회 항목이 결과·페이지에 남아 있지 않고, 사유·근거·확인일이 공개되어 있다.

### 에이전트 준비도 — 7기둥 실측

레벨 **3** · 단계 **Enabled** (종합 1.761). 기준 문서와 점수가 같은 루브릭에서 나오고, 측정불가는 감점하지 않습니다.
- 기준: [docs/AGENTIC_GUIDELINES.md](docs/AGENTIC_GUIDELINES.md) · 점수: [docs/readiness/readiness.md](docs/readiness/readiness.md)
- AI가 클릭 없이 읽는 안내: [llms.txt](llms.txt) · MCP 주소 `https://archive-tools.archives.ai.kr/api/mcp`

### 설치 없이 — 비개발자 온보딩

## 비개발자용 체험 — 설치 없이 1분

**모바일 CSV 체험**: `mobile-csv.html` 을 열어 두 표를 붙여넣고 «비교»를 누르면 바뀐 행만 보입니다. 파일은 기기 밖으로 나가지 않습니다(0바이트).

<details><summary>Claude 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: archive-tools
저장소: https://github.com/changgi/archive-tools
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node mcp/scripts/ci-verify.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 Claude Code 를 씁니다. 저장소를 클론하고, 위 규칙대로 설치·실행·테스트까지 진행해 주세요.
먼저 `README` 의 빠른 시작을 읽고 계획을 3줄로 보여 주세요. 제가 "진행"이라고 하면 이어서 하세요.
```

</details>

<details><summary>ChatGPT 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: archive-tools
저장소: https://github.com/changgi/archive-tools
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node mcp/scripts/ci-verify.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 ChatGPT 에서 파일을 붙여넣으며 진행합니다. 먼저 저장소 구조와 실행 순서를 3단계로 알려 주세요.
제가 파일 내용을 붙여넣으면, 바꿀 부분만 정확히 표시해 주세요(전체 덮어쓰기 금지).
설치 명령은 한 줄씩, 복사해 붙일 수 있게 주세요.
```

</details>

<details><summary>Gemini 로 설치·실행하기 (복붙)</summary>

```text
프로젝트: archive-tools
저장소: https://github.com/changgi/archive-tools
목표: 이 저장소를 내 컴퓨터에서 실행해서 결과를 확인하고 싶습니다.

지켜야 할 규칙(어기면 작업을 멈추고 저에게 물어보세요):
1. 기존 환경 파일이 있으면 먼저 백업하세요 — `.env` 가 있으면 `.env.bak-오늘날짜` 로 복사한 뒤 작업합니다.
2. 비밀키 값을 화면·로그·커밋에 출력하지 마세요. 확인이 필요하면 앞 4자만 보여 주세요.
   새 키가 필요하면 값을 만들어 제가 vault/비밀번호 관리자에 넣게 하고, 채팅에는 남기지 마세요.
3. 파일을 바꾸기 전에 무엇을 왜 바꿀지 먼저 알려 주세요. 제가 "진행"이라고 하면 실행합니다.
4. 설치·실행이 끝나면 테스트를 돌리고 결과를 숫자로 알려 주세요: `node mcp/scripts/ci-verify.mjs`
5. 실패하면 추측으로 고치지 말고, 실패한 명령과 오류 문장을 그대로 보여 주세요.

저는 Gemini 를 씁니다. 저장소를 읽고 실행 순서를 표로 정리해 주세요(명령·기대 결과·실패 시 확인).
긴 파일은 필요한 부분만 인용하고, 비밀키가 들어간 줄은 절대 인용하지 마세요.
```

</details>

> 규칙: 기존 `.env` 는 `.env.bak-날짜` 로 백업하고, 비밀키 값은 출력·커밋하지 않습니다. 파일을 바꾸기 전에 먼저 확인을 받습니다.

## 설치

### Claude Code / Cowork (권장, 업데이트 자동 반영)

```
/plugin marketplace add changgi/archive-tools
/plugin install aks-archive-harvester@changgi-archive-tools
```

새 버전이 나오면:

```
/plugin marketplace update changgi-archive-tools
```

### 파일로 설치

[Releases](../../releases) 또는 `dist/`에서 받으세요.

- `aks-archive-harvester.plugin`: Claude Cowork에 올려 설치
- `aks-archive-harvester-skill.zip`: claude.ai 스킬 설정에서 업로드

### 파이썬만 쓰기

```bash
pip install requests pillow
python3 plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts/harvest.py --help
python3 plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts/studio.py --help
```

## 사용 예

> 한국고문서자료관에서 동춘당 송준길 후손가 문서 전부 받아줘
>
> 혼인과 호적 테마로 전시 웹페이지랑 카드뉴스 만들어줘
>
> 충청도 문중들을 비교 연구할 수 있게 패키지로 묶어줘

## 이용 시 유의

- **이용 조건**: 코드 MIT([LICENSE](LICENSE)) · 판독 · 번역 · 해제 · 이야기 · 노트 · 분석 데이터 등 텍스트 **CC BY 4.0** · 고문서 이미지는 소장처 동의 필요 — [LICENSE-CONTENT.md](LICENSE-CONTENT.md)
- **인용**: [CITATION.cff](CITATION.cff) — GitHub 저장소 오른쪽 「Cite this repository」에서 APA · BibTeX로 바로 복사

- 공공 연구기관 서버입니다. 기본 동시 요청 수(타일 16개, 페이지 2장)를 올리지 마세요.
- 수집한 이미지의 이용·재배포는 한국고문서자료관 이용 조건을 따르세요. 대량 이용은 기관(031-779-2791)에 원본 제공을 요청하는 것이 확실합니다.
- 이 도구는 한국학중앙연구원과 관계없는 개인 제작물입니다.

## 만든 사람

Song Chang-gi · chgsong@naver.com · https://github.com/changgi
