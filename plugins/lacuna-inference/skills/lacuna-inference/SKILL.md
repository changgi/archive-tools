---
name: lacuna-inference
description: This skill should be used when old Korean documents (고문서) have damaged, illegible or blank spots marked □ (or ▢) and the user wants evidence-based guesses for them — "빈칸 채워줘", "□ 추정", "훼손된 글자 유추", "판독 보완", "이 글자 뭐였을까", "빈칸 후보 뽑아줘", "lacuna", "결손 글자", "판독이 안 된 글자". It collects candidates from idioms and document formulas, dates/sexagenary/office/quantity patterns, classical citations, cross-document phrase matching in the same corpus, and the original image, and returns them as a separate hypothesis layer with evidence type, confidence, source documents and a "not confirmed" warning. It never overwrites the source □.
---

# 고문서 빈칸(□) 추정 — 근거 기반 후보 내기

훼손·마모·먹 번짐으로 읽지 못한 글자(`□`)에 대해, **원문은 그대로 두고** 근거와 함께
후보를 내는 스킬이다. 결과는 언제나 `추정(가설)`이며 확정이 아니다.

## 이 스킬이 하는 일 / 하지 않는 일

| 한다 | 하지 않는다 |
|---|---|
| 빈칸 위치·앞뒤 문맥·줄 번호를 뽑는다 | 원문 `□`를 지우거나 추정 글자로 덮어쓴다 |
| ①~⑤ 근거로 후보를 모아 신뢰도와 함께 낸다 | 이미지를 보고 필획을 판독한다(사람이 한다) |
| 코퍼스 안 다른 문서의 실제 구절을 출처와 함께 보여 준다 | 코퍼스에 없는 문헌을 상상해 인용한다 |
| JSON(기계용)과 Markdown(사람용) 보고서를 만든다 | `curation.json`이나 원문 파일을 고친다 |

## 절대 규칙

1. **원문 불변.** `original`·`read`의 `□`는 손대지 않는다. 스크립트에 되쓰기 옵션은 없다.
2. **항상 경고와 함께.** 결과에는 `미확정 참고용` 경고, 근거 유형, 신뢰도가 붙는다. 이 셋을 떼고 글자만 옮겨 적지 않는다.
3. **신뢰도 `높음`도 확정이 아니다.** 전시·간행·연구 인용 전에는 ⑤ 원문 이미지 대조와 사람 검토가 필요하다.
4. **모르면 비워 둔다.** 근거가 없으면 "자동 후보 없음"으로 남긴다. 그럴듯한 글자를 지어내지 않는다.
5. **해제·번역에 반영할 때는 표시를 남긴다.** `[추정]`, 검토자, 날짜를 기록한다.

## 아홉 가지 근거

| # | 근거 | 무엇을 보나 | 스크립트가 하는 일 |
|---|---|---|---|
| ① | 관용구·서간 투식 | 伏惟·伏承·謹拜·右謹言·拋樑東… 같은 정형구 | `patterns.md`의 `evidence_type: idiom` 규칙 |
| ② | 날짜·간지·관직·수량·대칭 | 연호(康熙·光武), 일자(初□日), 육조(□曹), 단위(□束), 60갑자, 관제(承政院·司憲府), 같은 문서의 병렬 줄 | `structural` 규칙 + 병렬 줄 비교 |
| ③ | 경전·고전 인용 | 中庸·論語·大學·千字文 등 인용문 안의 글자 | `patterns.md`의 `citations`·경전 규칙과 대조 |
| ④ | 코퍼스 교차 검색 | 같은 코퍼스 다른 문서에서 앞뒤 문맥이 일치하는 구절 | 2-gram 색인으로 전체 문서 검색 |
| ⑤ | 원문 이미지 잔존 필획 | 日/曰, 己/已/巳처럼 필획 하나로 갈리는 글자 | 이미지·IIIF 캔버스 주소를 함께 출력 |
| ⑥ | 잔획·부수 단서 | 흐릿하게 남은 부수·변방(氵·亻·訁·辶·艹)과 총획(10획) | `references/radicals.json`(Unihan 부수·총획 20,990자)로 후보를 재정렬 |
| ⑦ | 문서 내부 대조 | 같은 문서의 판독문이 그 자리를 적었는지 · 국역이 같은 날짜를 숫자로 풀었는지 · 연호 원년+문서 연도로 연수를 셀 수 있는지 · 빈칸 뒤에 전사자가 적어 둔 괄호 읽기 `(三)` | 같은 문서의 `read`·`translation`·`year`를 날짜틀과 맞춰 보고, 근거끼리 어긋나면 비운다 |
| ⑧ | 동일 편·문서 교차 | 빈칸을 품은 한자 덩어리 전체가 같은 문서 다른 곳(⑧-c)·같은 편 다른 문서 2건 이상(⑧-a)·편 해제(⑧-b)에 글자 그대로 있는지 | 문서 전체 필드와 편 메타데이터의 한자 용어 색인을 만들어 대조한다. 수량·날짜 글자와, 서식만 같고 상전·사람이 다른 문서는 쓰지 않는다 |
| ⑩ | 국역·해제 대조 | 문서의 국역·해제가 그 자리를 어떤 말로 옮겼는지("경계로 삼", "도져", "양식이 떨어") | 규칙에 적어 둔 `ko_contains` 문구가 그 문서에 있을 때만 한자 정형(爲·復·絶 …)을 후보로 낸다. 국역이 `…`로 비면 내지 않는다 |

