# Claude Opus 5.5 전수 해설 투자 — 실행 기록 (2026-12-05)

## 결론
- 빌더 라이브 에이전트(`claude-opus-5-5`, release `7cf83047`, v1.0 그대로) **470건 실호출 성공 / 실패 0**.
- 예산 상한 40만 원 안에서 **약 37.8만 원**(성공 472콜 + 배치 중단 시 in-flight 최대 8콜) 소진 추정, 잔여 약 **21.9만 원**.
- `studio.html`에 「🤖 Claude Opus 5.5 심층 해설 · 수업 발문」 패널 탑재 후 `changgi/archive-tools` main에 푸시·라이브 검증 완료.

## 생성 항목
| 구분 | 건수 | 내용 |
|---|---|---|
| 1단계 편 해설 | 200 (EP.01~EP.200) | 3줄 해설 600줄 · 수업·전시 발문 400개 · 원문(漢字)+현대어 200쌍 |
| 2단계 □ 문서 | 188 | `curation_lacuna` 후보 198행(후보 글자 409자) + 근거·교차확인 |
| 2단계 □ 없는 대표문서 | 82 | 코퍼스 교차 검증 해설(문서당 교차확인 2~3건) |
| 합계 | 470 | |

## 산출물
- 원본 호출 기록(전문·도구호출·소요시간): `work/at-cur/presentation/files/opus55_enrichment/{episodes,lacuna}/` 470 JSON
- 공개 데이터: `presentation/data/opus55_curations.json` (302,573B), `presentation/data/opus55_documents.json` (577,016B)
- 민감 키 스캔: 두 파일 + studio.html → API 키 문자열 0건

## 코드
- 커밋 `ab7f6dd` (studio.html + data 2종), `95a06bf` (.gitignore에 `presentation/files/private/`)
- 러너: `work/at-opus55/enrich.py` (체크포인트·10병렬·402/429 즉시중단·480콜 가드)
- 정제: `work/at-opus55/consolidate.py` / 검증: `verify.mjs`·`verify2.mjs`·`verify_live2.mjs`·`verify_final.mjs`

## 검증
- 라이브 `https://archive-tools-web.archives.ai.kr/presentation/studio.html` 1920×1080 / 390×844: 옵션 200, 콘솔오류 0, 4xx 0, 가로넘침 0
- `?ep=145`·`?id=EP.142#1`·① 칩 클릭 모두 Opus 편 자동 동기화
- 1분 투어 3/3 완료(실서버 응답), 퀴즈 8문항, 카드뉴스 PNG, 활동지 .doc 다운로드 정상
- MCP 회귀: `verify_endpoint` 39/39 PASS · `golden_10` 20/20+계약 5/5 PASS · `stress_edge` 84/84 PASS

## 스크린샷
- `work/at-opus55/shots/live-1920-opus-open.png` (데스크톱·교차검증 펼침)
- `work/at-opus55/shots/live-390-opus-open.png` (모바일)
- `work/at-opus55/shots/live-1920-top.png` / `live-390-top.png` (헤더 첫 화면)
