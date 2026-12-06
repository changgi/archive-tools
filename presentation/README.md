# 발표자료 — 「고문서 한 장」 archive-tools MCP

2026 비 마이 에이전트 출품작의 발표자료 모음입니다. 허브: **https://changgi.github.io/archive-tools/presentation/**

| 파일 | 내용 |
|---|---|
| [`index.html`](index.html) | 발표 허브 — 모든 자료로 가는 입구 ＋ **심사위원·이용자 1클릭 대표 체험 4종**(① 일반인 혼인 ② 연구자 빈칸 防禦 ③ 교사 독락당 ④ 기관 한계 — 프롬프트 복사 · 「지금 서버에서 불러오기」(운영 MCP 직접 호출) · 바로 보기 · API 호출 예시) ＋ **1분 실전 체험실** 히어로 ＋ **5대 심사기준 라이브 자가검증**(① 실행 완성도 initialize·tools/list ② 문제 정의 curation_search ③ 기획–실행 일치 curation_episode ④ 실사용 가치 curation_lacuna ⑤ 구성 적절성 readOnly·프롬프트·리소스 — 버튼 하나로 실호출, 응답 ms·검증 수치 표시, 「5개 한 번에 실행」 → 5/5) ＋ **MCP 클라이언트 연결 카드**(Claude Desktop·Cursor·범용 HTTP JSON 탭·원클릭 복사·`curl` 헬스체크) ＋ 상단 **Builder v1.0 실시간 배지**(`v1.0 운영 중 · 13도구`, 실패 시 정적 폴백) ＋ `🎯 심사위원 1분 투어` 바로가기 |
| [`studio.html`](studio.html) | **1분 실전 체험실** — 일반인·심사위원용. 여섯 장(혼인·노비·과거 답안·임금의 명령·호구단자·납폐서) 또는 낱말 검색 → `curation_item`·`curation_lacuna` 동시 호출 → 원문 이미지·현대어 번역·빈칸(□) 후보·근거·신뢰도 → 인쇄 가능한 **A4 전시 해설 카드**. **❝ 인용 (KCI·BibTeX·RIS)** — 지금 문서를 참고문헌·각주로 복사하거나 `.bib`·`.ris`로 저장, **📄 연구 메모(.doc)** — 원문·판독·번역·해제·빈칸 근거·KCI 인용을 A4 한 장으로(서버 전송 0). **v2** — 3D 전시관에서 `?ep=142`로 바로 이어지고(편 문서 목록·칩 전환), 카드를 **PNG 1080×1350**로 저장하며(Canvas · 외부 전송 0), 카드 아래 **딥링크 QR**(0바이트 순수 JS)을 찍어 다시 열 수 있습니다. 같은 유형·시대·소장처의 **함께 읽을 3선**과 **빌더 연결 1분 안내**(엔드포인트 1클릭 복사) 포함. 딥링크 `?id=`·`?ep=`·`?q=`·`?compare=` ＋ **🎯 심사위원 1분 투어(`?tour=1`)** — 상단 플로팅 바(`0/3 → 3/3 완료`)가 ① EP.145#1 빈칸 추정(防禦 0.82 · 이유 코드 ②④) ② 혼인 × 차정 나란히 비교 ③ 활동지 .doc · 카드뉴스 PNG 저장을 대신 눌러 안내(외부 요청 0건 · 서버 실호출 5회) ＋ Builder v1.0 배지 ； **🎓 탐구 활동 수료증·요약서(.doc)** — 빈칸 추론 퀴즈 8문항을 마치면 이름·소속을 적어 A4 2쪽(**수료증 1쪽 + 활동 요약서 1쪽**)을 받습니다: 선택 문헌 8건·맞힌 빈칸 수·점수(정답 100·부분 50)·문항별 내 답과 AI 1순위·**근거 사유**·다시 볼 문항·성찰 칸. **WordML 2003 · UTF-8 BOM · 전송 0B**, 이름은 이 기기(localStorage)에만 ； **🖨 A4 1장 브리핑(.doc)** — 카드 동작 줄 맨 앞에서 지금 문서(+나란히 비교 중이면 두 문서)를 **한 쪽**으로 줄인 연구·체험 요약서(범위·체험 조건·핵심 수치·문서 요약·원문/현대어 발췌·빈칸 근거·산출물·다시 여는 링크·KCI 인용, 화면 언어를 따라 KO/EN) |
| [`3d.html`](3d.html) | **명동 아나모픽 3D 파사드** 발표 — 곡면 LED 33.0 m × 18.4 m · R 44 m, 휘도 기반 깊이 변위 2.55 m, 실사 아트워크 6종(인라인 WebP), 장면별 3D 돌출 조형(두루마리·문갑·인장·근대 전등·전보·문서 폭포·홀로그램 아크), 페일 로즈 피날레. 7장면 · **anime.js 타임라인**(커튼 개폐·스윕 광선·HUD 스태거·실측 카운트업) · **proton-engine 3D 파티클**(개막 금빛·반딧불·전등 스파크·황금 폭포·로즈골드 피날레) · **ola 보간**(패럴랙스·카메라 앵글·휘도 변위) |
| [`archive_tools_3d_presentation.html`](archive_tools_3d_presentation.html) | `3d.html` 로 바로 이동하는 리다이렉트 스텁 — 예전에 배포한 주소를 살려 두기 위한 1 KB 파일(내용은 `3d.html` 하나만 정본) |
| [`gallery-3d.html`](gallery-3d.html) | **203편 3D 가상 전시관** — 한옥 서원 복도·홀에 203점의 액자, WASD 이동·액자 클릭으로 전시·활동지 연결. 왼쪽 위 「☀️ 낮 / 🌅 골든 아워 / 🌆 황혼」 조명 프리셋(또는 `L` 키)으로 안개·하늘·방향광·등불을 2.4초에 걸쳐 부드럽게 바꿉니다. 상세 카드의 **「1분 체험실에서 바로 읽기」**가 그 편을 `studio.html?ep=`로 열어 판독·빈칸·카드로 이어 줍니다 |
| [`claude-blender.html`](claude-blender.html) | **Claude × Blender 라이브 · 헤드리스 3D 제작 소개** — 2026-04 블렌더 개발진의 공식 커넥터로 Claude가 파이썬을 쓰고 블렌더가 실행하는 과정을 정리했습니다. **연결 두 갈래** — 라이브(창을 띄워 두고 실시간 조종) vs 헤드리스(창 없이 스크립트를 백그라운드 실행 · 단계마다 파일 · `.blend` 손수정 금지 · 매 빌드 렌더 검수), 세팅 A/B/C. **프롬프트가 아닌 숫자 5원칙** — ① 만들 것 구분(건축·가구·탈것=코드 / 캐릭터=이미지→3D) ② 직무 기술서(단위 m·원점 바닥 중앙·삼각형 예산·재질 3개·베벨·같은 각도 비교 렌더·OK 전 최종 렌더 금지) ③ 직교뷰 3면 ④ `parts.json` 부품 명세 선검토 ⑤ 1프롬프트=1부품·최대 3바퀴. **감독·일꾼 역할 분담**과 막혔을 때 처방전 4, 마지막 수치 검수(간격 0·삼각형 예산·크기 일치·세 각도). 출처 **YouTube (Robin · 「Claude x Blender 5분 해부」)** 명시 · 외부 요청 0 |
| [`exhibit.html`](exhibit.html) | **도슨트 전시관** — 고문서 726건 1분 해설 · **❝ 인용(KCI·BibTeX·RIS)** 문서마다(726개) — 참고문헌·각주 복사 · `.bib`·`.ris` 저장 · **📄 연구 메모·발췌록(.doc)** — 지금 화면·소장처 131곳·시대 6칸·테마 코스 20선을 판독·번역·해제·빈칸(□) 근거·KCI 인용·BibTeX 부록까지 A4 한 파일로(UTF-8 BOM, 서버 전송 0) · **📊 726건 시대·문서유형·소장처 100% 누적 분포 막대**(지금 화면 필터에 맞춰 재계산) · 일상 태그 22종 · 테마 관람 코스 20선(+**📦 코스 큐레이션·수업 패키지 .doc** — 개요·수록 목록·1분 도슨트·학생 퀴즈·교사용 정답·발문) · 소장처 131곳 · 🎓 교사·학생 모드(학생 눈높이 설명·4지선다·교사 발문) ＋ **🔍 1,256개 어휘·한자 통합 돋보기**(한글·漢字·뜻풀이·원문 구절 검색 → `studio.html?ep=`·이 전시로 이동, `?gq=` 딥링크) ＋ **📚 수업용 활동지·정답지(.doc)** — 지금 화면 1~10편 또는 테마 코스 20선을 골라 학생용(원문·빈칸·4지선다, 정답 숨김)과 교사용(해설·발문·모범답안)을 A4 공문서형 **WordprocessingML**(UTF-8 BOM · 서버 전송 0)로 내려받습니다문서마다 **★ 즐겨찾기**(localStorage · 외부 전송 0) — 726건 어디서나 ☆를 눌러 관심 문헌을 모으면 왼쪽 레일과 **비교표**(연대·유형·소장처·편·1분 해설)에서 한 번에 견주고, **즐겨찾기 문헌 묶음 요약서(.doc)**(비교표 + 문헌별 카드 + 같은 점과 다른 점 + 쓰기 칸, A4 · UTF-8 BOM · 전송 0) ＋ **🖨 A4 브리핑(.doc)** — 상단 바와 즐겨찾기 패널에서 즐겨찾기(없으면 지금 화면)를 **A4 한 쪽** 요약 브리핑으로(범위·체험 조건·핵심 수치·문서 표 5건·빈칸 하이라이트·KCI 인용, KO/EN)로 내려받습니다 |
| [`deck.html`](deck.html) | PPT 웹 덱 14장 |
| [`credit-report.html`](credit-report.html) | **지원 크레딧 60만 원 활용 성과 리포트** — 예산 배분(실측·추정·심사 보존 구분) · 산출물 지표 · 투자 타임라인 · **EP.01~EP.200 라이브 탐색기** · `.doc`/`.csv`/`.md` 내보내기 · 인쇄(PDF) 최적화. 화면·차트·내보내기의 숫자는 `data/credit_report.json` 한 곳에서 나옵니다. 허브 상단 배지·바로가기·발표 자료 카드·바닥에서 들어갑니다 |
| [`files/archive_tools_presentation.pptx`](files/archive_tools_presentation.pptx) | 발표 원본 PPTX (도구 13종 · 빈칸 추정 포함) |
| [`files/archive_tools_mcp_proposal_v2.pdf`](files/archive_tools_mcp_proposal_v2.pdf) | 기획(제안)서 PDF — 2026-12-04판 25쪽 1.9MB(에디토리얼 조판 · 구동 화면 수록 · 13도구 · 9대 근거 ⑩) |
| [`files/archive_tools_mcp_proposal.pdf`](files/archive_tools_mcp_proposal.pdf) | 이전 판(23쪽) — 허브는 v2를 씁니다 |
| [`files/archive_tools_mcp_proposal_v2.pdf`](files/archive_tools_mcp_proposal_v2.pdf) | 같은 내용의 파일명 별본(v2) |
| [`files/archive_tools_mcp_proposal.md`](files/archive_tools_mcp_proposal.md) | 기획서 원문 (Markdown · 2026-12-02판) |
| [`../plugins/lacuna-inference/`](../plugins/lacuna-inference/) | 빈칸(□) 추정 클로드 스킬 — `SKILL.md` · `references/patterns.md` · `scripts/lacuna_infer.py`(표준 python3만 사용) |
| [`files/archive_tools_evidence_and_improvements.pdf`](files/archive_tools_evidence_and_improvements.pdf) | 증빙·설명 자료 — 외부 자료 권리와 기존 작품 개선 구분 |
| [`files/archive_tools_evidence_and_improvements.md`](files/archive_tools_evidence_and_improvements.md) | 증빙 자료 원문 (Markdown) |
| [`files/archive_tools_demo_5min_script.md`](files/archive_tools_demo_5min_script.md) | 5분 시연 대본 (4분 45초 · `museum.html#ep17` 반영) |
| [`files/og-card.png`](files/og-card.png) | **공유 카드 1200×630** — 3D 전시관 화면 + 먹·청자 타이포. 진입 5쪽(`index`·`3d`·`deck`·`gallery-3d`·`museum`)이 `og:image`로 씁니다 |

