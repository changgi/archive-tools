# Opus 5.5 3차 투자(20만 원) — 수업 200편 · 소장처 131곳 · 어휘·제도 420건 (2026-12-05)

## 결론
- 빌더 라이브 에이전트(`archive-tools-7cf830`, 릴리즈 7cf83047, v1.0 그대로) **실호출 797콜 · 산출 751건 · 최종 실패 0건**.
- 실제 산출: **수업 패키지 200편**(학생 눈높이 2문장 · 4지선다 퀴즈 정답·해설 · 교사 도입 발문), **소장처 브리핑 131곳**(한·영 소개 2문장 · 관람 포인트), **어휘·제도 돋보기 420건**(용어 1,256개).
- 추정 소진액 **195,265원**(797콜 × 245원). 사용자 지시(20만 원 상한) 안에서 마쳤습니다.
  - 브리프의 780콜 상한은 **7콜 초과**했습니다. 초과분은 아래 "재시도·유실"에 적은 실행 비용이며, 카일이 (a)안(420건 유지·금액 상한 준수)으로 승인했습니다.
- 402(크레딧 소진) 없음. 429(레이트리밋) 1회, 재시도로 해소.

## 호출 내역
| 단계 | 산출 | 호출 | 비고 |
|---|---|---|---|
| (A) 수업 패키지 | 200편 | 200 + 48 | 출력이 길어 JSON이 잘린 24건을 재호출(2회씩) |
| (B) 소장처 브리핑 | 131곳 | 131 + 2 | 429 재시도 1건 |
| (C) 어휘·제도 | 420건 | 420 + 3 | 429 재시도 1건, 출력 폴더 누락 1건 |
| 실행 손실 | — | 8 | 셸 세션 종료로 회수된 in-flight |
| **합계** | **751건** | **797콜** | 산출 실패 0건 |

- 단가: ② 실측 단가(241~250원)의 가운데 값 **245원/콜** (변동 없음).
- 생성 파이프라인: `work/at-invest4/run.py`(체크포인트·14병렬·402 즉시중단·429 대기·상한 가드), 목록 `build_items.py`, 통합 `consolidate.py`.

## 산출물 (공개 데이터)
- `presentation/data/opus55_edu.json` (474KB) — 200편. `students[2] · quiz{question, options[4], answer(1~4), explanation} · teacher_hook{question, context}`
- `presentation/data/opus55_repos.json` (237KB) — 131곳. `intro_ko[2] · intro_en[2] · highlights[2~3] · signature{doc_id, title}` (대표 문서는 코퍼스 제목 대조로 실제 ref 채움)
- `presentation/data/opus55_glossary.json` (559KB) — 420건. `terms[{term, hanja, kind, easy, where}] · summary`
  - 선정: 본문 □ 문서 **180** + 편 대표문서 **149**(중복 제외) + 다빈도 보강 **91** = 420
  - 원문 근거 검증: 각 용어의 `where`·용어가 원문·판독·번역·해제에 실제로 있는지 확인, **근거 없는 4개 용어는 버림**(창작 금지)

## 웹 통합
| 페이지 | 연결 내용 |
|---|---|
| `presentation/exhibit.html` | **🎓 교사·학생 모드** 토글(편마다 학생 설명·4지선다 퀴즈 정답/해설·교사 발문) · **소장처 131곳** 레일 필터 + 소장처 브리핑 카드(한/영) · 문서 카드마다 **📖 어휘·제도 돋보기** 칩(420건) · 딥링크 `?mode=class`·`?holder=` |
| `presentation/studio.html` | Opus 5.5 패널에 **🎓 학생 퀴즈 · 📖 어휘·제도** 블록 · 활동지 `.doc`에 **4. 어휘·제도 표**(용어/한자/종류/풀이/원문 구절)와 **5. 학생 확인 퀴즈**(보기·정답·해설·도입 발문) 추가 |
| `presentation/gallery-3d.html` | 액자 패널에 **🏛 소장처 브리핑**(한/영 소개·관람 포인트·같은 소장처 보기) 연결 |
| `presentation/lacuna.html` | 분석 결과마다 **📖 어휘·제도 돋보기** 접이식 블록(용어·쉬운 풀이·원문 구절) |
| `presentation/index.html` | (기존 동선 유지) |

