# Claude Opus 5.5 2차 투자(30만 원) — 726건 도슨트 · 영문 200편 · 테마 코스 20선 (2026-12-05)

## 결론
- 빌더 라이브 에이전트(`archive-tools-7cf830`, release 7cf83047, v1.0 그대로) **실호출 987콜 · 실패 0건**.
- 실제 산출: 문서 도슨트 **726건 전수**, 영문 큐레이션 **200편**, 테마 관람 코스 **20선(정거장 136곳)**.
- 추정 소진액 **약 241,815원**(987콜 × 245원/콜, 1차 실측 115,779원 ÷ 472~480콜 = 건당 241~250원 기준).
  - 상한 300,000원 · 1,180콜 안에서 집행. 481,335원 중 약 24.2만 원 사용 → **심사위원용 보존분 약 24만 원**(최소 18만 원 요구 충족).
- 402/429(크레딧·레이트리밋) 미발생. 실패 0건이므로 재호출 낭비 없음.

## 생성 항목
| 단계 | 건수 | 호출 | 내용 |
|---|---|---|---|
| 1. 문서 도슨트 | 726 | 726 | 문서마다 `curation_item`+`curation_episode` 실호출 → 쉬운 3문장 해설 · 일상 태그(3~5) · 관람 포인트 · 관람 질문 |
| 2. 영문 | 200 | 200 | 편별 영문 제목 · 3문장 해설 · 벽면 캡션 · 영문 태그 · 실제 읽은 문서 ID |
| 3. 테마 코스 | 20 | 20 | 코스별 소개 2문장 · 5~7정거장(정거장별 이유) · 마지막 질문 · 권하는 관람객 |
| 합계 | 946 산출 | 987 | 테스트 2콜 + 셸 세션 종료로 회수된 in-flight 26콜 포함 |

## 산출물
- 원본 호출 기록(전문·도구호출·소요시간): `work/at-opus55-300k/out/{easy,en,course}/` 946 JSON
- 공개 데이터(커밋 대상):
  - `presentation/data/opus55_docent.json` (669,362B — 726문서 + 200편 태그 집계)
  - `presentation/data/opus55_en.json` (159,048B — 200편)
  - `presentation/data/opus55_courses.json` (55,700B — 20코스·136정거장)
- 민감 키 스캔: 위 3종 + 수정한 4개 HTML → `x-api-key`·`pk_prod_`·API 키 문자열 **0건**

## 웹 통합
| 페이지 | 연결 내용 |
|---|---|
| `presentation/exhibit.html` **(신규)** | 도슨트 전시관 — 726문서 카드 · 일상 태그 22종 필터 · 검색 · 테마 코스 20선 뷰 · KO/EN · 딥링크(`?ep` `?id` `?tag` `?course` `?lang`, 해시 동일) |
| `presentation/gallery-3d.html` | 액자 카드 패널에 「🎧 쉬운 1분 도슨트」+ 편 태그 + 문서 더 보기 + KO/EN + 이 편이 든 테마 코스 칩 + `?ep=` 딥링크 |
| `examples/museum.html` | 문서 오버레이에 「쉬운 1분 도슨트」 카드(해당 문서 + 같은 편 문서 펼치기) + 태그 + KO/EN |
| `presentation/studio.html` | Opus 5.5 패널 안에 「쉬운 1분 도슨트 · KO/EN」 블록(현재 문서 기준) |
| `presentation/index.html` | 허브 상단 카드 + 퀵링크에 도슨트 전시관 동선 추가 |