## 손 화면(모바일) 점검

`tools/web-ui-audit.py`로 390×844(360×800)에서 실제로 열어 넘침 · 겹침 · 작은 글씨 · 누름 크기를 잽니다.

```
python3 tools/web-ui-audit.py                     # 기본 5곳(운영) — 허브·덱·체험관·문서관·MCP 랜딩
python3 tools/web-ui-audit.py --width 1920 --height 1080
python3 tools/web-ui-audit.py --width 360 --height 800
```

2026-12-06 — **`claude-blender.html` 100.0 A+**(넘침 0·오류 0·타이포 15·푸터 15·모션 15·터치 10/10 · 대비 10/10, 390px 상호작용 17개 모두 44px)와 **허브 `index.html` 99.6 A+**(터치 충족률 91.1→91.8%)를 `scripts/design_17_audit.py`로 확인했습니다. 허브에는 「만든 방법 — Claude × Blender 라이브 · 헤드리스」 섹션(두 갈래 카드·5원칙 칩·전체 소개 CTA)과 빠른 링크·발표 서류 카드·푸터 링크로 입구를 두었습니다.

2026-12-05 손질 — `credit-report.html` **1920×1080·390×844 결함 0(PASS) · 콘솔 오류 0 · 가로 넘침 0**. 감사기가 지적한 11px 미만 글씨(390px 기준 42곳 · 1920px 기준 33곳)와 24px 미만 누를 것(14개 링크)을 모두 없앴습니다. 10.5px 라벨(`CREDIT REPORT`·`eyebrow`·`span.k`·`tile .tag`·`axis`·`thead th`·`chip .k`·`exside label`·`srcpath`)은 11.5px로, `.52em`·`.44em`·`.46em`으로 줄어들던 단위·번호는 `max(11px,…)`/`max(11.5px,…)`로 바닥을 잡았고, 도넛 캡션과 모바일 표 라벨(9.5px)도 11~11.5px로 올렸습니다. 문단·표·출처 속 인라인 링크(`#sources a`·`td a`·`footer p a`·`.sub a`)는 `display:inline-block;min-height:24px;padding:3px 5px`로 누르는 높이를 확보하고, 제출 고정본(.doc·.md·.csv)은 알약형 칩(`.filelinks`)으로 바꿨습니다. 인라인 링크 규칙은 분리자는 그대로 두고 `vertical-align:middle`로 줄 높이를 맞춥니다.

