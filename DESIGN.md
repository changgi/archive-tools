# archive-tools — 디자인 규칙 (DESIGN.md)

> 화면의 색 · 글꼴 · 간격 · 컴포넌트를 이 문서의 토큰만으로 정한다. 상세 점검은 `design-md` 스킬을 쓴다.
> 최종 갱신: 2026-12-25

이 저장소의 화면은 세 갈래다 — ① 첫 화면 `index.html` · 발표 허브 `presentation/index.html`, ② 체험실 `presentation/studio.html` · 전시관 `exhibit.html` · 빈칸 탐색 `lacuna.html` · 하네스 `harness.html`, ③ 3D 전시관 `presentation/gallery-3d.html`. 모두 **어두운 먹 · 밤 배경 + 종이색 본문 + 금(황금) 강조**라는 한 가지 언어를 쓴다.

## 색 (Color)

| 역할 | 첫 화면 · 전시관 (`index.html` · `exhibit.html`) | 발표 · 체험실 (`presentation/*.html`) | 3D 전시관 (`gallery-3d.html`) |
|---|---|---|---|
| 배경 먹 | `--ink #16130f` | `--ink #07080B` · `--ink-2 #0C0E13` | `--ink #07070A` |
| 패널 | `--panel #221c14` · `--panel-2 #1c1710` | `--card #101319` | `--stone #17150F` |
| 본문 종이 | `--paper #efe6d4` · `--body #d9cdb5` | `--paper #F3EBDB` · `--paper-2 rgba(243,235,219,.74)` | `--paper #F1E7D3` |
| 흐린 글자 | `--dim #b6a98f` | `--muted rgba(243,235,219,.60)` | `--paper2 #DCCFB4` |
| 강조 금 | `--gold #c4964a` · `--gold-soft #d8b47a` | `--gold #E0B478` · `--gold-l #F4D8A6` · `--gold-d #A87C46` | `--gold #C9A45A` · `--gold2 #E4C183` |
| 선 | `--line #4a3e2c` | `--line #3d3324` | `--goldDim #6E5527` |
| 상태 | 주의 `.warn` #cbbda2 + 금 왼쪽 괘선 | `--jade #8ACDBB`(확인) · `--rust #D9815E`(경고) | — |

- 강조색은 **한 화면에 한 가지 일에만** 쓴다 — 링크 · 초점 · 주 버튼 · 「금」 라벨. 제목 속 강조는 `em`(금).
- 상태색(초록 `jade` · 주황 `rust`)은 판정(통과/실패 · 높음/낮음)에만 쓰고 장식에 쓰지 않는다.

## 글꼴 (Font)

- **제목** — `'Noto Serif KR', 'Batang', 'AppleMyungjo', serif` (600). `h1` 은 `clamp(31px, 5.4vw, 54px)` · `h2` 는 `clamp(21px, 2.7vw, 27px)`.
- **본문** — `'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif` · 16px · 줄 간격 1.75.
- **숫자 · 코드 · 태그** — `ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace` (11.5~13px · 자간 0.12em).
- 금 라벨(`.sub`, `.kick`)은 11.5~13px · 700 · 자간 0.16~0.26em.
- 긴 한국어 제목은 `word-break: keep-all` · `overflow-wrap: break-word`.

## 간격 (Spacing)

- 기준 단위는 **4px 배수** — 4 · 8 · 10 · 12 · 14 · 16 · 18 · 22 · 30 · 38.
- 좌우 여백 22px(본문 폭 `max-width: 1020px`), 섹션 사이 38px + 1px 괘선.
- 카드 안쪽 14~18px · 카드 사이 10~12px · 둥근 모서리 10px(작은 칩 999px)~14px(큰 패널).
- 터치 목표 **44px 이상**(버튼 46px · `summary` · footer 링크 44px).

## 컴포넌트 (Component)

- **버튼** `.btn` / `button` — 금 배경 `--gold` + 먹 글자 `#1c1408` · 46px 높이 · 10px 둥근 모서리. hover · focus 에서 금 밝은 `#dcae67`; 「ghost」 는 투명 + 금 글자 + `--line` 테두리.
- **카드** `.card` / `.stats li` — `--panel` 배경 + 1px `--line` + 12px 둥근 모서리. hover · focus 에서 테두리 `--gold` · 배경 `#2a2218`.
- **칩** `.chip` — 44px 높이 · 999px 둥근 모서리 · `aria-pressed="true"` 면 금 테두리 + `#2a2115` 배경.
- **증거 블록** `.proof` — 패널 머리(태그 · 상태) + 본문(판독 · 후보 3칸 · 근거 목록 · 경고 한 줄).
- **입력 · 선택** — 체험실 · 전시관의 `input` / `select` / `textarea` 는 `--ink-2` 배경 + 1px `--line` 테두리 + 44px 최소 높이를 쓴다(페이지 토큰 안에서 같은 규칙).
- **상태 표시** — 「미확정 참고용 가설」 · 「철회 기록」 · 「측정불가」 는 색만으로 구분하지 않고 문장으로 쓴다.

## 접근성 (Accessibility)

- 본문 대비 **4.5:1 이상** — `--body #d9cdb5` on `--ink #16130f` **11.8:1** · `--dim #b6a98f` **8.0:1** · 금 링크 `--gold-soft #d8b47a` **9.5:1** · `--paper #F3EBDB` on `--ink #07080B` **16.9:1** · 버튼 글자 `#1c1408` on `--gold #c4964a` **6.8:1**.
- 키보드 초점은 `:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px }` 로 항상 보인다.
- `prefers-reduced-motion: reduce` 에서 애니메이션 · 전환 · 부드러운 스크롤을 끈다.
- 이미지에는 대체 텍스트, 장식 SVG 에는 `aria-hidden="true"`, 본문만 읽는 기기는 `.sr` 클래스.
- 목표 — `tools/check_a11y.js`(axe-core · WCAG 2 A·AA) 심각 **0** (`a11y` CI 잡) · 390px 폭 가로 넘침 **0px** · 콘솔 오류 **0**.