①~④·⑥·⑦·⑧·⑩은 기계가 하고, ⑤는 사람이 한다. ⑤를 하지 않은 결과는 절대 `확정`으로 쓰지 않는다.
후보를 내지 않은 자리에는 **⑨ 이유**가 붙는다 — `hangul`(초서·한글) · `name`(인명·지명) · `form`(수량·서식) · `damage`(훼손 과다) · `anchor`(앵커 없음) · `sparse`(근거 부족). 이유는 후보를 만들지 않고, 사람이 이미지 한 장으로 볼 자리와 기계가 넘길 자리를 가른다.
⑥은 **후보를 좁히는 보조 근거**다 — 단서에 맞는 후보가 없으면 끼워 맞추지 않고 `clue_mismatch: true`와 경고를 낸다.

## 빠른 시작

스킬 폴더를 기준으로 실행한다.

```bash
# 1) 설치·동작 확인 (외부 라이브러리 없음, python3만)
python3 scripts/lacuna_infer.py --selftest

# 2) 전체 코퍼스 분석 → out/lacuna_results.json, out/lacuna_report.md
python3 scripts/lacuna_infer.py --curation /path/to/curation.json --out out

# 3) 문서 하나만
python3 scripts/lacuna_infer.py --curation curation.json --doc 'EP.02#2'

# 4) 회차 하나만
python3 scripts/lacuna_infer.py --curation curation.json --ep EP.136

# 5) 문장 하나만 (문서 없이)
python3 scripts/lacuna_infer.py --text "陰曆八月二十□行 景孝殿忌辰祭"

# 6) 문장 하나 — 코퍼스 교차(④)까지 근거로 쓰려면 기준 코퍼스를 함께
python3 scripts/lacuna_infer.py --text "兼□□使爲差定事" --doc-type 전령 \
    --ref-curation /path/to/mcp/data/curation.json

# 7) 잔획·부수 단서(⑥) — 흐릿하게 보이는 부수·이름·총획으로 후보를 좁힌다
python3 scripts/lacuna_infer.py --text "崇禎紀元後四乙卯三月□日" --partial-clue "1획"
python3 scripts/lacuna_infer.py --curation curation.json --doc 'EP.02#2' --partial-clue "日"
```

주요 옵션: `--text`(임의 텍스트, 2,000자까지) · `--doc-type`(그 텍스트의 문서 유형) · `--ref-curation`(임의 텍스트의 교차 검색 기준 코퍼스),
`--partial-clue`/`--clue`(잔획·부수 단서 — `氵`·`삼수변`·`10획`·`氵 10획`), `--partial-clue`는 문서·임의 텍스트 양쪽에 쓸 수 있고, 맞는 후보를 앞에 놓으며, 맞는 후보가 없으면 끼워 맞추지 않는다,
`--field original|read|both`(기본 original), `--md-limit N`(대표 사례 수),
`--md-all`(전체 빈칸 표 포함), `--json-only`, `--no-timestamp`(재현 비교), `--list-rules`.

## 작업 순서 (에이전트가 지킬 것)