2026-12-05 — 허브에 「📊 60만 원 크레딧 활용 리포트」 동선(상단 배지 버튼·바로가기·발표 자료 카드·바닥 링크)을 붙인 뒤 로컬 1920×1080·390×844에서 `index.html` **결함 0**(가로 넘침 0 · 뷰포트보다 넓은 요소 0 · 콘솔 오류 0), `credit-report.html` **넘침 0 · 콘솔 오류 0**을 확인했습니다. 리포트 쪽은 10.5px 라벨과 문장 속 인라인 링크(높이 16~19px)가 감사기 기준(11px·24px)에 걸려 다음 손질 대상으로 남겼습니다.

2026-12-04 v3 — 감사기와 **같은 PROBE 코드**로 실제 브라우저(1920×993)와 **390×844**에서 다시 쟀습니다: `studio.html?id=…&compare=…`(문서·비교표·카드 로드 뒤)·허브 모두 **넘침 0 · 넓은 요소 0 · 잘린 글자 0 · 겹친 단추 0 · 11px 미만 0 · 24px 미만 0**. 이 작업 환경에서는 Playwright Chromium이 `libnspr4` 없이 뜨지 않아 `web-ui-audit.py`를 직접 돌리지 못했고, 그 자리를 같은 잣대로 잰 값입니다. 이때 고친 결함 둘 — 비교표 긴 한자 원문이 칸을 밀던 것(`overflow-wrap:anywhere`), 화면 높이 993px에서 sticky 카드 열의 저장·듣기 버튼에 닿지 못하던 것(카드 열 내부 스크롤).

