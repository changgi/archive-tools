---
name: curation-harness
description: archive-tools 고문서 MCP의 13개 도구를 '탐색 → 근거 수집 → 3라운드 교차 반론 → 검증 게이트 → 확정' 흐름으로 엮어 쓰는 하네스. 빈칸(□) 판독 재검증, 전 기능 커버리지 점검, 교사용 큐레이션 보강에 쓴다.
---

# curation-harness — 고문서 MCP 전 기능 하네스

`archive-tools` MCP는 고문서 726건·전시 203편을 읽기 전용으로 제공하는 서버다. 이 하네스는
도구를 하나씩 부르는 데서 끝내지 않고, **한 사료를 다섯 단계로 추론**하도록 호출 순서·프롬프트·
검증 규칙을 고정한다. 사람이 쓰든 에이전트가 쓰든 같은 순서로 같은 근거가 쌓이게 하는 것이 목적이다.

## 도구 13종과 하네스에서의 자리

| 도구 | 하는 일 | 하네스 단계 |
| --- | --- | --- |
| `curation_search` | 낱말·한자·인물·유형·연도로 문서 찾기(첫 관문) | 1 탐색 · 2 근거 · 3 반론 |
| `curation_item` | 문서 한 건의 판독·원문·번역·해제·이야기·링크 | 2 근거(원문 문맥) |
| `curation_episode` | 한 편의 구성·기획 의도·같은 편 문서 목록 | 2 근거(같은 편) · 3 반론 |
| `curation_people` | 인물 258명 — 그 사람이 적힌 문서·편 | 3 반론(인물 교차) |
| `curation_timeline` | 연도 범위 시간순 보기 | 3 반론(시대 교차) |
| `curation_quotes` | 원문 인용 763곳(현대어+원문) | 3 반론(정형 용례) |
| `doc_type` | 고문서 유형 사전(고신·교지·호구단자·분재기…) | 1 탐색 · 4 검증(서식 정형) |
| `curation_lacuna` | 빈칸 □ 추정 후보(근거·신뢰도·이미지) | 2 근거 · 4 검증(엔진 대조) |
| `curation_stats` | 규모·분포·데이터 지문 | 0 커버리지 · 5 보고 |
| `aks_catalog` | 한국고문서자료관 소장처 173곳 | 5 원본 대조(공개 MCP 전용) |
| `aks_find` | 소장처 이름으로 자료관 찾기 | 5 원본 대조(공개 MCP 전용) |
| `aks_manifest` | 소장처 문서 목록·뷰어 링크 실시간 조회 | 5 원본 대조(공개 MCP 전용) |
| `health` | 버전·도구·데이터 지문·자료관 접속 | 0 커버리지 · 4 게이트 |

> 플랫폼 내 MCP(`v1.2.0`)는 외부 전송이 없는 **정적 10도구**(`aks_*` 제외)만 싣는다.
> `aks_*` 3종은 공개 MCP(`https://archive-tools.archives.ai.kr/api/mcp`)에서 그대로 쓸 수 있고,
> 이 하네스의 커버리지 게이트는 두 표면을 합쳐 **13/13**을 확인한다.

## 다섯 단계

0. **커버리지 게이트** — `scripts/verify_coverage.py`로 13도구를 각 1회 이상 실제 호출해
   `out/coverage.json`에 이름·입력·응답 머리·지연·성공 여부를 남긴다. 하나라도 실패하면
   이후 단계의 결과는 '검증 불가'로 표시한다.
1. **탐색** — `curation_search`·`doc_type`·`curation_stats`로 사료와 유형, 코퍼스 규모를 먼저 잡는다.
2. **근거 수집** — 대상 문서의 `curation_item`(원문·판독·해제)과 `curation_lacuna`(자리별 후보·신뢰도)를
   받아 자리 목록을 만든다. 같은 편은 `curation_episode`로 함께 본다.
3. **3라운드 교차 반론** — `scripts/rounds.py`가 사료마다 세 번 부른다.
   - **R1 후보 제시**: 가장 유력한 후보·신뢰도·근거 채널.
   - **R2 역사·문맥 반론**: 같은 편·인물·시대·정형 용례로 후보를 기각할 근거와 대안을 찾는다
     (`curation_episode`·`curation_people`·`curation_timeline`·`curation_quotes`·`curation_search`).
   - **R3 최종 합의**: 엔진 후보를 다시 확인하고 자리별 **채택/유보/미해결**과 조정 신뢰도, 결정적 근거, 남은 위험.
4. **검증 게이트** — 답변에 인용된 문서ID가 실재하는지, 후보 글자가 코퍼스에 있는지, 판정이
   근거 수와 모순되지 않는지 기계적으로 확인한다(`scripts/verify_gate.py`). 원문 `□`는 어떤 경우에도 바꾸지 않는다.
5. **확정·산출** — 결과를 `presentation/data/lacuna_rounds_500k.json`으로 모으고, `presentation/harness.html`
   (하네스 설명·실측 표)과 `presentation/credit-report.html`(집행·성과)에 반영한다.

## 실행

```bash
# 1) 전 기능 커버리지(공개 MCP 13도구 직접 호출 — 과금 없음)
python3 scripts/verify_coverage.py

# 2) 3라운드 교차 반론(Agent v1.2 실호출 — 호출마다 크레딧 사용)
python3 make_targets.py                      # 고난도 대상 뽑기
python3 scripts/rounds.py --targets ../../targets_all.json \
    --max-calls 600 --max-won 430000 --workers 4

# 3) 검증 게이트
python3 scripts/verify_gate.py --in out/rounds.jsonl --out out/gate.json
```

## 지켜야 할 것

- **원문 불변**: `□`를 지우거나 덮지 않는다. 하네스가 내는 것은 언제나 '미확정 참고용 가설'이다.
- **인용 검증**: 데이터에 없는 한자·문장을 만들지 않는다. 새 후보는 반드시 엔진 후보이거나
  코퍼스 교차 근거가 있어야 한다.
- **판정 근거**: 채택은 두 라운드 근거 일치 + 코퍼스 교차·정형 확인일 때만. 아니면 유보/미해결.
- **비용**: `rounds.py`는 호출 수·추정 금액 상한에 닿으면 스스로 멈추고, `--out` JSONL에 이어 쓴다(재개 가능).