1. **무엇을 채울지 확인한다.** 사용자가 특정 문서·회차를 말했으면 `--doc`/`--ep`로 좁힌다. 코퍼스 전체 점검이면 전체 실행.
2. **스크립트를 먼저 돌린다.** 감으로 답하지 않는다. 결과 JSON이 근거의 출처다.
3. **상위 후보를 읽는다.** 각 후보의 `rules`(규칙 id·설명), `corpus`(출처 문서·구절), `wildcard`, `citations`를 확인한다.
4. **⑤ 이미지를 확인한다.** `image.canvas`(IIIF) 또는 `image.viewer`(한국고문서자료관)를 열어 `line`·`col`·앞뒤 글자로 자리를 찾고 필획을 본다. 이미지에서 확인되면 그 사실을 적고 신뢰도를 올린다.
5. **답을 쓸 때 형식을 지킨다.**
   ```
   EP.02#2 陰曆八月二十□行 → 日 (추정, 신뢰도 높음)
   근거: ② …日行은 '그날 거행'의 정형 / 해제: 명성황후 기일 음력 8월 20일
   확인: 원문 이미지 …/02.jpg — 미확정 참고용
   ```
6. **원문 파일은 건드리지 않는다.** 사용자가 반영을 원하면 `curation.json`이 아니라 별도 검토 시트·메모에 적고, 반영은 사람이 검토한 뒤 한다.
7. **새 규칙이 필요하면** `references/patterns.md`의 표와 `RULES-JSON` 블록을 함께 고치고 `--selftest`로 확인한다.

## 결과 읽기

`lacuna_results.json`

```json
{
  "summary": {"boxes": 892, "lacunae": 619, "with_candidate": 315,
              "confidence": {"높음": 5, "중간": 10, "낮음": 300, "없음": 304}},
  "documents": {"EP.02#2": {"title": "...", "type": "차첩", "year": 1901, "note": "...", "iiif": "..."}},
  "items": [
    {"doc": "EP.02#2", "line": 1, "col": 7, "run": 1,
     "snippet": "陰曆八月二十⟦□⟧行",
     "candidates": [
       {"text": "日", "confidence": "높음", "score": 0.62,
        "rules": [{"id": "day-haeng", "basis": "…日行은 '그날 거행'의 정형"}],
        "corpus": [], "citations": [], "wildcard": [], "parallel": []}
     ],
     "warnings": ["미확정 참고용 — …"],
     "image": {"viewer": "https://archive.aks.ac.kr/...", "canvas": ".../canvas/2", "image": ".../02.jpg"}}
  ]
}
```

- `run` = 연속 `□` 길이, `⟦□⟧` = 문제의 빈칸 표시.
- `confidence`: `높음`(정형+코퍼스 등 2개 이상 근거) / `중간`(폐쇄집합 또는 코퍼스 1건) / `낮음`(한쪽 문맥만, 보조) / `없음`.
- `legend: true` 는 문서 본문이 아니라 `(…□·(?)는 확인 필요)` 같은 **해설 문구 속 기호**다. 추정 대상이 아니다.

## 코퍼스 교차 검색이 하는 일

빈칸 앞뒀 문맥을 긴 것부터 줄여 가며(최대 10자) 다른 문서에서 같은 구절을 찾고,
그 사이 글자를 후보로 낸다. 예: `乾隆四十九年十二月二十□日` → 코퍼스의
`嘉慶三年十二月二十一日`에서 `一`을 찾아 `EP.23#3`·`EP.65#2`를 출처로 단다.
양쪽 문맥이 모두 맞는 구절이 없으면 한쪽(3자 이상)만 맞는 보조 후보(`wildcard`)를 낸다.
같은 문서 안에서 길이·글자가 거의 같은 다른 줄이 있으면 병렬 근거(`parallel`)로 쓴다.

## 새 규칙 추가하기

`references/patterns.md`의 7장 `RULES-JSON` 블록에 규칙을 넣는다.

```json
{"id": "my-rule", "slot": "관직", "evidence_type": "structural",
 "left": "贈$", "right": "^大夫", "run": [1, 1],
 "candidates": ["通政", "嘉善"], "strength": "low",
 "basis": "추증 관직의 정형 등급"}
```

