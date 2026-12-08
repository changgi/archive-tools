# 함께 고치기 · 기여하기

이 저장소의 판독 · 번역 · 해제는 **이미지에 근거한 초안**입니다. 완성품이 아니라 함께 고쳐 가는 기록입니다.

## 판독 · 번역이 틀린 곳을 봤다면

| 어디서 | 어떻게 |
|---|---|
| 갤러리 「원문 읽기」 · 전시 웹페이지 | 문서마다 있는 **「판독 고침 제보 ↗」** 를 누르면 문서명 · 자료 ID · 원본 링크가 채워진 이슈가 열립니다 |
| GitHub | [이슈 → 판독 고침 제보](../../issues/new/choose) 양식 |
| 메일 | chgsong@naver.com |

근거(원본 사진의 몇째 줄, 참고 자료)를 함께 적어 주시면 바로 확인합니다.

## 제보를 반영하는 방법(관리자)

```bash
S=plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts
python3 $S/studio.py fix --work W --theme T --issue 12 --repo changgi/archive-tools        # 제보 읽기
python3 $S/studio.py fix --work W --theme T --n 3 --field 번역 --replace-part "初八日" --text "初九日" --note "제보 #12 · 셋째 줄"   # 미리 보기
python3 $S/studio.py fix … --apply                                                          # 반영 → corrections.csv
python3 $S/studio.py mediate --work W --theme T --url <전시 주소> --issues https://github.com/changgi/archive-tools
```

원본 사진에서 그 줄을 확인한 뒤 반영합니다. 고친 기록(날짜 · 이전 · 이후 · 근거 · 제보)은 `corrections.csv`에 쌓이고 전시 웹페이지 「함께 고친 곳」에 나옵니다. 이슈에는 반영한 버전을 답글로 남기고 닫습니다.

## 원본과 대조했다면(검토)

예시 사이트 「검토 현황」(review.html) 아래 **검토 기록하기**에서 원본 사진과 판독 · 번역을 직접 대조한 문서에 표시하고 이름을 적은 뒤 `reviews.csv`를 내려받습니다(표시는 그 브라우저에만 남습니다). 관리자는:

```bash
python3 $S/studio.py review --from reviews.csv --in examples --dry-run   # 어디에 반영될지
python3 $S/studio.py review --from reviews.csv --in examples             # 검토 칸에 「이름 날짜」
```

GitHub 이슈에 `reviews.csv`를 붙여 보내 주셔도 됩니다. 검토는 사람이 원본과 대조한 것만 — 자동 확인(날짜 맞춤 등)은 검토가 아닙니다.

## 도구(코드)를 고치려면

1. `python3 $S/selftest.py` — 인터넷 없이 전 과정 시험(영상까지: `--video`)
2. `python3 tools/check_links.py --all` — 예시 사이트 깨진 링크
   그리고 `python3 $S/studio.py audit --in examples --exclude tutorial --fail-on date,quote` — 예시 판독의 날짜 어긋남 · 인용 불일치(CI도 같은 검사)
   그리고 `node tools/check_a11y.js` — 예시 사이트 접근성(axe-core, 심각 0이어야 함 · 처음 한 번 `npm i --no-save playwright axe-core && npx playwright install chromium`)
   그리고 `python3 -m pyflakes plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts tools` — 정의 안 된 이름 · 쓰지 않는 import