## 크레딧 리포트
- `presentation/data/credit_report.json` — ④ Opus 5.5 3차 797콜 195,265원(추정) 추가, 보존을 ⑤로 이동. 누적 추정 **555,745원(92.6%) · 보존 44,255원(7.4%) · 실호출 2,268건**.
- `presentation/credit-report.html` — 정적 문구·메타·히어로·요약을 4차 기준으로 갱신(숫자는 JSON에서 읽음).
- 내보내기 파일 재생성(페이지 생성기 그대로): `files/bemyagent_credit_report_20261205.doc` · `.md` · `files/bemyagent_credit_ledger_20261205.csv`, 집행 장부 `bemyagent_credit_ledger_20261205.md` 갱신.
- 구글 드라이브 사본 갱신(`--replace`).

## 검증
- `python3 mcp/scripts/verify_endpoint.py --url https://archive-tools.archives.ai.kr/api/mcp` → **PASS 39/39** (mcp 로직·Builder v1.0 무변경).
- 로컬 Chromium(Playwright) 1920×1080 · 390×844: 콘솔 오류 0, 가로 넘침 0 — exhibit(교사 모드·소장처·어휘), studio, gallery-3d, lacuna.
  - 기능 확인: 교사 모드 200카드·퀴즈 800버튼, 어휘 칩 420, 소장처 목록 131·브리핑 카드, 퀴즈 정답 공개·어휘 펼침, lacuna 어휘 블록(태실/제도), gallery 소장처 브리핑.
- 스크린샷: `work/at-invest4/shots/` (exhibit-teacher-1920/390, exhibit-repo-1920/390, studio-1920/390, gallery-1920/390, gallery-card-1920, lacuna-1920/390)
- 데이터 무결성: edu 200/200 · repos 131/131 · glossary 420/420, 모든 항목 스키마 검사 통과.

## 주의
- 판독·번역·해설은 사람 대조 전 초안이며 □는 그대로 두었습니다.
- 퀴즈 정답·해설은 에이전트가 원문·해제를 실제 호출해 근거로 삼았으나, 수업 사용 전 교사 검토가 필요합니다.
- 정답 위치 편향(처음엔 정답이 1번 66%)을 없애려고 편 ID 기반 결정적 순열로 보기를 섞었습니다. 해설이 보기 번호(①②③④·n번)를 직접 언급하는 5편은 섞지 않았습니다. 섞은 뒤 분포는 1번 50 · 2번 54 · 3번 53 · 4번 43입니다.
- 소장처 영문 소개는 자연스러운 영어로 쓰였으나 고유명사 로마자 표기는 소장처 공식 표기와 다를 수 있습니다.

## 커밋 (changgi/archive-tools main)
| SHA | 내용 |
|---|---|
| `4505515` | 4차 데이터 3종 + exhibit·studio·gallery-3d·lacuna 연동 + 크레딧 리포트 ④ 반영 |
| `586c225` | 수업·소장처 해설에서 원문 링크 URL 문장 제거(교사 카드 가독성) |
| `54acaaa` | 크레딧 리포트 산출물 합계·데이터 용량 표기 교정 · 4차 실행 기록 |
| (후속) | 수업 퀴즈 보기 순서 결정적 셔플(정답 위치 편향 제거) |

## 라이브
- https://archive-tools-web.archives.ai.kr/presentation/exhibit.html?mode=class
- https://archive-tools-web.archives.ai.kr/presentation/exhibit.html?holder=제주%20어도%20진주강씨%20강익진%20후손가
- https://archive-tools-web.archives.ai.kr/presentation/studio.html#opus
- https://archive-tools-web.archives.ai.kr/presentation/gallery-3d.html
- https://archive-tools-web.archives.ai.kr/presentation/lacuna.html?id=EP.03%231
- https://archive-tools-web.archives.ai.kr/presentation/credit-report.html