- `left`: 빈칸 앞 문맥에 대한 정규식(끝 고정), `right`: 뒤 문맥(앞 고정), `right_contains`: 뒤 8자 안 필수 문자열.
- `candidates_by_left`/`candidates_by_right`: 앞·뒤 글자에 따라 후보가 달라질 때.
- `strength`: `high`(정형 하나로 거의 확정) / `medium`(폐쇄집합) / `low`(넓은 집합).
- 문서 상단의 사람용 표도 같이 고친다. 둘은 같은 내용이어야 한다.
- 고친 뒤 `python3 scripts/lacuna_infer.py --selftest`와 `--list-rules`로 확인한다.

## 이미지 대조 절차 (⑤)

1. `image.canvas`를 열거나 `viewer`에서 문서를 찾는다.
2. `line`(줄)과 `col`(글자 위치), `snippet`의 앞뒤 글자로 빈칸 자리를 잡는다.
3. 남은 필획의 방향·점·가로획을 본다. 日/曰, 己/已/巳, 未/末, 士/土, 天/夭, 大/太, 白/百은 한 획으로 갈린다.
4. 후보와 맞으면 "이미지에서 확인" 기록. 안 맞으면 후보를 버린다. 안 보이면 `미판독`으로 남긴다.

## 검증

```bash
python3 scripts/lacuna_infer.py --selftest          # 내장 픽스처·단서 검사 57개
python3 scripts/lacuna_infer.py --curation c.json --out a --no-timestamp
python3 scripts/lacuna_infer.py --curation c.json --out b --no-timestamp
diff a/lacuna_results.json b/lacuna_results.json    # 같아야 한다(결정적)
```

실측(2026-12-04, archive-tools `curation.json` 748건 · v1.7.0): 문서 179건, 본문 빈칸 1,059자/756자리(original+read),
자동 후보 373자리(49%), 높음 15 · 중간 31 · 낮음 327, 범례 기호 52자리. 규칙 86종·전거 13종. 후보 없는 383자리의 이유 — 훼손 과다 116 · 근거 부족 112 · 인명·지명 84 · 초서·한글 63 · 수량·서식 5 · 앵커 없음 3.
문서 단위(「코퍼스 빈칸 탐색」 카드 기준 179건)로는 높음 10 · 중간 19 · 낮음 109 · 후보 없음 41 — 후보 없음은 v1.3.0의 59건에서 46건, v1.5.0에서 45건, v1.7.0에서 41건으로 줄었고, v1.4.0은 ⑦로 18자리, v1.5.0은 ⑧로 4자리, v1.7.0은 ⑩으로 10자리의 후보를 더했다(초서·한글 편지·인명·가림은 근거가 없어 그대로 비워 둔다).
⑥ 잔획·부수 단서는 부수 사전 20,990자(단서 122종)로 후보를 재정렬하고, 맞는 후보가 없으면 불일치로 남긴다.
요약은 `references/corpus-results.md`, 전체 표는 로컬 `out/lacuna_report.md`.

## 알려진 한계

- 코퍼스가 작으면(수십 건) ④ 교차 검색이 거의 걸리지 않는다. 그때는 ①·②와 ⑤가 주력이다.
- 초서·흘림이 심한 언간은 문맥 자체가 `(?)`투성이여서 후보가 잘 안 잡힌다. 정상이다.
- 전거(③)는 `patterns.md`에 실린 구절만 본다. 사전에 없으면 사람이 원전을 찾아 대조한다.
- 연호 연수(`康熙□年`)는 후보가 18개까지 나온다. 문서의 다른 날짜·연도로 범위를 좁힌 뒤 판단한다.
- 같은 문서의 다른 필드(`read`↔`original`)가 서로 다른 글자를 보일 수 있다. 그 경우 어느 쪽이 원본에 가까운지 사람이 정한다.

## 파일 구조

```
lacuna-inference/
├── SKILL.md                 이 문서
├── README.md                설치·검증 안내 (Claude Code 플러그인으로 넣는 법)
├── references/patterns.md   규칙 표 + 전거 표 + RULES-JSON (스크립트가 읽는다)
├── references/radicals.json 부수·총획 표 20,990자 + 단서 122종 (⑥ 잔획·부수 단서)
├── scripts/lacuna_infer.py  결정적 분석 스크립트 (표준 python3, 외부 의존성 없음)
└── references/corpus-results.md   실측 요약(대용량 out/ 은 저장소에 넣지 않는다)
```

`archive-tools` 저장소에 넣을 때는 `plugins/<이름>/skills/lacuna-inference/` 아래에 두고,
`plugins/<이름>/.claude-plugin/plugin.json`에 이름·설명을 적는다(README 참고).