2026-12-04 — **1920×1080·390×844 모두 5/5 PASS**(경고 0). 같은 날 `studio.html`·`index.html`을 두 뷰포트에서 다시 재 **4/4 PASS**, 문서를 고르고 검색한 뒤(동적 상태)와 라이브 검증 패널 실행 뒤도 결함 0. **v2 재측정** — 로컬 1920·390에서 `studio.html`·`studio.html?ep=142`·`index.html` **3/3 PASS ×2**, 동적 상태 8/8(문서 선택 · 연관 문서 전환 · 연결 안내 펼침 · `?ep=` 딥링크 · 3D 상세 카드) PASS, 콘솔 오류 0. 인쇄는 8문서 전부 A4 1쪽. 통째로 키워 보여 주는 문서(덱)는 화면에 그려지는 크기로 재고, 오버레이에 가린 버튼은 겹침에서 빼며, `overflow:hidden` 잘림은 글자가 잘린 경우만 보고합니다. 3D 페이지는 `--shot-timeout 90000`.

2026-12-01 운영 실측 — 4/4곳 PASS. 2026-12-02 v1.2.1(일괄 분석·내보내기·연결 카드) 로컬 3/3 PASS.

| 페이지 | 390×844 | 비고 |
|---|---|---|
| `presentation/index.html` | PASS | 8~10px 라벨을 11~12px로, 문장 속 링크에 누를 높이 |
| `presentation/deck.html` | PASS | 16:9 슬라이드를 통째로 줄여 보여 주는 문서 — 화면에 꽉 맞게 줄이고(`#stage` fixed · visualViewport 기준) 손 화면에는 "두 손가락으로 확대 · 기획서 PDF" 안내 |
| `presentation/lacuna.html` | PASS | 문서·편·직접 입력 세 모드 ＋ **일괄 분석**(줄바꿈 10문장)·**Markdown 복사·JSON 내보내기** — 딥링크 `?id=`·`?ep=`·`?text=`(여러 줄이면 일괄), 넘침·겹침 0 |
| `examples/museum.html#ep17` | PASS | 좁은 화면에서 안내 문구 두 줄 허용 |
| `archive-tools-mcp.vercel.app` | PASS | 바닥 출처 링크에 누를 높이 |