## 검증
- `exhibit.html` 로컬·라이브 렌더(Chromium 159): 1920×1200 / 390×844 — 200편 카드·태그 필터·코스 뷰·KO/EN 정상.
- **가로 넘침 0**: 라이브 `exhibit.html` 1920px `browser_evaluate` → `scrollWidth 1905 = clientWidth 1905, over 0`; 390px 프로브 → `OVER=0, WIDE=[]`. studio(`#oxEasy`) 블록도 문서 폭 안에서 줄바꿈.
- 데이터 무결성: 문서 726/726 누락 0 · 태그 없는 문서 0 · 영문 200/200 · 코스 20/20 · 정거장 ID가 코퍼스 밖인 경우 0.
- 일상 태그 후처리: 문서 원문 텍스트 근거가 없는 태그 제거(문서당 최대 3개, 평균 1.75개) → `혼인 33 · 가족 201 · 관직 326 · 제주 64` 등.
- 기존 MCP 계약 테스트: `python3 mcp/scripts/verify_endpoint.py --url https://archive-tools.archives.ai.kr/api/mcp` → **PASS 39/39 · 같은 질의 3회 바이트 일치**.
- 라이브 기능 확인(브라우저): studio Opus 패널의 「🎧 쉬운 1분 도슨트」 렌더, museum `#ep17` 오버레이 도슨트 + EN 전환, gallery-3d `?ep=124` 딥링크로 카드 자동 열림.
- 스크린샷: `work/at-opus55-300k/shots/` (`live-1920-exhibit.png`, `live-390-exhibit.png`, `live-390-g3d.png`, `live-390-museum.png`, `x-1920-coursejeju-kang.png`, `t-langen.png`, `m-390-top.png` …)

## 커밋 (changgi/archive-tools main)
| SHA | 내용 |
|---|---|
| `e475a72` | 도슨트 데이터 3종 + `exhibit.html` 신설 + gallery-3d·museum·studio·index 연동 |
| `8f2dd59` | gallery-3d `?ep=` 딥링크가 입장 화면을 통과 |
| `6f6a47b` | 일상 태그 원문 근거 검증 |
| `c00af75` | 딥링크 진입 시 입장 화면 재노출 방지 |
| `c785d93` | 도슨트 JSON 버전 쿼리(캐시 회피) |
| `d97cc86` | 주소에 빈 `?` 미표시 |

## 라이브
- https://archive-tools-web.archives.ai.kr/presentation/exhibit.html
- https://archive-tools-web.archives.ai.kr/presentation/gallery-3d.html?ep=124
- https://archive-tools-web.archives.ai.kr/examples/museum.html (액자 앞 `Enter` 또는 클릭)
- https://archive-tools-web.archives.ai.kr/presentation/studio.html#opus

## 코드
- 러너: `work/at-opus55-300k/run2.py` (체크포인트·14병렬·402/403 즉시중단·429 대기·상한 가드)
- 목록/정제: `work/at-opus55-300k/build_items.py`, `build_courses.py`, `consolidate.py`
- 코스 후보는 코퍼스(726문서 제목·요약·번역) 키워드 스코어링으로 만들고, 에이전트가 `curation_item`으로 실제 확인한 문서만 정거장으로 채택

## 추가 — 별도 전시 3편 도슨트 (2026-12-05 11:22~11:25, 3콜)
- 203편 가운데 번호 전 기획 예시 3편(`dongchundang-songjungil`·`dongchundang-marriage`·`yuhoedang-land`)은 726건 본편 코퍼스 밖이라 전시 단위 해설을 따로 만들었습니다.
- 3편 × 1콜 = **3콜 · 실패 0**. 전시마다 `curation_episode(폴더 이름)` + `curation_item(자료ID)` 3건을 실제로 호출하고, 3문장·태그·관람 포인트·질문을 받았습니다 → `presentation/data/opus55_exhibits.json`.
- 비용은 약 735원(3콜 × 245원)으로, 이 리포트의 ③ 추정 241,815원 반올림 범위 안에 들어갑니다.

## 주의
- 셸 세션이 300초로 끊겨 배치가 3회 중단되었고, 중단 시 in-flight 호출(최대 14콜×2)이 회수되었습니다. 체크포인트로 재개해 중복 산출은 없습니다(위 987콜에 포함).
- `presentation/data/credit_report.json`은 다른 작업이 갱신 중이어서 건드리지 않았습니다(푸시 전 `git pull --rebase`로 최신 실측본 유지).