3. 바꾼 내용을 `CHANGELOG.md`에, 쓰는 법이 바뀌면 `SKILL.md` · README에. 버전은 세 곳(plugin.json · marketplace.json 두 곳)과 CHANGELOG 맨 위를 함께 — `python3 tools/check_version.py`
4. `python3 tools/build_dist.py` — 배포 파일(`dist/`)을 다시 만듦. 같은 소스면 같은 바이트가 나옵니다(`--check`로 확인)
5. 파이썬 3.10에서도 돌아야 합니다 — f-string 안에 같은 따옴표를 겹쳐 쓰거나 `\`를 넣지 않기(3.12부터만 됨)
6. 파일은 늘 UTF-8로 읽고 씁니다(`encoding='utf-8'`) — 한국어 Windows 기본 인코딩(cp949)에서도 돌아야 합니다
7. 한국고문서자료관 서버 동시 접속 수(기본값)를 올리지 않습니다

푸시하면 GitHub Actions가 Windows · macOS · Linux에서 selftest와 링크 · 버전 · dist · 판독(날짜 · 인용) · 접근성 검사를 돌립니다(`.github/workflows/selftest.yml`).

## 릴리스

`v1.7.2`처럼 버전과 같은 태그를 올리면(`git tag v1.7.2 && git push origin v1.7.2`) `.github/workflows/release.yml`이 버전을 확인하고 배포 파일을 만들어, CHANGELOG의 그 버전 기록과 함께 GitHub 릴리스로 올립니다.

**DOI(학술 인용 번호)**: zenodo.org에 GitHub로 로그인 → GitHub 메뉴에서 `changgi/archive-tools`를 켜 두면, 릴리스마다 Zenodo가 사본을 보관하고 DOI를 붙입니다. 제목 · 저자 · 설명 · 이용 조건은 `.zenodo.json`에서 가져갑니다(버전을 올릴 때 `CITATION.cff`의 `version` · `date-released`도 함께).

## 지켜 주세요

- 이미지 재사용 · 재배포는 소장처 동의가 필요합니다(한국고문서자료관 031-730-8873, 8876). 출처: "한국학중앙연구원 한국고문서자료관 소장·제공 · 소장처"
- 민감한 기록(기근 · 노비 · 자매 · 형벌)은 존엄을 먼저, 근대 명부의 실명 등 개인정보에 배려
- 추정은 추정이라고, 못 읽은 글자는 □, 불확실한 글자는 (?)로

코드는 MIT 라이선스(LICENSE), 판독 · 번역 · 해제 등 텍스트는 CC BY 4.0, 이미지는 소장처 동의가 필요합니다 — [LICENSE-CONTENT.md](LICENSE-CONTENT.md). 보내 주신 고침 · 기여도 같은 조건으로 공개됩니다.

## 처음 오셨다면 — 3분 요약

| 하고 싶은 일 | 어디로 |
|---|---|
| 판독·번역이 틀린 곳 알리기 | 「판독 고침 제보 ↗」(문서마다) 또는 [이슈](../../issues/new/choose) |
| 원본과 대조한 검토 남기기 | 「검토 현황」에서 표시 → `reviews.csv`를 이슈에 첨부 |
| 코드·도구 고치기 | 아래 「코드 기여 절차」 → PR |
| 보안 문제 | 공개 이슈 대신 [SECURITY.md](SECURITY.md) |
| 이용 조건·인용 | [LICENSE-CONTENT.md](LICENSE-CONTENT.md) · [NOTICE.md](NOTICE.md) |

## 코드 기여 절차

```bash
git clone https://github.com/changgi/archive-tools.git
cd archive-tools
S=plugins/aks-archive-harvester/skills/aks-archive-harvester/scripts

python3 $S/selftest.py                 # 인터넷 없이 전 과정 시험 (--video: 영상까지)
python3 tools/check_links.py --all     # 예시 사이트 깨진 링크
python3 tools/check_version.py         # 버전 세 곳 일치
node tools/check_a11y.js               # 접근성 (처음 한 번 npm i --no-save playwright axe-core && npx playwright install chromium)
```

1. `main`에서 브랜치를 땁니다(`fix/reading-ep12`, `feat/studio-export` 등).
2. 고치고 위 검사를 돌립니다. 판독·번역을 고쳤다면 `studio.py audit --in examples --exclude tutorial --fail-on date,quote`도 함께.
3. 커밋 메시지는 `fix(reading): EP.12 셋째 줄 번역`, `docs(contributing): …`처럼 **종류(범위): 무엇을**로 씁니다.
4. PR 본문에 ① 무엇을 ② 왜(제보 번호·근거) ③ 어떻게 확인했는지(검사 결과)를 적습니다. CI(Windows·macOS·Linux)가 초록이어야 합칩니다.
5. 판독을 고칠 때는 **원본 사진에서 그 줄을 확인**한 근거를 함께 적어 주세요. 추정은 추정이라고 밝힙니다.

고치기 전에 저장소 구조를 먼저 보고 싶다면: `plugins/aks-archive-harvester/skills/aks-archive-harvester/SKILL.md`(도구 사용법), `examples/`(예시 사이트), `tools/`(검사 스크립트), `dist/`(배포본 — 직접 고치지 말고 `tools/build_dist.py`로 다시 만듭니다).

## English summary

`archive-tools` is an MCP server and toolchain for reading Korean classical documents (*고문서*): 200 episodes, 726 documents from 131 holding institutions (1403–2000). Two ways to contribute — **report a misreading or mistranslation** (the 「판독 고침 제보 ↗」 link on any document, or an issue; please cite the line on the original image), and **improve the code** (clone, run `python3 $S/selftest.py`, `tools/check_links.py --all`, `tools/check_version.py`, open a pull request with what/why/how-verified; CI runs on Windows, macOS and Linux). Code is **MIT**; the transcriptions, translations and notes are **CC BY 4.0**; document images remain with their holding institutions and need permission for reuse — see [LICENSE-CONTENT.md](LICENSE-CONTENT.md) and [NOTICE.md](NOTICE.md). Security reports: [SECURITY.md](SECURITY.md). Contact: **chgsong@naver.com**.