## A4 1장 브리핑(.doc)

화면을 그대로 한 쪽으로 줄이는 요약서입니다. `presentation/assets/brief-a4.js`(`window.ATBrief`)가 이미 불러온 값만 받아 **HTML(.doc) + UTF-8 BOM** 문자열을 만들고, Blob으로 내려받습니다(외부 라이브러리·요청 0, 서버 전송 0B). 조판은 `@page A4` · 여백 10/11/9mm · 본문 8.6pt · 표 7.8pt로 고정해 **Chromium A4 인쇄에서 정확히 1쪽**에 들어가고, 화면 언어를 따라 **한국어/영어** 문안이 나옵니다(원문·한자 제목 같은 자료 값은 원문 그대로).

```
node tools/check-brief-a4.mjs                # 166항목 — BOM·@page·절·KO/EN·결정성·1쪽 예산
node tools/check-brief-a4.mjs --out reports/a4
```

1쪽 실측은 Chromium 인쇄(PDF 쪽수)와 인쇄 미디어 본문 높이로 함께 봅니다 — 2026-12-06 라이브 내려받기 기준 체험실 1건 **816→849px**(A4 가용 1,050px), 두 문서 비교 **916~930px**, 전시관 5건 **906~948px**으로 모두 1쪽입니다.

## 인용·연구 메모 데이터

- **인용 색인** `data/cite_index.json`(380KB) — 726건의 정본 제목·연대·유형·소장처·편·슬러그·원본 뷰어. 처음 「❝ 인용」을 누를 때만 내려받습니다.
- **연구 묶음** `data/research/EPxxx-yyy.json`(25편 단위 8개, 합계 1.9MB) — 문서마다 판독·원문·번역·해제·요약과 빈칸(□) 후보·신뢰도·규칙 근거·미해결 이유(운영 `mcp/lib/lacuna.js` v1.7.0과 같은 엔진). **필요한 묶음만** 내려받습니다.
- 생성 `node mcp/scripts/build_research_index.mjs` · 재현성 확인 `--check` · 계약 검사 `python3 tools/check_citation.py --url …`

## 메모

- `3d.html` · `deck.html` 은 **파일 하나로 완결**됩니다(폰트·three.js·이미지 모두 인라인, 외부 요청 0건). 내려받아 `file://` 로 열어도 그대로 동작합니다. `archive_tools_3d_presentation.html` 은 예전 주소 호환용 리다이렉트 스텁입니다.
- 이 폴더는 GitHub Pages(`main` 브랜치 루트)의 하위 경로로 배포됩니다. 루트 `index.html`(→ `examples/`)과 전시 갤러리는 건드리지 않았습니다.
- 수치(문서 726건 · 소장처 131/173곳 · 도구 13종 · 인용 763곳 · 빈칸 후보 373자리 · 미해결 이유 383자리)는 2026-12-04 실호출로 확인한 값입니다.
- 빈칸(□) 추정 규칙·스크립트는 `plugins/lacuna-inference/`(클로드 스킬 패키지)에 있고, 서버의 `curation_lacuna`와 같은 결과를 냅니다(748문서 808자리 대조 불일치 0).
- `3d.html` 의 모션 레이어는 오픈소스 `anime.js 4.5.0` · `ola 1.2.2` · `proton-engine 7.1.5`(모두 MIT)를 esbuild 로 인라인 번들한 것입니다. 빌드 원본은 저장소 밖 작업 폴더에서 관리하며, 배포본은 여전히 **파일 하나 · 외부 요청 0건**입니다.
- 운영 점검표 등 내부 운영 문서는 공개 저장소에 두지 않습니다.
