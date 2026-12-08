# NOTICE — 라이선스 범위와 제3자 고지

이 저장소는 세 가지가 섞여 있고 조건이 각각 다릅니다. `LICENSE` 파일에는 **MIT 전문만** 두었습니다(GitHub가 `MIT`로 인식하도록). 내용물 조건은 [LICENSE-CONTENT.md](LICENSE-CONTENT.md)에, 제3자 고지는 이 문서에 모았습니다.

## 1. 무엇이 어떤 조건인가

| 대상 | 조건 |
|---|---|
| **코드** — `plugins/`, `tools/`, 페이지를 만드는 스크립트, MCP 서버 | **MIT** ([LICENSE](LICENSE)) |
| **텍스트** — 판독(원문 전문) · 번역 · 해제 · 요약 · 이야기 · 캡션, 큐레이터 노트, 통합 분석 데이터(`analysis-data.json` · `analysis-episodes.csv` · `data.zip`), 홍보 문구 · 자막 글 | **CC BY 4.0** — https://creativecommons.org/licenses/by/4.0/deed.ko · 자세히는 [LICENSE-CONTENT.md](LICENSE-CONTENT.md) |
| **이미지** — 고문서 사진, 그 사진이 들어간 카드뉴스 · 전시 웹페이지 · 활동지 · 영상 | **이 저장소의 라이선스에 포함되지 않습니다.** 소장처 자료입니다(2절) |

출처 표기 예:

> 「고문서 한 장」 판독 · 번역 — Song Chang-gi, https://changgi.github.io/archive-tools/examples/ (CC BY 4.0) · 원문 이미지: 한국학중앙연구원 한국고문서자료관 소장 · 제공

## 2. 고문서 이미지 — 소장처 동의가 필요합니다

- 원본 사진은 **한국학중앙연구원 한국고문서자료관**이 소장·제공하는 자료입니다. 저장소에 실린 것은 **열람·전시 목적**이며, **재사용·재배포는 소장처의 동의**가 필요합니다(자료관 031-730-8873, 8876).
- 고문서 원문 자체(수백 년 전의 글)는 저작권 보호 기간이 지난 **공공 영역**입니다. CC BY 4.0은 이 저장소가 새로 만든 **판독 · 번역 · 해제 등**에 대한 조건입니다.
- 게재에 문제가 있는 자료는 **chgsong@naver.com**으로 알려 주시면 확인하는 대로 내립니다.

## 3. 저장소에 들어 있는 제3자 파일

| 파일 | 무엇 | 라이선스 |
|---|---|---|
| `examples/media/oldhangul-sans.woff2` · `plugins/aks-archive-harvester/skills/aks-archive-harvester/assets/oldhangul-sans.woff2` | 옛한글 표시용 웹폰트 — **Noto Sans CJK KR**(Adobe, © 2014–2021) 서브셋 | **SIL Open Font License 1.1** (폰트 메타데이터의 저작권·라이선스 고지 그대로) |

## 4. 실행·검사할 때 쓰는 외부 소프트웨어

저장소에 넣지 않고, 설치·실행 환경에서 각자의 라이선스를 따르는 것들입니다.

| 소프트웨어 | 쓰는 곳 | 라이선스 |
|---|---|---|
| Playwright · axe-core | 접근성 검사(`tools/check_a11y.js`) — 첫 실행 때 `npm i --no-save` | Apache-2.0 · MPL-2.0 |
| PyYAML · Pillow 등 검사 스크립트의 의존 패키지 | `tools/`, `scripts/` | 각 프로젝트 라이선스 |
| ffmpeg | 릴스·영상 생성(선택) | LGPL/GPL (배포판에 따름) |
| 한국고문서자료관 OpenAPI | 문서 메타데이터·이미지 조회 | 자료관 이용 조건 · 동시 접속 수 기본값을 올리지 않습니다 |

## 5. 인용·학술 이용

- 논문·보고서 인용은 [CITATION.cff](CITATION.cff)(GitHub 「Cite this repository」)를 쓰시면 됩니다.
- 릴리스마다 **Zenodo DOI**가 붙습니다(`.zenodo.json`이 제목·저자·이용 조건을 제공).
- 판독 · 번역 · 해제는 **이미지에 근거한 초안**입니다. □는 못 읽은 글자, (?)는 불확실한 글자입니다. 학술적으로 쓰실 때는 원본 이미지로 확인해 주세요.

## 6. 문의

**chgsong@naver.com**

---

### English summary

**Code** in this repository is **MIT** (`LICENSE` holds the plain MIT text so GitHub detects `MIT`). **Transcriptions, translations, notes and stories** are **CC BY 4.0** — see [LICENSE-CONTENT.md](LICENSE-CONTENT.md). **Document images are not covered**: they are held and provided by the Korean Studies Institute (한국학중앙연구원) Korean Classical Documents Archive, and reuse requires the holder's permission (자료관 031-730-8873, 8876). The bundled `oldhangul-sans.woff2` is a subset of **Noto Sans CJK KR** under the **SIL OFL 1.1**. Playwright, axe-core, ffmpeg and the archive's OpenAPI are used at build/test time and keep their own licenses. Readings are evidence-based drafts — □ marks an unreadable character, (?) an uncertain one. Contact: **chgsong@naver.com**.
