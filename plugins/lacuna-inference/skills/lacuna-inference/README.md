# lacuna-inference — 고문서 빈칸(□) 추정 스킬

한국고문서자료관(archive.aks.ac.kr) 고문서의 훼손 빈칸 `□`에 대해, **원문은 그대로 두고**
근거·신뢰도·출처를 붙인 추정 후보를 내는 Claude 스킬 + 결정적 파이썬 스크립트다.

- 스킬 본문: [`SKILL.md`](SKILL.md)
- 패턴 사전: [`references/patterns.md`](references/patterns.md) (사람용 표 + 스크립트가 읽는 `RULES-JSON`)
- 스크립트: [`scripts/lacuna_infer.py`](scripts/lacuna_infer.py) — 표준 python3만 쓴다(외부 패키지 없음)
- 실측 요약: [`references/corpus-results.md`](references/corpus-results.md) — 748건 실행 결과(892자/619자리, 후보 315)
- 실행 결과(`out/lacuna_report.md` · `lacuna_results.json`)는 1.4MB라 저장소에 넣지 않습니다 — 아래 명령으로 다시 만듭니다.

## 요구 사항

- Python 3.9 이상 (표준 라이브러리만 사용)
- 입력: `archive-tools-mcp` 형식의 `curation.json` — `docs[]`에 `ep`·`o`·`title`·`type`·`year`·`read`·`original`·`viewer`·`img`, `episodes[]`에 `iiif`

## 바로 실행

```bash
cd lacuna-inference

# 1) 자체 점검 (코퍼스 없이 동작)
python3 scripts/lacuna_infer.py --selftest

# 2) 전체 분석
python3 scripts/lacuna_infer.py \
  --curation /path/to/mcp/data/curation.json \
  --out out --md-all
```

출력:

```
문서 186/748건, 빈칸 892자(619자리), 후보 315자리 (높음 5, 중간 10, 낮음 300)
→ out/lacuna_results.json
→ out/lacuna_report.md
```

## 문서 하나만 / 문장 하나만

```bash
python3 scripts/lacuna_infer.py --curation curation.json --doc 'EP.02#2'
python3 scripts/lacuna_infer.py --text "陰曆八月二十□行 景孝殿忌辰祭"
```

`--text`는 문서 메타데이터 없이 규칙·코퍼스 없이(코퍼스가 없으므로 ①·②만) 후보를 낸다.
코퍼스 교차(④)까지 보려면 `--curation`을 함께 주고 `--doc`으로 좁힌다.

## 실행 옵션

| 옵션 | 기본 | 설명 |
|---|---|---|
| `--curation PATH` | — | curation.json 경로 |
| `--text STR` | — | 한 줄 텍스트 직접 분석 |
| `--doc KEY` | 전체 | 문서 하나 (`EP.02#2`, 회차 없는 옛 문서는 폴더 이름(`dongchundang-marriage#5`)) |
| `--ep EP` | 전체 | 회차 하나 (`EP.136`) |
| `--field` | `original` | `original` / `read` / `both` |
| `--boxes` | `□▢` | 빈칸으로 볼 문자 집합 |
| `--max-gap` | `3` | 코퍼스 교차 시 빈칸 최대 글자 수 |
| `--out DIR` | `out` | 결과 폴더 |
| `--md-limit N` | `14` | Markdown 대표 사례 수 |
| `--md-all` | 꺼짐 | 전체 빈칸 표 포함 |
| `--limit N` | 0(전체) | 앞에서 N자리만 (빠른 확인) |
| `--json-only` | 꺼짐 | JSON만 쓴다 |
| `--patterns PATH` | `references/patterns.md` | 패턴 사전 교체 |
| `--no-timestamp` | 꺼짐 | 생성 시각 제외(재현 비교) |
| `--list-rules` | — | 적용 중인 규칙 표를 출력 |
| `--selftest` | — | 내장 픽스처로 자체 검사 |

## 검증

- `--selftest`: 규칙·전거 로드, 빈칸 추출, `二十□行`→日, `伏□`→惟, `□曹`→육조, 원문 불변, 결정적 출력, 사전 재파싱 등 12개 항목
- 결정성: `--no-timestamp`로 두 번 돌린 JSON이 바이트 단위로 같아야 한다.
- 실측 결과 요약은 [`references/corpus-results.md`](references/corpus-results.md)에 있고, 전체 보고서는 로컬 `out/lacuna_report.md`에 생성된다.

## Claude Code 플러그인으로 넣기

`archive-tools` 저장소는 `plugins/<이름>/skills/<이름>/` 구조를 쓴다. 이 폴더를 그대로 옮기면 된다.

```bash
mkdir -p plugins/lacuna-inference/skills
cp -r lacuna-inference plugins/lacuna-inference/skills/lacuna-inference
cat > plugins/lacuna-inference/.claude-plugin/plugin.json <<'JSON'
{
  "name": "lacuna-inference",
  "version": "1.0.0",
  "description": "고문서 훼손 빈칸(□) 근거 기반 추정 — 관용구·날짜·관직·전거·코퍼스 교차·원문 이미지",
  "author": {"name": "Song Chang-gi", "email": "chgsong@naver.com", "url": "https://github.com/changgi"},
  "keywords": ["고문서", "판독", "빈칸", "lacuna", "archive"]
}
JSON
```

설치 확인:

```bash
python3 plugins/lacuna-inference/skills/lacuna-inference/scripts/lacuna_infer.py --selftest
```

## 설계 메모

- **원문 불변**: 스크립트는 읽기 전용이다. `curation.json`을 쓰는 코드 경로가 없다.
- **결정적**: 무작위·시간 의존 요소가 없다(`--no-timestamp`). 같은 입력 → 같은 출력.
- **사전 단일 출처**: 규칙은 `references/patterns.md`의 `RULES-JSON` 블록 하나에만 있다. 사람용 표와 같은 내용을 유지한다.
- **정직한 신뢰도**: 정형 하나만으로는 `높음`을 넘기 어렵고, 코퍼스 1건은 `중간`, 한쪽 문맥만 맞으면 `낮음`이다.
- **범례 기호 분리**: `(…□·(?)는 확인 필요)` 같은 해설 문구 속 `□`는 문서 글자가 아니므로 `legend: true`로 따로 센다.
