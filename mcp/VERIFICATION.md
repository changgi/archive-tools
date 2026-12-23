# 실측 기록 — archive-tools MCP

> **2026-12-23 실측(Tool Search + Code Execution 요약 적용 · 도구 17종)**: 메타도구 `search_tools(query, category, limit)` + 경량 인덱스 `lib/tool_index.js`(17종 = route 14 + 계층 3 — CI 가 이름 일치 강제, `harness/register.mjs` 포함)를 더했고, 대용량 9종(`curation_search`·`curation_people`·`curation_timeline`·`curation_quotes`·`doc_type`·`curation_lacuna`·`aks_catalog`·`aks_find`·`aks_manifest`)에 `summary_only: z.boolean().default(false)` 를 추가했다(기본 false → 기존 응답 바이트 동일, 하위 호환 100%). `summary_only=true` 는 원문 대신 집계 요약(건수·분포·표본 3건 + `원문 {n}토큰 → 요약 {m}토큰 ({saved}% 절감 · bytes_div_4)`). 검증: `ci-verify` **63건 전부 통과** · `test-search.mjs` **28/28**(신설) · 로컬 핸들러 `verify_endpoint.py --repeat 2 --skip-live` **60/60** · SDK `client-check.mjs` 도구 17종·프롬프트 16종·리소스 4종 PASS · `client-check` 의 prompt/resource 기대 수(4·2 → 16·4)를 실물에 맞게 정정. 실측 리포트: `deliverables/agent-patterns-20261223/TOKEN_BENCHMARK_REPORT.md`.



이 파일은 **직접 실행한 점검 결과**를 그대로 옮긴 것입니다. 재현 방법은 [README](README.md#만들고-확인하기).

- 점검일: 2026-11-28 (KST)
- 대상: `mcp/` (Next.js 15.5.29 · mcp-handler 1.1.0 · Node 24) — 로컬 `next start`
- 데이터 지문: `sha256 5fe988d21f83fdc0c5d66c947c8a8843c45a8e0285653c587add8396d06dc3ce`

## 1. 데이터셋 재생성 — 같은 바이트

```
$ python3 mcp/scripts/build_dataset.py
docs 748 (편 200 · 번호 전 3) · 인용 766 · 인물 258 · 유형 189 · 2434.5KB · sha256 5fe988d21f83fdc0
$ python3 mcp/scripts/build_dataset.py
docs 748 (편 200 · 번호 전 3) · 인용 766 · 인물 258 · 유형 189 · 2434.5KB · sha256 5fe988d21f83fdc0
```

세 번 연속 실행해도 같은 지문입니다. 수치는 `examples/analysis-data.json`(통합 분석 페이지)과 일치합니다 —
편 200 · 문서 726 · 소장처 131 · 1403–2000년 · 판독 한자 44,093 · 인용 763.

## 2. 정적 검증 — 21건 전부 통과

```
$ node mcp/scripts/ci-verify.mjs
  ✓ 편 200   ✓ 문서 726   ✓ 소장처 131   ✓ 판독 한자 44093   ✓ 인용 763   ✓ 연대 1403–2000
  ✓ 문서 748건 필드 정상   ✓ 인용 766곳 참조 정상   ✓ 인물 258명 참조 정상   ✓ 편·순서 고유
  ✓ 문서 유형 사전 79항목   ✓ 사전 항목 완전   ✓ 소장처 목록 173곳   ✓ 소장처 항목 완전
  ✓ 도구 12종   ✓ 도구 이름 고유   ✓ readOnly · idempotent · openWorld 표시   ✓ 서버 instructions 있음
  ✓ X-Requested-With 미사용(방화벽 예절)   ✓ 정직 UA(13개 파일 검사)
  ✓ 데이터 지문 sha256 5fe988d21f83fdc0

전부 통과 21건
```

## 3. 엔드포인트 실측 — 19/19 PASS

```
$ python3 mcp/scripts/verify_endpoint.py --url http://127.0.0.1:3111/api/mcp --repeat 3
initialize: protocol=2025-06-18 · server=mcp-typescript server on vercel/0.1.0 · instructions=452자 · session_header=none(stateless)
tools/list: 12종
  - curation_search    desc  257자  readOnly=True idempotent=True openWorld=True
  - curation_item      desc  163자  readOnly=True idempotent=True openWorld=True
  - curation_episode   desc  133자  readOnly=True idempotent=True openWorld=True
  - curation_people    desc  116자  readOnly=True idempotent=True openWorld=True
  - curation_timeline  desc  107자  readOnly=True idempotent=True openWorld=True
  - curation_quotes    desc   88자  readOnly=True idempotent=True openWorld=True
  - doc_type           desc  138자  readOnly=True idempotent=True openWorld=True
  - curation_stats     desc  112자  readOnly=True idempotent=True openWorld=True
  - aks_catalog        desc  141자  readOnly=True idempotent=True openWorld=True
  - aks_find           desc  106자  readOnly=True idempotent=True openWorld=True
  - aks_manifest       desc  156자  readOnly=True idempotent=True openWorld=True
  - health             desc  102자  readOnly=True idempotent=True openWorld=True

점검                                                   결과         최대B      초   해시 비고
tools/list (12종 · readOnly/idempotent/openWorld · 설명 ≤1024자) PASS         0   0.01    1
curation_search("유관순") — 데이터에 없을 때 정직한 0건 안내         PASS       470   0.01    1
curation_search("송준길") — 번호 전 예시로 자동 확장              PASS      4074   0.01    1
curation_search("이언적")                               PASS      3388   0.01    1
curation_search(type="홍패", limit=5)                  PASS      2267   0.00    1
curation_search(query="혼인 납폐서")                      PASS       772   0.01    1
curation_item(id="EP.01#1")                          PASS      3138   0.00    1
curation_item(id=자료ID, part="reading")               PASS      2864   0.00    1
curation_episode("EP.124")                           PASS      2333   0.00    1
curation_people("최진립")                              PASS       499   0.00    1
curation_timeline(1592~1598)                         PASS      2010   0.00    1
curation_quotes("농사")                               PASS       822   0.01    1
doc_type("홍패")                                     PASS       443   0.00    1
curation_stats()                                     PASS      1704   0.00    1
aks_catalog(group="문중", region="경주")                 PASS      1870   0.00    1
aks_find("독락당")                                    PASS       242   0.00    1
health()                                             PASS       757   0.00    1
aks_manifest("경주 옥산 여주이씨 독락당", limit=10, pages=3)    PASS      3786  12.93    1
health(probe=true)                                   PASS       832   0.25    1

RESULT: PASS — 19/19건 · 같은 질의 3회 실행 바이트 일치(해시 1개)
```

`해시` 열이 1인 것은 같은 호출을 3번 했을 때 응답 해시가 **하나**였다는 뜻입니다(바이트 단위 동일).
`aks_manifest`는 실제 사이트에서 독락당 문서 1,166건을 읽어 왔습니다(12.9초 — 사이트 응답 시간에 종속).

## 4. 실제 MCP 클라이언트 점검 — 14/14

```
$ node mcp/scripts/client-check.mjs
  ✓ initialize — mcp-typescript server on vercel/0.1.0
  ✓ capabilities — tools=true
  ✓ tools/list 12종
  ✓ curation_search 1430B · 27ms      ✓ curation_item 2879B · 9ms
  ✓ curation_episode 1436B · 28ms     ✓ curation_people 415B · 6ms
  ✓ curation_timeline 399B · 8ms      ✓ curation_quotes 822B · 8ms
  ✓ doc_type 434B · 15ms              ✓ curation_stats 1704B · 17ms
  ✓ aks_catalog 1021B · 5ms           ✓ health 757B · 6ms
  ✓ 같은 질의 두 번 → 같은 응답

클라이언트 점검 전부 통과
```

## 5. 운영(Vercel) 배포 실측 — 2026-11-28

- 운영 주소: `https://archive-tools-mcp.vercel.app/api/mcp` (public, 인증 없음)
- 프로젝트: `changgis-projects-22902153/archive-tools-mcp` · 배포: `vercel deploy --prebuilt --prod` (GitHub Actions 러너 빌드)
- 첫 배포 run [46148701112](https://github.com/changgi/archive-tools/actions/runs/46148701112) → 실측 스텝이 **배포별 URL**을 찔러 401 (Deployment Protection) → 워크플로가 프로덕션 앨리어스를 보도록 고침(커밋 `6db0242`)
- 재배포 run [46148967573](https://github.com/changgi/archive-tools/actions/runs/46148967573) — **success**, 배포 직후 실측 **17/17 PASS**
- `mcp` CI run [46148922999](https://github.com/changgi/archive-tools/actions/runs/46148922999) — success (데이터셋 재생성 바이트 일치 · 정적 21 · 빌드 · 로컬 실측)

```
$ python3 mcp/scripts/verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
initialize            protocol=2025-06-18 · stateless(세션 헤더 없음)          PASS
tools/list            12종 · readOnly/idempotent/openWorld                     PASS
… (19개 호출 전부)                                                              PASS
aks_manifest("경주 옥산 여주이씨 독락당", limit=10, pages=3)   3786B · 4.30s    PASS
RESULT: PASS — 19/19건 · 같은 질의 5회 실행 바이트 일치(해시 1개)
```

```
$ node mcp/scripts/client-check.mjs https://archive-tools-mcp.vercel.app/api/mcp
  ✓ initialize — mcp-typescript server on vercel/0.1.0
  ✓ capabilities — tools=true
  ✓ tools/list 12종
  ✓ curation_search 1430B · 162ms      ✓ curation_item 2879B · 158ms
  ✓ curation_episode 1436B · 157ms     ✓ curation_people 415B · 158ms
  ✓ curation_timeline 399B · 156ms     ✓ curation_quotes 822B · 157ms
  ✓ doc_type 434B · 296ms              ✓ curation_stats 1704B · 160ms
  ✓ aks_catalog 1021B · 153ms          ✓ health 757B · 165ms
  ✓ 같은 질의 두 번 → 같은 응답

클라이언트 점검 전부 통과   (14/14)
```

- 함수 실행 리전: 서울 `icn1` (응답 헤더 `x-vercel-id: pdx1::icn1::…`). 같은 `aks_manifest`가 로컬 **12.9초 → 운영 4.3초**.
- Vercel 프로젝트 설정: Ignored Build Step = `Don’t build anything`(`exit 0`) · Functions CPU = `Standard`(1 vCPU · 2 GB) · Fluid compute 사용 · 빌드는 GitHub 러너에서만 하므로 Vercel 빌드 CPU를 쓰지 않습니다.
- **Deployment Protection**: 팀 기본값이 Vercel Authentication(Standard Protection)이라 `*-<hash>.vercel.app` 배포 URL은 로그인해야 열립니다. 프로덕션 도메인은 공개이므로 이 서버는 그대로 쓸 수 있고, 자동 점검도 앨리어스를 봅니다. 배포 URL을 외부에 안내할 때는 401이 나옵니다.

## 6. 아직 확인하지 못한 것

- Vercel 대시보드에서 별도 커스텀 도메인 연결은 하지 않았습니다(필요 없으면 그대로).
- `aks_*` 실시간 도구는 archive.aks.ac.kr 상태에 따라 느려지거나 실패할 수 있습니다(응답에 그대로 표시).

## 7. 도구 주석 재실측 — 2026-12-01 (운영)

정적 데이터셋만 읽는 도구 9종(`curation_*` 7종 · `doc_type` · `health`)의 `openWorldHint`를 `false`로 정정했습니다. 외부 세계(한국고문서자료관)를 실제로 조회하는 도구는 `aks_*` 3종뿐입니다. 도구 이름·설명·응답 계약은 바뀌지 않았습니다.

```
$ python3 mcp/scripts/verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 2
initialize: protocol=2025-06-18 · server=mcp-typescript server on vercel/0.1.0 · instructions=452자 · session_header=none(stateless)
tools/list: 12종
  - curation_search    readOnly=True idempotent=True openWorld=False
  - curation_item      readOnly=True idempotent=True openWorld=False
  - curation_episode   readOnly=True idempotent=True openWorld=False
  - curation_people    readOnly=True idempotent=True openWorld=False
  - curation_timeline  readOnly=True idempotent=True openWorld=False
  - curation_quotes    readOnly=True idempotent=True openWorld=False
  - doc_type           readOnly=True idempotent=True openWorld=False
  - curation_stats     readOnly=True idempotent=True openWorld=False
  - aks_catalog        readOnly=True idempotent=True openWorld=True
  - aks_find           readOnly=True idempotent=True openWorld=True
  - aks_manifest       readOnly=True idempotent=True openWorld=True
  - health             readOnly=True idempotent=True openWorld=False
RESULT: PASS — 19/19건 · 같은 질의 2회 실행 바이트 일치(해시 1개)
```

- `tools/list` 출력의 `openWorld=True` 3회 · `False` 9회 — 위 표와 일치합니다.
- `curation_search("혼인")` → 27건 중 3건(EP.162#2 · EP.142#1 · EP.57#1), 1,591 B — 데이터 계약 불변 확인.
- 검증 스크립트도 새 계약을 봅니다: `verify_endpoint.py`는 도구별 기대값, `ci-verify.mjs`는 `STATIC` 집합이 `aks_*` 아닌 9종과 정확히 같은지 확인.
- GitHub Actions `mcp` run [46651621477](https://github.com/changgi/archive-tools/actions/runs/46651621477) — success(정적 21건 · 빌드 · 로컬 실측).

## 8. 골든 평가셋 10문항 — 2026-12-01 (운영) · 10/10 PASS

Microsoft `mcp-builder` 규격(독립 · 읽기 전용 · 다단계 · 현실적 · 단일 정답 · 시간 불변)에 맞춘 문항 10개를
운영 엔드포인트에 직접 실행했습니다. 문항·정답·정답을 고정한 방법은 [evals/README.md](evals/README.md).

```
$ python3 mcp/evals/golden_10.py
endpoint: https://archive-tools-mcp.vercel.app/api/mcp
server  : mcp-typescript server on vercel / 0.1.0 · protocol 2025-06-18

#   결과     시간      답 / 근거
 1  PASS      188ms  EP.62#1
                   1800년 이전 홍패 33건 · 가장 이른 해 1502(EP.62#1)
 2  PASS      371ms  EP.17#4 · 소지
                   EP.17 문서 6건 중 4번째 = 1556년 소지 · 자료ID 대조 통과
 3  PASS      185ms  권리·특혜를 확인해 준 관의 증명서
                   뜻 + 실제 문서 예 3건(EP.05#3 · EP.34#1 · EP.34#2) 확인
 4  PASS      468ms  11건 · 1583~1651
                   인물 문서 11건 · 1583→1651년 · 연표(1651년)에서 EP.36#4 재확인
 5  PASS      362ms  EP.17#2
                   인용 원문이 그 문서의 판독·원문에도 그대로 있음(대조 통과)
 6  PASS     2982ms  L016712 · 경주 옥산 여주이씨 독락당
                   실시간 문서 목록 수신(자료ID·뷰어 링크 확인)
 7  PASS      760ms  https://changgi.github.io/archive-tools-next/iiif/hahyeop/manifest.json
                   조각별 크기 all 11,971B · reading 11,446B · story 2,029B · meta 1,504B (상한 23,800B)
 8  PASS      213ms  aks_catalog
                   0건임을 밝히고 대안 3가지(표기 변경 · aks_catalog→aks_manifest · doc_type) 안내
 9  PASS      585ms  동일
                   3회 응답 해시 1개(ffac7ce36edb)
10  PASS      679ms  5fe988d21f83
                   통계·헬스 지문 일치 · 자료관 접속(probe): 정상 · HTTP 200 · 최상위 분류 8 · 59ms

RESULT: PASS — 10/10문항 · 22회 호출 · https://archive-tools-mcp.vercel.app/api/mcp
```

- 세 번 연속 실행해 모두 10/10이었습니다(정적 문항은 응답 해시까지 동일).
- 문항 6은 자료관 실시간 조회입니다. 사이트가 응답하지 않으면 정답(소장처 식별자)은 그대로 두고
  `aks_manifest`가 **오류를 지어내지 않고 알리는지**를 봅니다.
- 정답은 손으로 확인한 뒤 `mcp/data/curation.json`에서 독립적으로 다시 계산해 대조했습니다.
  서버가 무엇을 답하든 통과하는 자기 충족 평가가 아닙니다.
- 같은 문항을 로컬 서버(`http://127.0.0.1:3111/api/mcp`)에 돌려도 같은 10/10입니다(`--url`).

- 배포 뒤 재확인(2026-12-01, commit `5331dae` · deploy-prebuilt run [46657238236](https://github.com/changgi/archive-tools/actions/runs/46657238236) — success):
  골든 10/10 · `verify_endpoint.py` 19/19 PASS. `https://archive-tools-mcp.vercel.app/` HTTP 200.

## 9. 엣지케이스·응답속도 스트레스 — 2026-12-01 (운영) · 46/46 PASS

까다로운 입력 46가지를 운영 엔드포인트에 직접 던지고(`mcp/scripts/stress_edge.py`), 도구별 응답 시간을
min/median/p95로 쟀습니다. **계약(19/19 · 골든 10/10)은 그대로**이고, 불친절한 안내만 한국어로 고쳤습니다.

```
$ python3 mcp/scripts/stress_edge.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 10
endpoint: https://archive-tools-mcp.vercel.app/api/mcp
server  : mcp-typescript server on vercel / 0.1.0

PASS  없는 편 EP.999 (검색)          'EP.999' 편을 찾지 못했습니다. - 편 번호는 1~200 사이입니다 …
PASS  없는 편 EP.999 (편 상세)        'EP.999' 편을 찾지 못했습니다. …
PASS  편 번호 0 / 음수               '0' 편을 찾지 못했습니다. …
PASS  없는 문서 EP.999#1             'EP.999#1' 문서를 찾지 못했습니다. … - 999편은 없습니다 — 편 번호는 1~200 사이입니다.
PASS  문서 id 빈 문자열·공백·이상한 값   '…' 문서를 찾지 못했습니다. 자료ID 전체 또는 "EP.17#3" 형식으로 주세요.
PASS  문서 id 소문자 ep.1#1          [EP.01#1] … (정상 조회)
PASS  빈 질의·공백만·탭·줄바꿈 질의     726건 중 8건(필터만) — 오류 없음
PASS  특수문자·정규식 메타문자·이모지     0건을 밝히고 표기 변경·aks_catalog 안내
PASS  SQL 비슷한 질의 "' OR 1=1--"   584건('하나라도 든 문서' 표시) — 문자열 그대로 찾음(주입 없음)
PASS  아주 긴 질의(400자)            ※ 질의가 깁니다(400자) — 낱말 하나로 줄이면 결과가 더 정확합니다
PASS  없는 유형 / 연도 뒤집힘(2000→1500)  ※ 연도 범위가 거꾸로입니다 — 두 값을 바꿔 다시 불러 주세요
PASS  연도 범위 밖(3000)             ※ 시작 연도(year_from) 3000이(가) 범위를 벗어나 최대값(2100)으로 맞췄습니다
PASS  연도 소수(1500.5)              시작 연도(year_from)은(는) 정수로 주세요(받은 값 1500.5)
PASS  limit 0                        ※ limit 0이(가) 범위를 벗어나 최소값(1)으로 맞췄습니다
PASS  한자 질의 婚書 / 한글 혼서 / 혼용   13건 / 18건 / 13건 — 같은 문서군(EP.63#1 …)
PASS  한자 낱자 婚                   24건
PASS  part=99 (허용 밖)              part는 "all" · "reading" · "story" · "meta" 가운데 하나입니다 …
PASS  part 대문자 ALL / 공백 " story "  정상 동작(소문자로 맞춰 처리)
PASS  max_chars 10000 (상한 밖)       ※ max_chars 10000이(가) 범위를 벗어나 최대값(6000)으로 맞췄습니다
PASS  가장 큰 응답 — 인물 60명          17,591B (24KB 한도 안) · 잘림 없음
PASS  aks_catalog 없는 분류 / aks_find 빈 이름  0건을 밝히고 대안 안내
PASS  aks_manifest 이름 없음 / 없는 소장처 / 잘못된 정규식  각각 안내
PASS  aks_manifest 외부 data_url       data_url은 한국고문서자료관(https://archive.aks.ac.kr) 주소만 받습니다
PASS  doc_type 빈 질의·한자·자모        0건을 밝히고 자주 쓰는 유형 안내
PASS  health 그대로                   데이터 지문 포함 757B
RESULT: PASS — 엣지케이스 46/46건 · 모호한 안내 0건
```

### 응답 시간 (운영 · 도구별 10회 · ms)

| 도구 | n | min | median | p95 | max |
|---|---:|---:|---:|---:|---:|
| curation_search | 10 | 183 | 192 | 213 | 213 |
| curation_item | 10 | 183 | 194 | 243 | 243 |
| curation_episode | 10 | 178 | 188 | 242 | 242 |
| curation_people | 10 | 184 | 194 | 249 | 249 |
| curation_timeline | 10 | 182 | 190 | 226 | 226 |
| curation_quotes | 10 | 188 | 192 | 203 | 203 |
| doc_type | 10 | 179 | 189 | 254 | 254 |
| curation_stats | 10 | 186 | 192 | 204 | 204 |
| aks_catalog | 10 | 180 | 191 | 208 | 208 |
| aks_find | 10 | 180 | 194 | 210 | 210 |
| health | 10 | 186 | 189 | 206 | 206 |
| **aks_manifest** (실시간) | 10 | 2,590 | 3,264 | 9,657 | 9,657 |

- 정적 도구 11종은 **p95 203~254ms**(왕복 포함, 서울 icn1). `aks_manifest`만 자료관 사이트 응답에 종속돼
  p95 9.7초까지 올라갑니다(같은 소장처도 사이트가 느리면 느려짐 — 응답 본문에 그대로 표시).
- 24KB 한도: 이번 46건 가운데 한도에 닿은 응답은 없습니다. 가장 큰 응답은 인물 60명 17,591B,
  문서 전문 최대 11,971B — 한도에 닿으면 `clamp`가 UTF-8 경계에서 자르고 `part`로 나누라고 안내합니다.

### 무엇을 고쳤나 (계약 불변)

| 입력 | 전(前) | 후(後) |
|---|---|---|
| `curation_search(episode="EP.999")` | 조건을 조용히 무시하고 726건 중 8건 반환 | 편을 찾지 못했다고 밝히고 1~200 범위·폴더 이름 안내 |
| `year_from=2000, year_to=1500` | "맞는 문서가 없습니다" | 범위가 거꾸로라고 밝히고 두 값을 바꿔 다시 부탁 |
| `year_from=3000` | `-32602` zod 영어 오류 | 최대값 2100으로 맞추고 그 사실을 덧붙임 |
| `year_from=1500.5` | `-32602` invalid_type | "정수로 주세요(받은 값 1500.5)" |
| `part="99"` / `"ALL"` | `-32602` invalid_enum_value | 허용값 4가지를 한국어로 안내 / 대소문자 받아 줌 |
| `max_chars=10000`, `limit=0` | `-32602` too_big / too_small | 범위 안으로 맞추고 ※로 표시 |
| 400자 질의 | 그대로 검색(긴 문자열) | 결과·빈 결과 모두에 "낱말 하나로 줄여 보세요" |
| `aks_manifest(data_url="https://example.com/")` | 서버가 그 주소를 **대신 열어 봄**(임의 URL 통로) | `archive.aks.ac.kr`만 받는다고 밝히고 거절 — `lib/aks.js`에서도 호스트 고정 |

- 도구 이름·설명·응답 크기·바이트 일치·`readOnly`/`idempotent`/`openWorld` 표시는 바뀌지 않았습니다.
  `verify_endpoint.py` 19/19 · 골든 10/10 · 정적 21건이 그대로 통과합니다(아래 배포 기록).
- 배포: commit `a2b0a71` · deploy-prebuilt run [46668678586](https://github.com/changgi/archive-tools/actions/runs/46668678586) — success ·
  mcp run [46668678715](https://github.com/changgi/archive-tools/actions/runs/46668678715) — success.
  배포 뒤 `verify_endpoint.py` **19/19**, `golden_10.py` **10/10**, `stress_edge.py` **46/46**.

## 10. 라이브 전수 무결성 · 동시 부하(15병렬) · 퍼징 — 2026-12-02 (운영)

계약(19/19 · 골든 10/10 · 엣지 46/46)은 그대로 두고, **사이트 전 파일**과 **서버가 비정상 요청을 받았을 때**를
실측했습니다. 이 과정에서 빈 본문·깨진 JSON이 60초 붙잡힌 뒤 504가 되던 자리를 찾아 고쳤습니다(배포 `cc59e04d`).

### 10-1. GitHub Pages 전수 — 5,968개 파일 · 1,966개 주소 · 실패 0건

```
$ python3 tools/live_file_check.py --prefix examples/ presentation/
파일 5,968개 확인 시작 (동시 10)
  5,968/5,968 · 실패 0 · 69s
RESULT: 5,968/5,968 HTTP 200 · 실패 0건
```

```
$ python3 tools/live_link_crawl.py
페이지 935쪽 · 자원 1,031개 확인 중…
RESULT: 1,966/1,966 HTTP 200 · 실패 0건 · 페이지 935쪽 · 자원 1,031개 · 바깥 링크 754종
```

- `tools/live_file_check.py` — 저장소 HEAD에 있는 `examples/`·`presentation/` 파일 5,968개를 한글 경로까지
  그대로 라이브 주소로 바꿔 확인(HEAD·필요하면 GET, 200이 아니면 세 번 재시도). **전부 200.**
- `tools/live_link_crawl.py` — 루트·발표·예제 상단·203편 `index.html`/`exhibit.html`/`handout.html`을 씨앗으로
  내부 `href`·`src`·`srcset`·`poster`·`meta og:image`·`fetch()`·CSS `url()`을 따라간 비동기 크롤러.
  **935쪽에서 모은 1,966개 주소 전부 200**, 바깥 출처 754종은 확인 대상에서 제외(개수만 셈).
- `tools/live_browser_crawl.py` — Chromium으로 **432쪽**(203편 편 페이지·전시 전부 + 발표·예제 상단)을 실제로 열어
  화면이 부르는 자원의 응답을 잡았습니다. **요청 1,023건 · 같은 출처 4xx/5xx 0건.**
  3D 전시관·갤러리처럼 자바스크립트가 주소를 계산해 넣는 그림까지 포함한 결과입니다.
  (영상 1건은 브라우저가 재생을 접어 `ERR_ABORTED`로 남지만, 같은 주소를 직접 부르면 206 정상입니다.)
- 203편 전시 페이지는 그림을 data URI로 품고 있어 한 쪽당 네트워크 요청이 1~4건입니다 — 그래서 5,968개 파일
  확인과 935쪽 크롤링을 함께 돌렸습니다. 깨진 링크·404 이미지는 **0건**이었습니다.

### 10-2. 동시 부하 — 15병렬 × 4회, 60/60 HTTP 200

```
$ python3 mcp/scripts/load_fuzz.py --url https://archive-tools-mcp.vercel.app/api/mcp --parallel 15 --rounds 4
예열 15건 완료
부하 1/4: 15건 동시 · HTTP 200 15건 · 최대 258ms
부하 2/4: 15건 동시 · HTTP 200 15건 · 최대 234ms
부하 3/4: 15건 동시 · HTTP 200 15건 · 최대 197ms
부하 4/4: 15건 동시 · HTTP 200 15건 · 최대 261ms
[부하] 요청 60건 · HTTP 200 60건(100%) · p50 194ms · p95 227ms · 최대 261ms · RPC/도구 오류 0건
```

| 도구 | n | p50 | p95 | 최대 |
|---|---:|---:|---:|---:|
| curation_search | 20 | 194 | 203 | 215 |
| curation_item | 20 | 192 | 234 | 258 |
| curation_stats | 10 | 196 | 227 | 227 |
| health | 10 | 222 | 246 | 246 |

- 15개를 동시에 보내도 **전부 200 · 오류 0건 · p95 227ms**(왕복 포함, 서울 icn1). 예열 15건을 먼저 보내
  콜드스타트(1.0~1.4초)는 측정값에서 뺐습니다 — 예열 없이 재면 첫 버스트만 1,074ms까지 올라갑니다.
- 큐레이션 도구는 정적 데이터셋만 읽어 동시 요청에 약해질 이유가 없고, 실측도 그렇습니다.

### 10-3. 퍼징 — 19/19 (수리 전 17/19)

| 비정상 요청 | 수리 전 | 수리 후 |
|---|---|---|
| 빈 본문 | **HTTP 504 · 60.7초** (`An error occurred with your deployment`) | HTTP 400 · 193ms · `-32700 Parse error: empty request body` |
| 깨진 JSON (`{"jsonrpc":"2.0","id":1,`) | **HTTP 504 · 60.2초** | HTTP 400 · 407ms · `-32700 Parse error: Invalid JSON-RPC message` |
| JSON-RPC 아닌 JSON | 400 · `-32700` | 400 · `-32700` (같음) |
| 없는 메서드 `tools/nonexistent` | 200 · `-32601 Method not found` | 같음 |
| 없는 도구 이름 | 200 · 도구 오류 안내 | 같음 |
| 10KB 초대형 질의 | 200 · 긴 질의 안내와 함께 정상 검색 | 같음 |
| `Content-Type: text/plain` | 415 · `-32000 Unsupported Media Type` | 같음 |
| `Accept: text/html` | 406 · `-32000 Not Acceptable` | 같음 |
| `jsonrpc` 없음 · `id`가 객체 · `params`가 문자열 | 400 · `-32700` | 같음 |
| 배치(배열) | 200 · 정상 | 같음 |
| 깊은 중첩 params(120단) | 200 · `-32603` 안내 | 같음 |
| 깨진 UTF-8 바이트 | 200 · 정상(치환) | 같음 |
| GET · DELETE | 405 · `Method not allowed` | 같음 |
| 256KB 쓰레기 본문 | 400 · `-32700` | 같음 |
| `null` params · `arguments` 없음 | 400 · `-32700` / 200 정상 | 같음 |

- 퍼징 뒤 `health` 호출 **HTTP 200 · 186ms** — 서버는 살아 있습니다.
- **원인**: Streamable HTTP는 `Accept`에 `text/event-stream`이 있으면 응답 스트림을 연 채 본문 해석을 기다립니다.
  본문이 비었거나 JSON으로 읽히지 않으면 그 스트림이 끝나지 않아 Vercel 함수 제한(60초)까지 붙잡혔습니다.
  악의적 요청 한 건이 함수 하나를 60초 점유하는 자리라 그대로 두지 않았습니다.
- **고친 방법** (`mcp/app/api/[transport]/route.js`): POST 핸들러 앞에서 본문을 `clone()`으로 먼저 읽어 보고,
  비었거나 `{`·`[`로 시작하지 않거나 JSON.parse가 실패하면 JSON-RPC `-32700`(HTTP 400)을 곧바로 돌려줍니다.
  정상 요청·배치 요청은 본문을 그대로 핸들러에 넘기므로 응답 바이트가 바뀌지 않습니다(19/19 · 10/10 재통과).
- 배포: commit `cc59e04d` · deploy-prebuilt run [46685205829](https://github.com/changgi/archive-tools/actions/runs/46685205829) — success.

### 10-4. 배포 뒤 재실측 (2026-12-02 01:00 KST, `cc59e04d`)

```
verify_endpoint.py --repeat 3   PASS — 19/19건 · 같은 질의 3회 실행 바이트 일치(해시 1개)
golden_10.py                    PASS — 10/10문항 · 22회 호출
stress_edge.py --repeat 10      PASS — 엣지케이스 46/46건 · 모호한 안내 0건
load_fuzz.py --rounds 4         PASS — 부하 60/60 · 퍼징 19/19 · 생존 PASS
```

| 도구 | n | min | median | p95 | max |
|---|---:|---:|---:|---:|---:|
| curation_search | 10 | 180 | 186 | 268 | 268 |
| curation_item | 10 | 188 | 191 | 198 | 198 |
| curation_episode | 10 | 180 | 190 | 338 | 338 |
| curation_people | 10 | 184 | 196 | 457 | 457 |
| curation_timeline | 10 | 180 | 193 | 212 | 212 |
| curation_quotes | 10 | 180 | 192 | 199 | 199 |
| doc_type | 10 | 181 | 190 | 201 | 201 |
| curation_stats | 10 | 185 | 196 | 209 | 209 |
| aks_catalog | 10 | 184 | 190 | 202 | 202 |
| aks_find | 10 | 180 | 194 | 251 | 251 |
| health | 10 | 182 | 193 | 310 | 310 |
| **aks_manifest** (실시간) | 10 | 2,532 | 3,107 | 3,942 | 3,942 |

- 정적 도구 11종 **p95 198~457ms**, 실시간 `aks_manifest`만 자료관 사이트 응답에 종속(p95 3.9초).

## 11. 13번째 도구 `curation_lacuna` — 고문서 빈칸(□) 추정 — 2026-12-02 (운영)

`work/lacuna-inference` 의 빈칸 추정 스킬(파이썬 `lacuna_infer.py` + `references/patterns.md`)을 MCP 서버
JavaScript 로 옮겨 **13번째 읽기 전용 도구**로 넣고, 같은 스킬을 Claude Code 플러그인
`plugins/lacuna-inference/` 로 저장소에 함께 넣었습니다. 원문의 `□`는 어느 경로에서도 고치지 않습니다.

### 11-1. 이식 대조 — 671자리 · 불일치 0건

파이썬 판 전체 실행(`field=original`, 748건)과 JS 엔진(`mcp/lib/lacuna.js`)의 결과를 **문서별·순서대로**
최우선 후보 글자 · 신뢰도 · 점수 · 범례 분류까지 대조했습니다.

```
JS 671자리 · PY 671자리 · 불일치 0건
범례 JS 52 / PY 52 · 후보 JS 315 / PY 315
```

### 11-2. 정적 검증 — 26건 전부 통과

```
$ node mcp/scripts/ci-verify.mjs
  ✓ 도구 13종   ✓ 도구 이름 고유   ✓ curation_lacuna 포함
  ✓ readOnly · idempotent · openWorld=aks_* 3종만
  ✓ 빈칸 규칙 사전 동기화(규칙 17 · 전거 10)
  ✓ curation_lacuna("EP.02#2") → 日(높음)
  ✓ curation_lacuna("EP.145#1") → 防禦(중간)
  ✓ 빈칸 추정이 데이터를 고치지 않음(원문 불변)
  ✓ 데이터 지문 sha256 5fe988d21f83fdc0
…
전부 통과 26건
```

규칙 사전은 `plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md` 하나가 원본이고,
`python3 mcp/scripts/sync_lacuna_rules.py` 가 `mcp/lib/lacuna_rules.js` 를 만듭니다(`--check` 로 대조).
CI는 이 동기화를 매번 확인합니다.

### 11-3. 로컬 실측(빌드 산출물 `next start`) — 계약 그대로

```
verify_endpoint.py --skip-live --repeat 3   PASS — 21/21건 (13종 + 빈칸 4건) · 바이트 일치
client-check.mjs (MCP SDK)                  통과 — tools/list 13종 · curation_lacuna 2,061B · 40ms
golden_10.py                                PASS — 10/10문항 · 도구 계약 3/3
stress_edge.py --skip-live --repeat 5       PASS — 엣지케이스 50/50건
load_fuzz.py --parallel 15 --rounds 2       PASS — 부하 · 퍼징 19/19 · 생존
```

### 11-4. 배포 — commit `ccab8578`

- `mcp` CI run [46693496226](https://github.com/changgi/archive-tools/actions/runs/46693496226) — **success** (데이터 재생성 바이트 일치 · 정적 26건 · 빌드 · 로컬 실측)
- `deploy-prebuilt` run [46693496711](https://github.com/changgi/archive-tools/actions/runs/46693496711) — **success** (prebuilt · 프로덕션 앨리어스 실측 --skip-live 21/21)
- `selftest` run [46693496697](https://github.com/changgi/archive-tools/actions/runs/46693496697) — site · plugin 6 job **success** (새 플러그인 폴더가 버전·dist·링크 점검을 깨지 않음)

### 11-5. 운영 실측 — 23/23 · 10/10+3/3 · 54/54 · 45/45+19/19

```
$ python3 mcp/scripts/verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
tools/list (13종 · readOnly/idempotent · openWorld=aks_* 3종)  PASS
curation_lacuna("EP.02#2") — 二十□行 → 日          PASS   2,061B   0.20s
curation_lacuna("EP.145#1") — 兼□□使 → 防禦        PASS   1,659B   0.19s
curation_lacuna(ep="145") — 편 단위 요약              PASS     874B   0.19s
curation_lacuna() — 데이터셋 개요                     PASS   1,011B   0.19s
aks_manifest("경주 옥산 여주이씨 독락당", pages=3)     PASS   3,786B   3.97s
RESULT: PASS — 23/23건 · 같은 질의 5회 실행 바이트 일치(해시 1개)
```

```
$ python3 mcp/evals/golden_10.py
— 도구 계약 (13종 · curation_lacuna)
     PASS  tools/list 13종 · curation_lacuna readOnly/idempotent/openWorld=false
     PASS  curation_lacuna(id=EP.02#2) — 二十□行 → 日(높음)
     PASS  curation_lacuna(id=EP.145#1) — 兼□□使 → 防禦(중간)
RESULT: PASS — 10/10문항 · 도구 계약 3/3 · 25회 호출
```

```
$ python3 mcp/scripts/stress_edge.py --repeat 10
PASS  curation_lacuna 인자 없음·없는 문서·빈칸 없는 문서·없는 편·field=99·field 대문자·max_candidates=9·가장 큰 문서(10,079B)
RESULT: PASS — 엣지케이스 54/54건 · 모호한 안내 0건
```

```
$ python3 mcp/scripts/load_fuzz.py --parallel 15 --rounds 3
[부하] 요청 45건 · HTTP 200 45건(100%) · p50 199ms · p95 300ms · 최대 593ms · RPC/도구 오류 0건
    curation_lacuna   n=10  p50 199ms  p95 300ms
RESULT: 부하 PASS · 퍼징 19/19 PASS · 생존 PASS
```

| 도구 | n | min | median | p95 | max |
|---|---:|---:|---:|---:|---:|
| curation_lacuna | 10 | 185 | 190 | 291 | 291 |
| **aks_manifest** (실시간) | 10 | 2,607 | 3,129 | 4,319 | 4,319 |

### 11-6. 새 도구의 계약

- `curation_lacuna(id, ep, field, max_candidates)` — `id`(자료ID 또는 `EP.02#2`), `ep`(편 번호·폴더 이름),
  `field`(`original` 기본 · `read` · `all`), `max_candidates`(1~5, 기본 3).
  `id`가 있으면 문서 하나의 빈칸마다, `ep`만 있으면 그 편에서 □가 있는 문서 요약, 둘 다 없으면 데이터셋 개요.
- 응답에는 빈칸의 **문맥(`⟦□⟧`)·줄·글자 위치**, 후보 글자, **신뢰도(높음/중간/낮음)**, **근거 유형**
  (① 관용구·서간 투식 ② 날짜·간지·관직·수량 + 병렬 줄 ③ 전거 ④ 코퍼스 교차(출처 `EP.xx#y`) ④-b 한쪽 문맥),
  **⑤ 원문 이미지(IIIF)** 와 뷰어 주소, 그리고 **`※ 미확정 참고용 가설이며 원문 판독이 아닙니다`** 경고가 붙습니다.
- `readOnlyHint: true` · `idempotentHint: true` · `openWorldHint: false` (`STATIC` 집합 — 외부 세계를 건드리지 않음).
- 같은 입력 → 같은 바이트. 응답 상한 24KB(`clamp`) — 가장 큰 문서 `EP.06#7`(29자리)이 10,079B입니다.

### 11-7. 데이터셋 실측(도구 개요가 말하는 값)

```
「고문서 한 장」 문서 748건의 빈칸(□) 추정
- original(원문): 문서 186건 · 본문 빈칸 892자(619자리) · 해설·범례 문구 속 기호만 있는 문서 12건
- read(판독문): 문서 92건 · 본문 빈칸 167자(137자리)
```

`EP.02#2` — `陰曆八月二十⟦□⟧行` → **日**(신뢰도 높음, ② `day-haeng` …日行 정형 + 해제의 명성황후 기일).
`EP.145#1` — `兼⟦□□⟧使爲差定事` → **防禦**(중간, ④ 코퍼스 4건: `EP.145#3` · `EP.179#1` · `EP.179#2` · `EP.179#3`).
`EP.06#7` — 초서 언간 29자리 → 대부분 자동 후보 없음(이미지 판독 대상으로 남김).

### 11-8. 최종 확인 — commit `ebafaeb0`

`field="all"` 응답에서 각 빈칸이 어느 필드인지(`[original]` · `[read]`) 표시하도록 다듬은 뒤 다시 배포·실측했습니다.

- `mcp` run [46695342833](https://github.com/changgi/archive-tools/actions/runs/46695342833) — **success**
- `deploy-prebuilt` run [46695342873](https://github.com/changgi/archive-tools/actions/runs/46695342873) — **success**
- 운영 재실측: `verify_endpoint.py --repeat 3` **23/23** · `golden_10.py` **10/10 + 도구 계약 3/3** · `stress_edge.py` **54/54** · `load_fuzz.py` 부하 **30/30** · 퍼징 **19/19** · 생존 PASS
- `curation_lacuna(id="EP.145#1", field="all")` → `1) [original] …` · `2) [read] …` (2,372B)

---

## 12. v1.1.0 — 빈칸 추정 정밀도 재편 · 실시간 체험관 · 증빙 PDF 동기화 — 2026-12-02 (운영)

이번 판에서 `curation_lacuna`를 **v1.1.0**으로 올리고, 발표 허브에 **실시간 체험관**(`presentation/lacuna.html`)을 붙였습니다.
원문 불변 원칙과 도구 계약(입력·응답 상한·readOnly/idempotent/openWorld)은 그대로입니다.

### 12-1. 엔진 변경 — 측정값

| 항목 | v1.0.0 | v1.1.0 |
|---|---:|---:|
| 원문 필드 자동 후보 | 315 / 619 | **262 / 619** |
| 원문+판독 자동 후보 | 396 / 756 | **339 / 756** |
| 신뢰도 높음 / 중간(원문+판독) | 8 / 18 | **12 / 17** |
| 규칙 수 | 17 | **34** |
| Python↔JS 불일치 | 671자리 대조(수기) | **748문서 · 808자리 · 0건** (`mcp/scripts/lacuna_parity.mjs`) |

- **줄어든 후보는 우연 일치였습니다.** 걸러낸 72자리 가운데 **66자리**가 판독 불확실 표시 `(?)`·`(…)`에 바로 붙은 자리로,
  예전 판은 그 표기를 글자로 세어 `乎` 같은 후보를 냈습니다(예: `寺之巨擘□□(?)常指之曰` → `乎`). 새 근거로 15자리가 새로 붙었습니다.
- **오답 1건 확인·수정:** `兼□□使爲差定事`가 `行節制使`(行節制使)에 끌려가 `制`를 내던 것을, 빈칸 바로 앞 글자 일치를 필수 조건으로 두어 잡았습니다.
  `EP.145#1` → **防禦(높음 0.82)**. (`verify_endpoint.py`·`golden_10.py` 기대값을 '높음'으로 갱신)
- **규칙 17종 추가:** `gyeomsa`(兼防禦·節制·察理使) · `moon-yun`(閏二月~) · `sijin`(□時) · `gyeong`(□更) · `pumgye`(正·從□品) ·
  `jeung-daebu`(贈□大夫) · `baek-mun`(爲白有·乎) · `sang-go-sa`(爲相考事) · `sang-baek`/`ha-gam`/`yeo-man`/`bul-bi`/`ang-deok`(간찰) ·
  `seo-ryu`/`do-seo`(着署·圖署) · `ho-gu-tong`(第□統) · `nab-bok`(□卜).
- **문서 유형 정합(`types`)**: 간찰 투식은 편지·간찰류, 공문 투식은 소지·전령류에서만 적용 — `시권(試券)`의 `□惟`를 伏惟로 오인하지 않습니다.
- **손상 문맥 내성**: 원문 쪽에 글자가 하나 더 남은 자리(삭제 1)를 문맥이 길 때만 대조(`二所□場內` → **東**, `二所東場內`).

### 12-2. Python ↔ JS 1:1 대조 — 748문서 · 808자리 · 불일치 0건

```
$ python3 plugins/lacuna-inference/…/lacuna_infer.py --curation mcp/data/curation.json --field both --out out --json-only
문서 191/748건, 빈칸 1,059자(756자리), 후보 339개 (높음 12, 중간 17, 낮음 310)

$ node scripts/lacuna_parity.mjs --python out/lacuna_results.json
문서 748 · □가 있는 문서 191 · 빈칸 808 · 후보 있는 빈칸 339
대조 808건 · 불일치 0건
```

대조 항목: 문서 키 · 필드 · 줄 · 열 · 빈칸 길이 · 문맥(`⟦□⟧`) · 후보(글자·점수·신뢰도·근거 규칙·코퍼스 출처·전거·병렬).

### 12-3. 정적 검증 — 26건 전부 통과

```
$ node mcp/scripts/ci-verify.mjs
  ✓ 빈칸 규칙 사전 동기화(규칙 34 · 전거 10)
  ✓ curation_lacuna("EP.02#2") → 日(높음)
  ✓ curation_lacuna("EP.145#1") → 防禦(높음)
  ✓ 빈칸 추정이 데이터를 고치지 않음(원문 불변)
  전부 통과 26건
```

`python3 mcp/scripts/sync_lacuna_rules.py --check` → `lacuna_rules.js 동기화 정상 — 규칙 34개 · 전거 10개`.

### 12-4. 체험관 `presentation/lacuna.html`

- 방문자 브라우저가 `https://archive-tools-mcp.vercel.app/api/mcp` 를 **JSON-RPC**(`tools/call` · `curation_lacuna`)로 직접 호출합니다.
  서버에 교차 출처 헤더를 넣었습니다(`OPTIONS` 204 · `Access-Control-Allow-Origin: *` · 허용 헤더 `Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id, Last-Event-ID`).
- 191건 문서 선택기 · 대표 사례 4개 · 문맥 `⟦□⟧` 강조 · 후보·신뢰도·근거·IIIF 링크 렌더링 · 오프라인/CORS 폴백 · 응답 원문 토글.
- 라이브 확인: `EP.02#2` → 日(높음 0.62) · `EP.145#1` → 防禦(높음 0.82). 허브(`presentation/index.html`)에 카드 연결.
- 손 화면 점검(390×844, `tools/web-ui-audit.py`):
  ```
  $ python3 tools/web-ui-audit.py --shot-dir browser/audit \
      --url https://changgi.github.io/archive-tools/presentation/lacuna.html
  뷰포트 390×844 · 문서 폭 390 · 누를 것 13개 · OK — 결함 없음
  RESULT: PASS — 1/1곳 점검
  ```
  (허브 `index.html`·`deck.html`도 같은 날 390×844 **PASS 2/2**)

### 12-5. 배포 — commit `a897fba9`

| 워크플로 | 실행 | 결과 |
|---|---|---|
| `mcp` | [46756418475](https://github.com/changgi/archive-tools/actions/runs/46756418475) | **success** |
| `deploy-prebuilt` | [46756418527](https://github.com/changgi/archive-tools/actions/runs/46756418527) | **success** |
| `pages` | [46757707256](https://github.com/changgi/archive-tools/actions/runs/46757707256) | **success** |
| `selftest` | [46757710599](https://github.com/changgi/archive-tools/actions/runs/46757710599) · 최종 상태 재확인 [46760011965](https://github.com/changgi/archive-tools/actions/runs/46760011965)(workflow_dispatch) | **success** (plugin 6 job) |

첫 푸시(`e3bf2a9e`)에서 `mcp`가 **실패**했습니다 — `verify_endpoint.py`의 `EP.145#1` 기대값이 `防禦 — 신뢰도 중간`이었는데
엔진이 정확해져 `높음`을 냈기 때문입니다. 기대값을 `높음`으로 갱신(`5bb8a91f`)한 뒤 전 워크플로가 통과했습니다.

### 12-6. 운영 재실측 — 2026-12-02 07:1x (KST)

```
verify_endpoint.py --repeat 5   PASS — 23/23건 · 같은 질의 5회 바이트 일치(해시 1개)
golden_10.py                    PASS — 10/10문항 · 도구 계약 3/3 (25회 호출)
stress_edge.py --repeat 5       PASS — 엣지케이스 54/54건 · 모호한 안내 0건
load_fuzz.py --parallel 15 --rounds 3
                                부하 PASS — 45/45 HTTP 200 · p50 193ms · p95 351ms · 최대 670ms · 오류 0
                                퍼징 19/19 PASS · 생존 PASS (health 200 · 180ms)
```

교차 출처 실측:

```
OPTIONS /api/mcp  → 204 · Access-Control-Allow-Origin: * · Allow-Methods GET, POST, DELETE, OPTIONS
POST    /api/mcp  → 200 · Access-Control-Allow-Origin: * · curation_lacuna("EP.145#1") → 防禦 — 신뢰도 높음 (0.82)
```

### 12-7. 증빙 PDF·드라이브·제출 탭 동기화

- 증빙 PDF 재조판 — **8쪽**(9-4절 「13번째 도구 curation_lacuna — 읽지 못한 글자(□) 추정」 신설, 13도구·계약 23/23·골든 10+3·엣지 54/54로 갱신).
  전 페이지 육안 검수. 조판 도구 결함 2건 수정: HTML 주석 노출, 코드 스팬의 한자 미표시(모노 글꼴에 한자 없음).
- `presentation/files/` 와 `downloads/be_my_agent_2026/` 동일본 · SHA-256 `273ca8bc…158c` (119,302B · 8쪽).
- 구글 드라이브 `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools`
  — 증빙 PDF(`1OPd4pv…`)·MD(`1tTlP4R…`)를 `--replace` 로 교체, 다시 내려받아 SHA-256 일치 확인(양쪽 동일).
- AIFactory 아레나 「2026 비 마이 에이전트」 제출 탭 — **④ 기타 증빙·설명 자료만** 교체(203KB → **119KB** · 12월 2일 07:23 · 기록 6).
  ① 기획(제안)서(1.1MB · 06:43)는 그대로 두었습니다. 제출본을 다시 내려받아 SHA-256 `4d92ef72…` 일치 확인.
  증빙: `downloads/be_my_agent_2026/_verify/aifactory_slot4_before_2026-12-02.png` · `…_final_2026-12-02.png`.

### 12-8. 이번 판에서도 그대로인 것

- 원문·판독 데이터 변경 **0건** (CI가 매 실행 `docs` 원문을 비교) · 데이터 지문 `sha256 5fe988d2…`
- 도구 13종 전부 readOnly · idempotent · `openWorld`는 `aks_*` 3종만 · 응답 24KB 상한 · 같은 입력 → 같은 바이트

---

## 13. 임의 텍스트 추론 · 체험관 입력·딥링크 · 3D 전시관 연결 — 2026-12-02 (운영)

`curation_lacuna`에 **임의 텍스트(`text`) 추론**을 넣고, 발표 허브 체험관(`presentation/lacuna.html`)에
**「직접 한문 입력 테스트」 탭**과 **`?id=`·`?ep=` 딥링크**를 붙였습니다. 3D 가상 전시관
(`examples/museum.html`)에서는 지금 앞에 있는 편에 □가 있으면 체험관으로 이어집니다.
원문 불변·readOnly·idempotent·24KB 상한·같은 입력 → 같은 바이트 계약은 그대로입니다.

### 13-1. 도구 계약에 더한 것

| 입력 | 뜻 |
|---|---|
| `text` | □(빈칸)를 넣은 임의의 고문서 한문 — 최대 2,000자. `id`·`ep` 없이 이것만 주면 코퍼스 748건을 기준으로 즉시 추론 |
| `doc_type` | `text`의 문서 유형(선택). 규칙의 유형 정합(`types`)에 씀 — 예: 전령·간찰·차첩·소지 |

- 우선순위: `id` > `ep` > `text` > 데이터셋 개요. `text`와 함께 `id`·`ep`가 오면 그쪽을 먼저 보고,
  응답 끝에 `※ text도 함께 왔지만 id·ep를 먼저 봤습니다`로 밝힙니다.
- 실패는 크래시 없이 한국어 한 줄:
  - 빈 값·공백만 → `text가 비었습니다 — □(빈칸)를 넣은 한문 한두 줄을 주세요. 예: text="陰曆八月二十□行 景孝殿忌辰祭"`
  - □ 없음 → `text에 □(빈칸)가 없습니다 — … 지워졌거나 읽지 못한 자리를 □로 바꿔 다시 보내 주세요.`
  - 2,000자 초과 → `text는 2,000자까지입니다 — 받은 값 2,001자. …`
- 응답은 문서 조회와 **같은 줄 모양**입니다 — 빈칸마다 `문맥 ⟦□⟧` · `후보: 글자 — 신뢰도 (점수)` ·
  `근거 ②/④/④-b …` · `대안: …`, 끝에 `미확정 추정 가설 — 원문 □ 불변`.

### 13-2. 실측 — 로컬 빌드 산출물

```
verify_endpoint.py --url http://127.0.0.1:3111/api/mcp --repeat 3 --skip-live
curation_lacuna(text="陰曆八月二十□行 景孝殿忌辰祭") — 日          PASS  1,696B  0.19s
curation_lacuna(text="兼□□使爲差定事", doc_type="전령") — 防禦      PASS  2,033B  0.18s
curation_lacuna(text 공백만) — 한국어 안내                       PASS    137B
curation_lacuna(text □ 없음) — 한국어 안내                      PASS    209B
curation_lacuna(text 2,001자) — 한국어 거부                     PASS    181B
RESULT: PASS — 26/26건 · 같은 질의 3회 실행 바이트 일치(해시 1개)
```

```
stress_edge.py --url … --repeat 3 --skip-live
PASS  text 공백만 · text 줄바꿈·탭만 · text □ 없음 · text 2,001자(상한 초과) · text 2,000자(상한 바로 아래)
      · text □만 있음 · text 이모지·기호 섞임 · text 여러 줄(2자리) · text + 없는 문서 id · text + 있는 문서 id(id 우선)
      · text + doc_type 모르는 유형 · text + field=read
RESULT: PASS — 엣지케이스 62/62건 · 모호한 안내 0건
```

### 13-3. Python ↔ JS 1:1 대조 — 임의 텍스트 6종 · 불일치 0건

`lacuna_infer.py --text … --ref-curation mcp/data/curation.json`과 `lib/lacuna.js`의 `analyzeQuery`가
**같은 후보·같은 점수·같은 출처**를 내는지 대조합니다(`mcp/scripts/lacuna_text_parity.mjs`).

```
$ node mcp/scripts/lacuna_text_parity.mjs
  ✓ 1. 陰曆八月二十□行 景孝殿忌辰祭     1자리 · 日(높음 0.62) · 코퍼스 0건
  ✓ 2. 兼□□使爲差定事                1자리 · 防禦(높음 0.82) · 코퍼스 4건
  ✓ 3. 伏□ 尊照 上狀                 1자리 · 惟(높음 0.93) · 코퍼스 5건
  ✓ 4. 贈嘉善大夫 □曹參判兼同知經筵      1자리 · 吏(높음 0.64) · 코퍼스 8건
  ✓ 5. 右謹□ 伏惟 尊體候萬安           1자리 · 拜(중간 0.44) · 코퍼스 0건
  ✓ 6. 崇禎紀元後四乙卯三月□日 …         2자리 · 一(낮음 0.26)
  ✓ 안내 문구 일치 — 빈 값 · 공백만 · 줄바꿈·탭만 · □ 없음 · 2,001자
임의 텍스트 6종 · 빈칸 7자리(8자) · 대조 6건 · 불일치 0건
```

문서 코퍼스 대조도 그대로입니다 — `lacuna_parity.mjs` **748문서 · 808자리 · 불일치 0건**.
이번에 회차 없는 문서의 키를 `PS#n` → `slug#o`로 맞춰, 두 판이 서버 `docRef`와 같은 출처 이름을 씁니다.

### 13-4. 체험관 — 직접 입력 · 딥링크 (390×844)

- `?id=EP.145#1` → `EP.145#1` 문서를 바로 호출(주소의 `#1`은 조각이라 `?id=EP.145`와 합쳐 읽음), `?ep=2` → 그 편의 □ 있는 문서 목록.
- 「직접 한문 입력 테스트」 탭 — 한문(2,000자·`Ctrl`+`Enter`)과 문서 유형(선택), 예시 프리셋 4종(兼□□使·伏□·□曹·二十□行).
- 결과 뒤 주소도 `?id=EP.145#1`·`?ep=2`로 동기화 — 그대로 복사해 공유하면 같은 화면이 열립니다.

```
$ python3 tools/web-ui-audit.py --url https://changgi.github.io/archive-tools/presentation/lacuna.html
    뷰포트 390×844 · 문서 폭 390 · 누를 것 15개 · OK — 결함 없음

(같은 잣대로 화면 안에서 잰 세 모드 — 문서 · 편 · 입력)
(?id=EP.145#1) 문서 폭 390 · 넘침 0 · 겹침 0 · 11px 미만 0 · 24px 미만 누를 것 0
(?ep=2)        문서 폭 390 · 넘침 0 · 겹침 0
(입력 모드)     문서 폭 390 · 넘침 0 · 겹침 0 · 콘솔 오류 0
```

- 대비(WCAG AA) — 본문·보조 글자·칩·표·경고 상자 전부 4.5:1 이상. 버튼은 그라데이션 바탕이라
  배경색 계산에서 투명으로 잡히는 1건이 남지만, 실제 값은 글자 `#1b1409` 대 바탕 `#D8A869` **8.45:1**(밝은 끝 12.15:1).
- `prefers-reduced-motion: reduce` — 전환·애니메이션·부드러운 스크롤을 끕니다.
- 허브(`presentation/index.html`)도 같은 날 390×844 **PASS**(추가한 `code` 라벨이 9.9px이던 것을 본문 글자로 바꿈).

### 13-5. 3D 전시관 — 편별 빈칸 근거로 잇기

- 편마다 본문 □를 엔진과 같은 기준(해설·범례 문구 속 기호 제외)으로 세어 데이터에 싣습니다 —
  **91편 · 문서 179건(회차 있는 문서 170건) · 본문 743자리**. 756자리 가운데 13자리는 해설·범례 문구 속 기호입니다.
  (「□가 있는 문서 186건」은 그 기호까지 포함한 수 — 본문만 세면 original 174 · read 92 · 합집합 179.)
- HUD 「□ 빈칸 근거 · EP.n」 — 앞에 있는 편에 □가 있을 때만 나타나고, 오버레이(패널)가 열리면 패널 안
  「빈칸(□) 추정 근거 보기 →」 버튼으로 바뀝니다. 둘 다 `../presentation/lacuna.html?id=EP.x#y`.
- 재생성 결과는 기존 배포본과 **데이터(`lc`) 추가와 위 UI 변경 밖에 차이 없음**(OG·도움말·모바일 규칙 그대로).
  `#ep17` 딥링크·영상관(`?hall=video`)·203편 `exhibit.html`은 손대지 않았습니다.

```
$ python3 tools/web-ui-audit.py --url https://changgi.github.io/archive-tools/examples/museum.html#ep17
    뷰포트 390×844 · 문서 폭 390 · 누를 것 12개 · OK — 결함 없음
(#ep2 · #ep17 · 영상관 모두 넘침 0 · 겹침 0 · 콘솔 오류 0, HUD/progress 겹침 없음)
```

끝에서 끝까지(운영): `#ep17` → HUD `?id=EP.17#5` → 3D 패널 버튼 → 체험관이 `EP.17#5`를 열어 □ 결과를 보여 줌.

### 13-6. CI · 배포 — commit `9afc87f0`

| 워크플로 | 실행 | 결과 |
|---|---|---|
| `mcp` | [46769438496](https://github.com/changgi/archive-tools/actions/runs/46769438496) | **success** (정적 29건 · 빌드 · 로컬 실측 26/26) |
| `deploy-prebuilt` | [46769438157](https://github.com/changgi/archive-tools/actions/runs/46769438157) | **success** (prebuilt · 프로덕션 앨리어스 실측) |
| `pages` | [46769435624](https://github.com/changgi/archive-tools/actions/runs/46769435624) | **success** |
| `selftest` | [46769438097](https://github.com/changgi/archive-tools/actions/runs/46769438097) | **success** (plugin 6 job) |

문서·화면 정리 커밋 `8eb98a87`의 실행도 같습니다 — `mcp` [46770579744](https://github.com/changgi/archive-tools/actions/runs/46770579744) · `deploy-prebuilt` [46770579795](https://github.com/changgi/archive-tools/actions/runs/46770579795) · `pages` [46770577199](https://github.com/changgi/archive-tools/actions/runs/46770577199) · `selftest` [46770579793](https://github.com/changgi/archive-tools/actions/runs/46770579793) — **전부 success**.

CI의 정적 검증에 이번 판 검사를 더했습니다 — `curation_lacuna(text="兼□□使爲差定事") → 防禦(높음) · 코퍼스 4건`,
`text 인자 안내(빈 값 · □ 없음 · 2,000자 초과)`, `text · doc_type 스키마 선언` (전부 통과 29건).

### 13-7. 운영 실측 — 2026-12-02 08:2x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
  curation_lacuna(text=…) 5건 포함            PASS
RESULT: PASS — 28/28건 · 같은 질의 5회 실행 바이트 일치(해시 1개)

golden_10.py                                  PASS — 10/10문항 · 도구 계약 3/3 (25회 호출)
stress_edge.py --repeat 5                     PASS — 엣지케이스 66/66건 · 모호한 안내 0건
load_fuzz.py --parallel 15 --rounds 2         부하 PASS · 퍼징 19/19 PASS · 생존 PASS
```

교차 출처(브라우저 직접 호출): `OPTIONS → 204 · Access-Control-Allow-Origin: *`,
`POST text="兼□□使爲差定事" → 防禦 — 신뢰도 높음 (0.82)`.

체험관·전시관(운영, 390×844): 딥링크 2종 · 직접 입력 · □ 없음 안내 · 3D HUD/패널 링크 · 3D→체험관 이동 모두 PASS, 콘솔 오류 0.

### 13-8. 이번 판에서도 그대로인 것

- 원문·판독 데이터 변경 **0건** · 데이터 지문 `sha256 5fe988d2…` · 도구 13종 전부 readOnly · idempotent · `openWorld`는 `aks_*` 3종만
- 기존 호출(`id`·`ep`·`field`·`max_candidates`)은 코드 경로가 그대로 — `id="EP.02#2"` 2,061B · `id="EP.145#1"` 2,180B · `ep="145"` 874B(v1.1.0과 같은 값).
  데이터셋 개요만 임의 텍스트 사용법 한 줄이 늘어 1,011B → 1,196B.

---

## 14. v1.2.0 — 잔획·부수 단서(⑥) · 규칙 64종 · 체험관·허브·PDF 동기화 — 2026-12-02 (운영)

`curation_lacuna`에 **⑥ 잔획·부수 단서(`partial_clue`)** 를 더하고, 규칙을 34종에서 **64종**으로 늘렸습니다.
Unihan `kRSUnicode`·`kTotalStrokes`로 만든 부수 사전(한자 20,990자 · 단서 122종)을 파이썬·JS가 함께 읽고,
후보를 교차 가중·재정렬합니다. **맞는 후보가 없으면 끼워 맞추지 않고** `clue_mismatch`와 경고로 밝힙니다.
원문 `□` 불변·미확정 표시·readOnly·idempotent·24KB·같은 입력 → 같은 바이트 계약은 그대로입니다.

### 14-1. 도구 계약에 더한 것

| 입력 | 뜻 |
|---|---|
| `partial_clue` | 흐릿하게 남은 부수·변방(`氵`·`亻`·`言`·`辶`·`艹`·`日`·`木`·`心` …), 이름(`삼수변`·`사람인변`·`책받침`·`날일`·`나무목`·`초두머리`), 총획(`10획`), 둘을 함께(`氵 10획`). `id`·`ep`·`text` 어느 쪽에도 쓸 수 있다 |

- 단서에 맞는 후보를 **앞에** 놓고 점수를 더합니다(일치 +0.12). 다른 근거가 강해도 보이는 필획과 어긋나는 후보를 앞세우지 않습니다.
- 단서에 맞는 후보가 없으면 **후보를 바꾸지 않고** `clue_mismatch: true` + `부분 단서 '…'에 맞는 후보가 없습니다 — 후보를 단서에 끼워 맞추지 않았습니다` 경고.
- 모르는 단서(예: `가`)는 크래시 없이 쓸 수 있는 형태(부수 글자·이름·총획)를 한국어로 안내하고 단서 없이 계속합니다.
- 부수 표에 없는 글자는 `None`(모른다)으로 두고 단정하지 않습니다.
- 결과 JSON: `partial_clue`(요청·해석), 항목마다 `clue`·`clue_mismatch`, 후보마다 `clue_match`·`clue_only`.
- 보고서: 머리글 `⑥ 잔획·부수 단서: …`, 후보 근거 `근거 ⑥ 잔획·부수 단서: 日 날일 일치 (日 4획)`.

규칙 64종 = 기존 34 + 관제 14(의정부·승정원·사간원·사헌부·비변사·승지·판서·참판·당상·육조·경연·춘추관) + 경전 7(論語·大學·中庸·四書·仁義·天地·千字文) + 투식 8(頓首·百拜·敢此·傳令·諭旨·敎旨·差定·上書) + 기존 보강.
전거 10 → 13종(在明明德·率性之謂道·學而時習之).

### 14-2. 실측 — 로컬 (커밋 `ae6ee75f` · `4ab74650`)

```
python3 mcp/scripts/sync_lacuna_rules.py --check     lacuna_rules.js 동기화 정상 — 규칙 64개 · 전거 13개
python3 mcp/scripts/build_lacuna_radicals.py --check lacuna_radicals.js 동기화 정상 — 단서 122종 · 글자 20,990자
python3 …/lacuna_infer.py --selftest                 SELFTEST OK (35검사 — 단서 해석·가중·불일치·원문 불변 포함)
lacuna_infer.py --curation mcp/data/curation.json --field both
  문서 191/748건, 빈칸 1,059자(756자리), 후보 339개 (높음 12, 중간 17, 낮음 310)
node scripts/lacuna_parity.mjs --python …            748문서 · 808자리 · 불일치 0건
node scripts/lacuna_text_parity.mjs                  임의 텍스트 10종(단서 4종 포함) · 불일치 0건
node scripts/ci-verify.mjs                           전부 통과 34건
```

`ci-verify`에 더한 검사 — 부수 사전 동기화(radicals.json = lacuna_radicals.js) · 단서 해석(氵=삼수변=85 · 1획 · 모르는 값 안내) ·
단서 재정렬(日 단서 → 日 0.74, 氵 단서 → 불일치 5건 그대로) · `partial_clue` 스키마 선언 · 규칙 50종 이상.

### 14-3. 잔획·부수 단서 실측 — 전/후 (운영 응답)

| 입력 | 단서 없음 | 단서 있음 |
|---|---|---|
| `崇禎紀元後四乙卯三月□日` | 一 낮음 0.26 (1,589B) | `1획` → **一 중간 0.38** · `근거 ⑥ … (一 1획)` (1,827B) |
| `陰曆八月二十□行 景孝殿忌辰祭` | 日 높음 0.62 (1,672B) | `日` → **日 높음 0.74** (—) |
| `陰曆八月二十□行 景孝殿忌辰祭` | 日 높음 0.62 | `氵` → 日 그대로 + `⑥ … 맞는 후보가 없습니다 — 끼워 맞추지 않았습니다` (1,979B) |
| `承□院` | 政 중간 0.44 | `氵` → 政 그대로 + 머리글 `단서에 맞는 후보가 없어 끼워 맞추지 않았습니다` (1,387B) |
| `兼□□使爲差定事`(전령) | 防禦 높음 0.82 | `사람인변` → 防禦 그대로(일치 없음) + 불일치 안내 |

원문 `□`는 어느 경우에도 바뀌지 않습니다(CI·selftest가 검사).

### 14-4. 운영 실측 — 2026-12-02 09:2x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                          RESULT: PASS — 28/28건 · 같은 질의 5회 바이트 일치(해시 1개)
golden_10.py                              RESULT: PASS — 10/10문항 · 도구 계약 3/3 · 25회 호출
stress_edge.py                            RESULT: PASS — 엣지케이스 66/66건 · 모호한 안내 0건
load_fuzz.py                              부하 45/45 HTTP 200 · p50 196ms · p95 305ms · 최대 607ms
                                          퍼징 19/19 PASS · 생존 PASS
```

응답 크기(운영): `id="EP.02#2"` **2,037B** · `id="EP.145#1", field=all` **3,366B** · `ep="145"` **874B** ·
데이터셋 개요 **1,387B**(단서 사용법 한 줄 추가) · `text="陰曆八月二十□行…"` **1,672B** ·
`text=…, partial_clue="1획"` **1,827B**.

### 14-5. 체험관·허브 (운영, 390×844)

```
lacuna.html                                       뷰포트 390×844 · 문서 폭 390 · OK — 결함 없음
lacuna.html?text=崇禎紀元後四乙卯三月□日&clue=1획   문서 폭 390 · OK — 결함 없음 · 콘솔 오류 0
presentation/index.html                           문서 폭 390 · OK — 결함 없음
RESULT: PASS — 3/3곳
```

- 체험관 「직접 한문 입력 테스트」에 ⑥ 칩 9종(없음·氵·亻·言·辶·日·木·艹·忄)과 직접 입력, 프리셋 「잔획 1획 → 一」, `?clue=` 딥링크 동기화.
- 결과에 `⑥ 잔획·부수 단서` 머리글과 후보별 `근거 ⑥ …` 줄, 불일치면 `⑥ … 끼워 맞추지 않았습니다` 줄.
- 허브: 13도구·규칙 64종·⑥·체험관·3D 전시관(91편 179건 743자리) 연결 문구 반영.
- 화면: `work/lac_audit/live/changgi.github.io-archive-tools-presentation-lacuna.html-text=…-390x844.png` · `work/lac_audit/live/clue-result-live-390x844.png`

### 14-6. CI — 커밋별 4종 전부 success

| 커밋 | mcp | deploy-prebuilt | pages | selftest |
|---|---|---|---|---|
| `ae6ee75f` (v1.2.0) | [46777540419](https://github.com/changgi/archive-tools/actions/runs/46777540419) success | [46777540459](https://github.com/changgi/archive-tools/actions/runs/46777540459) success | [46777538289](https://github.com/changgi/archive-tools/actions/runs/46777538289) success | [46777540369](https://github.com/changgi/archive-tools/actions/runs/46777540369) success |
| `4ab74650` (머리글 정직) | [46778423797](https://github.com/changgi/archive-tools/actions/runs/46778423797) success | [46778423718](https://github.com/changgi/archive-tools/actions/runs/46778423718) success | [46778421074](https://github.com/changgi/archive-tools/actions/runs/46778421074) success | [46778423752](https://github.com/changgi/archive-tools/actions/runs/46778423752) success |

### 14-7. 제출 문서 재조판

| 문서 | 쪽 | SHA-256 | 내용 |
|---|---:|---|---|
| `archive_tools_mcp_proposal_v2.pdf` | 23 | `b1d420d1…bb5b` | ⑥ 행·여섯 근거·756자리/339자리/808자리·규칙 64종·28/28·66/66·최신 응답 크기 |
| `archive_tools_evidence_and_improvements.pdf` | 10 | `ab42b37e…f6e2` | 179건(원문 174·판독 92)·⑥ 단서 20,990자/122종·v1.2 비교표·66/66·p95 305ms |

전 페이지(23+10쪽)를 PNG로 렌더해 육안 검수했습니다 — 넘침·겹침·깨진 글자 0(한자가 든 코드 조각은 Sans로 짚어 렌더).

### 14-8. 배포·제출 탭 동기화 (2026-12-02 09:3x)

| 곳 | 무엇 | 확인 |
|---|---|---|
| GitHub Pages | `presentation/files/archive_tools_mcp_proposal.pdf` · `…_v2.pdf` | 내려받아 SHA-256 `b1d420d1…bb5b` 일치 |
| GitHub Pages | `presentation/files/archive_tools_evidence_and_improvements.pdf` | SHA-256 `ab42b37e…f6e2` 일치 |
| Google Drive | `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools` 의 기획서·증빙 PDF·md 4개 | `--replace`(파일 ID 유지) · 기획서 1,151,731B · 증빙 254,572B |
| AIFactory 아레나 #1 기획(제안)서 | `archive_tools_mcp_proposal_v2.pdf` **1.2MB · 2026-12-02 09:41** | 내려받아 SHA-256 `b1d420d1…bb5b` **일치** · 23쪽 |
| AIFactory 아레나 #4 증빙·설명 자료 | `archive_tools_evidence_and_improvements.pdf` **255KB · 09:42** | 내려받아 SHA-256 `ab42b37e…f6e2` **일치** · 10쪽 |

- 아레나 #1은 첫 바꾸기가 올린 파일 이름(`proposal_v12.pdf`)으로 기록됐다가, 최종본을 원래 이름(`archive_tools_mcp_proposal_v2.pdf`)으로 다시 올려 이름·내용 모두 맞췄습니다(두 번째 시도의 `upload-url` 시간 초과는 화면 경고만 남고 첫 교체본을 건드리지 않았습니다). 다시 읽어 두 항목 모두 `제출됨`·해시 일치를 확인했습니다.
- 문서 커밋 `969719d9`의 CI는 `mcp` [46779545840](https://github.com/changgi/archive-tools/actions/runs/46779545840) · `deploy-prebuilt` [46779545815](https://github.com/changgi/archive-tools/actions/runs/46779545815) · `pages` [46779544229](https://github.com/changgi/archive-tools/actions/runs/46779544229) — 전부 success. 최종 PDF 커밋 `11605685`는 `pages` [46780952339](https://github.com/changgi/archive-tools/actions/runs/46780952339) success(문서·PDF만 바꾼 커밋이라 `mcp`·`deploy-prebuilt`·`selftest`는 경로 필터로 실행되지 않음).
- 화면: `browser/arena_final_item1-2026-12-02-094340.png` · `browser/arena_final_item4-2026-12-02-094435.png` · `browser/arena_submission_v12-2026-12-02-093601.png`

## 15. v1.2.1 — 체험관 일괄 분석·보고서 내보내기 · 허브 MCP 원클릭 연결 — 2026-12-02 (운영)

심사위원과 연구자가 **여러 문장을 한 번에** 넣고 결과를 **문서로 바로 가져갈 수 있게** 체험관을 넓히고,
허브에서 **자기 에이전트에 이 서버를 바로 붙일 수 있는 설정**을 복사하게 했습니다. 서버 코드·데이터·계약은
그대로이고(도구 13종 · 같은 입력 → 같은 바이트 · 원문 `□` 불변), 바뀐 것은 `presentation/` 두 쪽과 생성기입니다.
커밋 `80566283`.

### 15-1. 더한 것

| 곳 | 더한 것 | 지키는 것 |
|---|---|---|
| `presentation/lacuna.html` — 「직접 한문 입력 테스트」 | **한 문장 / 일괄 분석** 토글. 줄바꿈으로 나눈 훼손 한문 **최대 10문장**을 순서대로 호출해 한 화면에 쌓기(줄마다 같은 `doc_type`·`partial_clue` 적용) | 기존 단일 테스트 동작 그대로 · ⑥ 단서 칩 9종 그대로 |
| 같은 곳 — 입력 검증 | 빈 줄은 건너뜀 · `□` 없는 줄·2,000자 초과·11번째 줄은 **이유를 붙여** 건너뜀 안내 · 한 문장 모드에 여러 줄을 붙여넣으면 일괄로 이어짐 | 오류로 멈추지 않고 부분 결과를 남김 |
| 같은 곳 — **Markdown 보고서 복사** | 입력·시각·도구·유형·⑥ 단서 + 문장별 문맥·후보·신뢰도·대안·근거 + **적용된 근거 ①~⑥ 범례(건수)** · 클립보드 실패 시 직접 선택할 수 있는 대체 상자 | 본문에 **미확정 가설(원문 □ 불변)** 문구 필수 포함 |
| 같은 곳 — **JSON 내보내기** | `lacuna-report-YYYYMMDD-HHmmss.json` — 같은 내용을 구조화(`entries[].boxes[].candidates[].evidence`)하고 **도구 응답 원문 `raw`** 까지 보존 | `disclaimer`·`evidence_applied` 필드 포함 |
| 딥링크 | `?text=` 에 줄바꿈이 있으면 일괄 모드로 열고 그대로 실행 · `?type=`·`?clue=` 는 모든 줄에 적용 | `?id=`·`?ep=`·한 줄 `?text=` 동작 그대로 |
| `presentation/index.html` | **MCP 클라이언트 연결** 카드 — Endpoint URL 복사 · **Claude Desktop / Cursor / 범용 HTTP MCP(JSON)** 탭별 설정 스니펫 · 설정 복사 · `curl` 헬스체크 명령 복사 | 먹·한지·청자 토큰 그대로 · 390×844 무결점 |

Claude Desktop은 `claude_desktop_config.json`에서 `"type": "http"`를 읽지 않으므로, 카드에는 **설정 → 커넥터 →
사용자 지정 커넥터 추가** 경로와 `mcp-remote` 다리 설정을 함께 적었습니다(Cursor·범용은 `url`/`type: http` 그대로).

### 15-2. 로컬 실측 — 기능 시나리오 (`127.0.0.1:8765`, 엔드포인트는 운영)

```
단일 · 兼□□使爲差定事(전령)            → 防禦 높음 0.82 · Markdown 1,440자(주의문구·근거 포함)
일괄 · 4문장(兼□□使 / 伏□ / 二十□行 / 三月□日) → 카드 4 · 후보 4자리 · 0.7초 · 콘솔 오류 0
   Markdown 2,913자 · JSON 11,559B · 근거 적용 ①3 ②9 ③0 ④4 ⑤0 ⑥0
   클립보드 복사 2,913자 바이트 일치 · JSON 다운로드 lacuna-report-20261202-113503.json 18,905B
일괄 상한 · 12줄(10문장 + □없는 1줄 + 빈 줄)  → 카드 10 · "건너뛴 줄 11번째(한 번에 10문장까지)" · 1.6초
단일 모드에 두 줄 붙여넣기             → 일괄로 전환 · 카드 2
□ 없는 입력                            → "□(빈칸)가 없습니다" 안내(기존 문구 그대로)
딥링크 ?text=두 줄&clue=日              → 일괄 카드 2 · 주소 유지
딥링크 ?text=崇禎…三月□日&clue=1획      → 一 중간 0.38 (단서 반영)
딥링크 ?id=EP.145#1 · ?ep=2             → 문서 카드 · 편 문서 목록 1건
허브 3탭 · 설정 복사(JSON 파싱 mcpServers.archive-tools) · curl 복사(4줄 일치) · URL 복사 — 전부 실동작
```

### 15-3. 운영 실측 — 2026-12-02 11:4x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                     RESULT: PASS — 28/28건 · 같은 질의 5회 바이트 일치(해시 1개)
golden_10.py                         RESULT: PASS — 10/10문항 · 도구 계약 3/3 · 25회 호출
stress_edge.py                       RESULT: PASS — 엣지케이스 66/66건 · 모호한 안내 0건
   curation_lacuna  n=15  min 184 · median 190 · p95 218 · max 255ms
   큐레이션 8종      n=15  median 189~195ms · aks_manifest(실시간) median 3,398 · p95 4,376ms
lacuna.html?text=4문장(라이브)        카드 4 · "일괄 4문장 모두 운영 서버 응답" · 1.0초 · 복사 실동작 일치
```

### 15-4. 화면 (390×844 실렌더, 넘침·겹침·작은 글씨·누름 크기·콘솔 오류)

```
로컬  index.html / lacuna.html / lacuna.html?text=4문장&clue=日   RESULT: PASS — 3/3곳
라이브 changgi.github.io 동일 3곳(문서 폭 390 유지)              RESULT: PASS — 3/3곳
```

- `work/lac_audit/v121/batch-input-390x844.png` — 일괄 토글·4줄 입력·"46 / 2,000자 · 4문장 / 최대 10"
- `work/lac_audit/v121/batch-result-390x844.png` — 내보내기 바(복사·JSON)·"미확정 가설(원문 □ 불변)·근거 ①~⑥ 포함"
- `work/lac_audit/v121/batch-entries-390x844.png` — 문장별 카드(번호·원문·후보 요약·근거·대체 후보·원문 응답)
- `work/lac_audit/v121/export-copied-390x844.png` — "복사됨 ✓ (2,913자)"
- `work/lac_audit/v121/hub-connect-390x844.png` · `hub-connect-cursor-390x844.png` — 연결 카드 3탭·복사·curl
- `work/lac_audit/v121/live/live-batch-export-390x844.png` · `live-hub-connect-390x844.png` — 배포본 같은 화면
- 내보낸 본문 표본: `work/lac_audit/v121/batch-report.md` · `batch-report.json`

### 15-5. CI — 커밋 `80566283`

| 워크플로 | 실행 | 결과 |
|---|---|---|
| mcp | [46796243163](https://github.com/changgi/archive-tools/actions/runs/46796243163) | success |
| deploy-prebuilt | [46796243181](https://github.com/changgi/archive-tools/actions/runs/46796243181) | success |
| pages build and deployment | [46796241114](https://github.com/changgi/archive-tools/actions/runs/46796241114) | success |
| selftest | [46796243255](https://github.com/changgi/archive-tools/actions/runs/46796243255) | success |

### 15-6. 이번에 하지 않은 것

- 아레나 #1·#4 제출 PDF 교체는 하지 않았습니다(서버·데이터·도구 계약 변화가 없어 기획서 수치가 그대로입니다).
- 일괄 분석은 **브라우저가 순서대로 10번 호출**하는 방식입니다(서버에 batch 인자를 더하지 않음). 문장 하나가
  25초를 넘기면 그 줄만 실패로 남고 나머지는 계속 진행합니다.

## 16. v1.2.2 — 코퍼스 빈칸 탐색(179건·91편) · 골든 15문항 · 개요 안내문 수정 — 2026-12-02 (운영)

빈칸을 **찾아 들어가는** 길을 넓혔습니다. 지금까지 체험관은 `id`·`ep`를 직접 넣거나 대표 사례 4개만 눌러 볼 수
있었는데, 이제 **본문에 `□`가 있는 문서 179건·91편 전체를 한 화면에서** 유형·신뢰도·검색어로 좁혀 보고 카드에서
바로 라이브 추정과 3D 전시관으로 넘어갑니다. 골든 평가도 빈칸 추정의 네 갈래(⑥ 단서 일치·불일치·임의 텍스트·편
조회)와 코퍼스 개요를 더해 **10 → 15문항**으로 넓혔습니다. 커밋 `20a64187`(화면·생성기) · `32ec4554`(평가·도구).

### 16-1. 더한 것

| 곳 | 더한 것 | 지키는 것 |
|---|---|---|
| `presentation/lacuna.html` — 세 번째 탭 **「코퍼스 빈칸 탐색 179」** | 본문 빈칸 문서 **179건·91편** 인덱스(경량 JSON 23.2KB 내장) · 필터 3종(문서 유형 **85종**(건수 표시) · 최고 신뢰도 `전체/중간 이상/높음` · 검색 `편 번호·제목·원문 일부`) · 카드(**EP.145#1 · 유형 · □ 자리·글자 · 대표 후보+신뢰도 배지+점수 · 2줄 원문 스니펫**) · 모바일 **20건씩 더 보기** · `?tab=index` 딥링크 | 기존 탭·딥링크 그대로(`?id=`·`?ep=`·`?text=`·`?clue=`) · ⑥ 칩 9종 · 일괄 분석 · Markdown/JSON 내보내기 |
| 같은 곳 — 카드 버튼 2개 | **「빈칸 추정 보기」** = 그 문서를 운영 서버 `curation_lacuna`에 즉시 호출해 문서 탭 결과로 표시 · **「3D 박물관에서 보기」** = `../examples/museum.html#ep{번호}` | 편이 없는 문서 9건(편 밖 문중 문서)은 전시관에 자리가 없어 버튼을 두지 않음 |
| `tools/build-lacuna-page.py` | 빌드 때 **플러그인 엔진(lacuna_infer.py)을 그대로 import**해 `analyze()` 1회 → 화면 수치가 도구 답과 같은 기준(해설·범례 문구 속 기호 제외) · 문서마다 **신뢰도 점수가 가장 높은 후보**를 대표로 고름 | 엔진·데이터를 복제하지 않음(단일 출처) · 제목 46자 말줄임 · 결정적 출력(같은 입력 → 같은 HTML) |
| `mcp/evals/golden_10.py` | **15문항**(파일 이름·실행 명령 그대로): ⑪ ⑥ 총획 단서 `1획` → `一(중간)` ⑫ ⑥ 불일치 `氵` → `日` 유지·"끼워 맞추지 않았습니다" ⑬ 임의 텍스트 `兼□□使`+전령 → `防禦`·④ `EP.145#3` ⑭ `ep=145` → 3건·`防禦` ⑮ 코퍼스 개요 합계 **756자리·1,059자** + 범례 전용 문서 표기 | 기존 10문항·정답 그대로 · 도구 계약 점검 3건 그대로 |
| `mcp/lib/lacuna.js` | 도구 개요의 '임의 텍스트' 안내가 템플릿 리터럴이 아니어서 **`${counts.docs + counts.docs_pre_series}`가 그대로 새어 나오던 것**을 백틱으로 고침 → `코퍼스 748건` | 응답 본문·수치·바이트 결정성 그대로 |

### 16-2. 인덱스 실측 — 빌드 출력

```
→ presentation/lacuna.html (106.1 KB) · 빈칸 문서 179건 · 91편 · 756자리(1059글자) · 유형 85종 · 신뢰도 높음 7건
indexData JSON 179건 · 23.2KB · 문서당 대표 후보 1개(신뢰도 높음 7 · 중간 11 · 낮음 102 · 후보 없음 59)
```

- 세는 기준은 도구와 같습니다: `original`(원문) 186건 892자(619자리) + `read`(판독문) 92건 167자(137자리)에서
  **해설·범례 문구 속 기호(12건)를 뺀** 본문 `□`만 — 179건 · 756자리 · 1,059글자.
- 179건 가운데 170건이 편(`EP.n`)에 속해 **91편**, 나머지 9건은 편 배정이 없는 문중 문서(`slug#o`)입니다.

### 16-3. 로컬 실측 — 기능 시나리오 (`127.0.0.1:8765`, 엔드포인트는 운영)

```
?tab=index                       탭 선택 · 패널 표시 · 카드 20건 · "전체 179건 · 필터 없음 — 지금 20건 보임"
유형 소지                        "전체 179건 가운데 17건 · 유형 소지" · 카드 17
최고 신뢰도 높음                 "가운데 7건 · 신뢰도 높음" · 카드 7
최고 신뢰도 중간 이상            "가운데 18건 · 신뢰도 중간 이상"
검색 145                         3건 — EP.145#1·EP.145#4·EP.145#2
검색 兼□                         2건 — EP.145#1·EP.145#4 (스니펫의 ⟦□⟧을 □로 정규화해 일치)
더 보기                          20 → 40 → 60건 · 남은 수 표시 갱신
카드 「빈칸 추정 보기」           문서 탭 전환 · EP.145#1 라이브 응답 · 兼□□使 → 防禦(높음 0.82) · 내보내기 바 표시
카드 「3D 박물관에서 보기」       ../examples/museum.html#ep16 (첫 카드) · #ep2 · #ep8
회귀 ?ep=2                       편 문서 목록 1건(EP.02#2)
회귀 ?text=兼□□使&type=전령      防禦 · 머리글 "유형 전령 · 빈칸 1자리(2자) · 코퍼스 748건"
회귀 일괄 2문장                  2/2 응답 · 0.3초 · Markdown 1,919자 · JSON 6,269자
회귀 문서 고르기(179개)          EP.08#7 라이브 응답
콘솔 오류                        0건
```

### 16-4. 화면 (390×844 실렌더, 넘침·겹침·작은 글씨·누름 크기·콘솔 오류)

```
로컬  lacuna.html / ?tab=index / ?id=EP.145#1                     RESULT: PASS — 3/3곳
라이브 changgi.github.io 동일 3곳(문서 폭 390 유지)               RESULT: PASS — 3/3곳
```

- `work/lac_audit/v122/ix-panel-390x844.png` — 탭·필터 3종·첫 카드(EP.16#1 吏 높음 0.64)
- `work/lac_audit/v122/ix-filter-type-390x844.png` · `ix-filter-high-390x844.png` · `ix-search-390x844.png`
- `work/lac_audit/v122/ix-open-live-390x844.png` — 카드에서 부른 라이브 결과(EP.145#1 · 防禦 · 근거 ②④)
- `work/lac_audit/v122/tabs-390x844.png` — 모바일 3탭 세로 배열(라벨 그대로) · `desktop-index-1280.png` — 넓은 화면 한 줄
- `work/lac_audit/v122/batch-regression-390x844.png` · `deeplink-text-390x844.png` — 기존 기능 그대로
- `work/lac_audit/v122/live/` — 배포본 같은 화면(`…-tab=index-390x844.png` · `museum-ep16-390x844.png`)
- 감사 원자료: `work/lac_audit/v122/audit-local.json` · `audit-live.json`

### 16-5. 라이브 검증 — 2026-12-02 12:0x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                  RESULT: PASS — 28/28건 · 같은 질의 5회 바이트 일치(해시 1개)
golden_10.py                      RESULT: PASS — 15/15문항 · 도구 계약 3/3 · 30회 호출
   ⑪ 一·중간 ⑫ 日·끼워 맞추지 않음 ⑬ 防禦·EP.145#3 ⑭ 3건·防禦 ⑮ 756자리·1059자
stress_edge.py                    RESULT: PASS — 엣지케이스 66/66건 · 모호한 안내 0건
   curation_lacuna n=15 min 182 · median 188 · p95 218 · max 244ms
개요 안내문                        "코퍼스 748건" 정상 표기(수정 전 '${counts.docs + counts.docs_pre_series}' 그대로 노출)
전시관 왕복                       museum.html#ep16 → HUD "□ 빈칸 근거 · EP.16" → lacuna.html?id=EP.16#1
```

### 16-6. CI — 커밋 `20a64187`(화면) · `32ec4554`(평가·도구)

| 워크플로 | 실행 | 결과 |
|---|---|---|
| mcp | [46799650932](https://github.com/changgi/archive-tools/actions/runs/46799650932) | success |
| deploy-prebuilt | [46799651042](https://github.com/changgi/archive-tools/actions/runs/46799651042) | success |
| pages build and deployment | [46799648866](https://github.com/changgi/archive-tools/actions/runs/46799648866) | success |
| selftest | [46799650938](https://github.com/changgi/archive-tools/actions/runs/46799650938) | success |

### 16-7. 이번에 하지 않은 것 / 남은 것

- 아레나 제출 PDF(#1·#4) 교체는 하지 않았습니다(도구 계약·데이터 변화 없음).
- 편 배정이 없는 9건은 3D 전시관에 자리가 없어 「3D 박물관에서 보기」 버튼을 두지 않았습니다(카드·라이브 호출은 그대로).
- 검색은 내장 인덱스의 **부분 문자열 일치**입니다(형태소 분석·초성 검색 없음). 후보 글자로 찾을 때는 `兼□`처럼
  `□`를 넣어도 됩니다(스니펫의 `⟦⟧` 표시를 걷어 내고 비교).

## 17. v1.3.0 — 미해결 문서 59→46건 · MCP 프롬프트 4종·리소스 2종 — 2026-12-02 (운영)

빈칸 추정의 **남은 구멍**과 MCP **풀스펙(prompts/list · resources/list)** 두 가지를 함께 닫았습니다.
후보 없음 문서 59건·낮음 102건의 원문·판독문 앞뒤 문맥을 **전부 출력해** 하나씩 판정하고, 그 자리에서
근거를 댈 수 있는 13종만 규칙으로 더했습니다(규칙 64 → **77종**). 근거를 댈 수 없는 자리는 그대로
비웠습니다 — 초서 언간·인명·지번·가림(마스킹)은 추측하지 않는 것이 이 스킬의 원칙입니다.
같은 커밋에서 MCP 서버에 프롬프트 4종과 리소스 2종을 더해, 도구 13종의 계약은 그대로 두고
"어떤 순서로 부르면 되는가"를 서버가 직접 안내합니다. 커밋 `cfbfe750`(규칙·체험관) · `67c8f26e`(MCP).

### 17-1. 더한 것

| 곳 | 더한 것 | 지키는 것 |
|---|---|---|
| `references/patterns.md` §8-3 + `RULES-JSON` | **규칙 13종**: `seong-gyeong`(聖經賢傳 → 聖, 표준국어대사전·한국민족문화대백과) · `mak-ga`(莫□支 → 可) · `jin-mil`(縝密) · `su-sang`(鬚雪鬢霜) · `yanggi-sang`(같은 답안 '或傷' 반복) · `wi-jang-hu`(哀候) · `gomoek-deung`(白乎等·白乎亦) · `usaeng`(愚生·愚弟) · `gosin-beopjeon`(依法□臣追贈 → 典, 코퍼스 10곳) · `seungcha`(陞差) · `hyojeong-huwanghu`(孝定□ … 祔太廟 → 王, 1906년 문서 — 皇后 추존은 1908년) · `andong-gim`(□동김씨 → 安, 安東金氏) · `jangsa-bangwi`(先破□方 → 12지 폐쇄집합) | 억지 추측 없음 · 원문 `□` 불변 · 낮은 근거는 `low`로만 · 聖經賢傳만 전거로 `medium` |
| `mcp/lib/lacuna_rules.js` | 사전에서 생성(`sync_lacuna_rules.py`) — 규칙 77 · 전거 13 | CI가 `--check`로 동기화 대조 |
| `mcp/app/api/[transport]/route.js` | **프롬프트 4종**(`lacuna-verify` · `episode-curation` · `lineage-trace` · `archive-cross-check`)·**리소스 2종**(`archive://corpus/overview` · `archive://lacuna/methodology`) — `mcp-handler` 1.1.0이 넘기는 SDK 1.26.0 `McpServer`의 `server.prompt()`·`server.resource()` | 도구 13종 계약(24KB · 바이트 결정성 · readOnly/idempotent/openWorld) 그대로 · 프롬프트는 안내문만(자동 실행 없음) · `health`에 프롬프트·리소스 목록과 빈칸 현황 한 줄 추가 |
| `mcp/scripts/verify_endpoint.py` | `prompts/list`(4종 이름) · `prompts/get` 4종 · `resources/list`(2종 uri) · `resources/read` 2종 점검 → 28 → **34건** | 기존 도구 점검 그대로 |
| `mcp/scripts/stress_edge.py` | 프롬프트 없는 이름 · 필수 인자 누락 · 인자 형식 오류 · 없는 리소스 URI · uri 대소문자 섞임 9건 → 66 → **71건** | 실패가 500이 아니라 JSON-RPC `-32602`/한국어 안내로 끝나는지 |
| `mcp/evals/golden_10.py` | ⑯ 프롬프트 목록 4종 ⑰ `lacuna-verify` 4단계·도구 이름 ⑱ 방법론 리소스의 ⑥·불일치 원칙 — 15 → **18문항**(파일 이름·실행 명령 그대로) | ①~⑮ 정답·계약 점검 3건 그대로 |
| `mcp/scripts/client-check.mjs` · `ci-verify.mjs` | SDK 클라이언트로 `prompts/list`·`get`·`resources/list`·`read` 확인 / 선언 4+2종·`health` 목록 일치·리소스 템플릿 없음 정적 검사 | 정직 UA·데이터 지문 검사 그대로 |
| `tools/lacuna_doc_coverage.py` 등 4종(신규) | 문서 단위 커버리지 집계·문맥 덤프·틀 빈도·틀 조회 — 분석 근거를 재현할 수 있게 저장소에 함께 둠 | 배포 산출물에 포함되지 않음(`tools/`) |
| `tools/build-lacuna-page.py` | 페이지의 수치(자동 후보·규칙 수·높음·자리)를 **손으로 적지 않고 엔진에서 계산**해 넣음 | 결정적 출력 |

### 17-2. 실측 — 전후

| 항목 | v1.2.2 | v1.3.0 |
|---|---:|---:|
| 후보 없음(문서 179건 기준) | 59 | **46** |
| 낮음 | 102 | **113** |
| 중간 | 11 | **13** |
| 높음 | 7 | 7 |
| 자동 후보가 잡힌 빈칸(756자리) | 339 | **358** |
| 신뢰도 높음 / 중간 / 낮음(빈칸) | 12 / 17 / 310 | 12 / **20** / **326** |
| 규칙 / 전거 | 64 / 13 | **77** / 13 |
| Python↔JS 불일치(808자리) | 0 | **0** |

```
$ python3 tools/lacuna_doc_coverage.py --stats
{"docs_body_lacuna": 179, "slots": 756, "boxes": 1059,
 "doc_confidence": {"높음": 7, "중간": 13, "낮음": 113, "없음": 46},
 "slot_confidence": {"높음": 12, "중간": 20, "낮음": 326, "없음": 398}}

$ python3 plugins/lacuna-inference/…/lacuna_infer.py --curation mcp/data/curation.json --field both --out work/lac_v130 --json-only
문서 191/748건, 빈칸 1,059자(756자리), 후보 358개 (높음 12, 중간 20, 낮음 326)
$ node mcp/scripts/lacuna_parity.mjs --python work/lac_v130/lacuna_results.json
대조 808건 · 불일치 0건
$ node mcp/scripts/lacuna_text_parity.mjs
임의 텍스트 10종 · 빈칸 11자리(13자) · 대조 10건 · 불일치 0건
$ python3 …/lacuna_infer.py --selftest            → SELFTEST OK
$ python3 mcp/scripts/sync_lacuna_rules.py --check → 규칙 77개 · 전거 13개 동기화 정상
```

- 남긴 46건의 성격: 초서·흘림이 심한 언간·소지(예: EP.06#6 · EP.100#1) · 인명(金□彬 · 崔□□山林) ·
  지번·가림(EP.10#6 · yuhoedang-land#3) — 근거를 댈 수 없어 **비워 두는 것이 정답**입니다.
- 새 규칙은 모두 **겨냥한 자리에서만** 걸립니다(감사: 13종의 발동 자리 = 해당 문서 슬롯, 부작용 0).
- `health`의 빈칸 현황도 같은 셈법으로 계산합니다(문서 179 · 756자리(1,059자) · 범례 52자리).

### 17-3. 라이브 검증 — 2026-12-02 13:1x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                RESULT: PASS — 36/36건 · 같은 질의 5회 바이트 일치(해시 1개)
  prompts/get 4종 1,223~1,535B · resources/read 2,778~2,918B · aks_manifest 3.7초(실시간)
golden_10.py                    RESULT: PASS — 18/18문항 · 도구 계약 3/3 · 33회 호출
  ⑯ 4종 · archive-cross-check, episode-curation, lacuna-verify, lineage-trace
  ⑰ 4단계 · 첫 curation_lacuna · 원문 대조 aks_manifest
  ⑱ ⑥ · 단서에 맞는 후보가 없으면 끼워 맞추지 않고 불일치를 알린다
stress_edge.py --repeat 10      RESULT: PASS — 엣지케이스 75/75건 · 모호한 안내 0건
  curation_search median 194ms · curation_lacuna 192ms · p95 217/200ms · aks_manifest 3,791ms(실시간)
  prompts/get 없는 프롬프트 → -32602 not found · 필수 인자 누락 → -32602 Invalid arguments
  resources/read 없는 uri → -32602 Resource not found
curl prompts/list · prompts/get · resources/list · resources/read  — 위 4개 method 모두 JSON-RPC 정상 응답
```

새 규칙 라이브 확인(운영 서버 `curation_lacuna`):

```
EP.03#1  以至於⟦□⟧經賢傳       → 聖 (중간 0.44)
EP.149#4 先破⟦□⟧方            → 子 (중간 0.44) · 대안 丑(0.393) 寅(0.355)
EP.97#1  鬚雪鬢⟦□⟧扶携處      → 霜 (낮음 0.26)
yuhoedang-land#8 敎是白乎⟦□⟧ 今日 → 等 (낮음 0.26) · 대안 亦(0.232)
```

### 17-4. 화면 (390×844 실렌더)

```
로컬  lacuna.html / ?tab=index / index.html        RESULT: PASS — 3/3곳
라이브 changgi.github.io 동일 3곳(문서 폭 390)     RESULT: PASS — 3/3곳
```

- `work/lac_audit/v130/live/changgi.github.io-archive-tools-presentation-lacuna.html-tab=index-390x844.png` — 「코퍼스 빈칸 탐색 179」 탭
- `work/lac_audit/v130/live/changgi.github.io-archive-tools-presentation-lacuna.html-390x844.png` — 문서 탭
- `work/lac_audit/v130/live/changgi.github.io-archive-tools-presentation-index.html-390x844.png` — 발표 허브(수치 358자리·규칙 77종)
- `work/lac_audit/v130/local/…` — 같은 세 곳의 로컬 렌더 · 감사 원자료 `audit-local.json` · `audit-live.json`
- 화면의 수치 칩(자동 후보·규칙·높음)도 엔진 계산값으로 바뀌어 339/64 → **358/77**로 표시됩니다.

### 17-5. CI — 커밋 `cfbfe750`(규칙·체험관) · `67c8f26e`(MCP 프롬프트·리소스)

| 워크플로 | 실행 | 결과 |
|---|---|---|
| mcp | [46807524221](https://github.com/changgi/archive-tools/actions/runs/46807524221) | success |
| deploy-prebuilt | [46807524188](https://github.com/changgi/archive-tools/actions/runs/46807524188) | success |
| pages build and deployment | [46807521484](https://github.com/changgi/archive-tools/actions/runs/46807521484) | success |
| selftest | [46807524220](https://github.com/changgi/archive-tools/actions/runs/46807524220) | success |

이어 붙인 문서 커밋 `41efce6e`(이 17절 + 체험관 수치 칩 358·77) · `3c16f557`(허브 카드에 프롬프트·리소스 한 문장)도
mcp [46808469007](https://github.com/changgi/archive-tools/actions/runs/46808469007) · deploy-prebuilt [46808469107](https://github.com/changgi/archive-tools/actions/runs/46808469107) ·
pages [46808466599](https://github.com/changgi/archive-tools/actions/runs/46808466599)/[46808951995](https://github.com/changgi/archive-tools/actions/runs/46808951995) ·
selftest [46808469115](https://github.com/changgi/archive-tools/actions/runs/46808469115) 모두 success입니다.

### 17-6. 이번에 하지 않은 것 / 남은 것

- 아레나 제출 PDF(#1·#4) 교체는 하지 않았습니다(지시대로). 기획서·증빙 PDF의 수치(339자리·규칙 64종)는
  그대로이며, 교체가 필요하면 이 절의 수치로 다시 조판하면 됩니다.
- 프롬프트는 **안내문**입니다 — 서버가 도구를 대신 실행하지 않습니다(읽기 전용·정적 계약 유지).
- 남은 46건 가운데 상당수는 원문 이미지(⑤) 판독이 있어야만 풀립니다. 스크립트는 이미지 판독을 대신하지 않습니다.

## 18. v1.4.0 — ⑦ 문서 내부 대조 · 아레나 #1·#4 동기화 — 2026-12-02 (운영)

이번 판은 **새 규칙을 만들지 않았습니다.** 대신 같은 문서 안에 이미 적혀 있는 근거를 엔진이 읽게 했습니다.
748문서의 본문 `□` 756자리를 원문·판독문·국역·해제 네 필드에 나란히 놓고 4중 대조한 결과, 후보를 바꿀 수 있는
근거는 **(1) 같은 문서 판독문이 그 자리를 적은 경우 (2) 국역이 같은 날짜를 숫자로 푼 경우 (3) 연호 원년과 문서
연도로 연수를 셀 수 있는 경우** 세 갈래였습니다. 규칙을 더 억지로 만들지 않은 이유는 18-3에 적었습니다.

### 18-1. 더한 것

| 곳 | 더한 것 | 지키는 것 |
|---|---|---|
| `scripts/lacuna_infer.py` · `mcp/lib/lacuna.js` | **⑦ 문서 내부 대조** — ⑦-a 원문↔판독 상호 보완(0.44) · ⑦-b 같은 날짜틀(판독문 0.42 / 국역 0.38) · ⑦-c 연호 원년+문서 연도(0.34~0.40). 서로 다른 근거 둘이 같은 글자를 가리키면 `+0.22` | 근거끼리 어긋나면 후보를 내지 않음 · 국역이 `2○일`처럼 비워 둔 자리는 채우지 않음 · 날짜틀에 남은 글자(`三□十八年`·`二十□日`)와 어긋나면 버림 · 원문 `□` 불변 |
| `references/patterns.md` | §8-4(⑦ 설명·넣지 않은 규칙·`day-digit` 정밀화) · `RULES-JSON` version 1.4.0 | 규칙 77종 그대로(사전 단일 출처) · `sync_lacuna_rules.py --check` 통과 |
| `day-digit` 규칙 | `十□日`·`二十□日`·`三十□日`에서 후보 `十` 제거(`十十日`·`二十十日`은 날짜가 아니다) — `初□日`만 `一~十` | 폐쇄집합 원칙 그대로 |
| `mcp/app/api/[transport]/route.js` | 방법론 리소스를 **일곱 근거**로(⑦ 항목·연호 연수 한계 문구), `curation_lacuna` 설명에 ⑦ 추가 | 도구 13종 계약·프롬프트 4종·리소스 2종 그대로 |
| `presentation/lacuna.html` · `index.html` · `deck.html` · PPTX | 수치 칩·카드에 ⑦ 반영, REV.05 | 390×844 실렌더 감사 |
| `presentation/files/make_pdf.py`(신규) | 기획서·증빙 PDF 조판기(Markdown→A4). `<!-- pull -->`·`<!-- fig -->`·`<!-- wide -->` 지시자를 **해석**하고, 표 열 너비를 낱말 폭으로 계산 | 표 넘침·쪽 끝 고아 제목·`⟦⟧` 두부(豆腐) 0건 |
| `tools/lacuna_js_parity.py`(신규) | node 없이 quickjs로 자바스크립트 판을 실제 실행해 파이썬 판과 대조 | CI의 `lacuna_parity.mjs`와 같은 비교(자리·문맥·후보·점수·신뢰도) |

### 18-2. 실측 — 전후

| 항목 | v1.3.0 | v1.4.0 |
|---|---:|---:|
| 자동 후보가 잡힌 빈칸(756자리) | 358 | 358 |
| 신뢰도 높음 / 중간 / 낮음(빈칸) | 12 / 20 / 326 | **14 / 30 / 314** |
| 문서 단위(179건) 높음 / 중간 / 낮음 / 후보 없음 | 7 / 13 / 113 / 46 | **9 / 19 / 105 / 46** |
| ⑦이 적용된 자리 | — | **18자리(문서 12건)** |
| 그중 최우선 후보가 바뀐 자리 | — | **14자리** |
| Python↔JS 불일치(808자리) | 0 | **0** |
| 규칙 / 전거 | 77 / 13 | 77 / 13 |

```
$ python3 plugins/lacuna-inference/…/lacuna_infer.py --curation mcp/data/curation.json --field both --out work/lac_v140 --json-only
문서 191/748건, 빈칸 1,059자(756자리), 후보 358개 (높음 14, 중간 30, 낮음 314)
$ python3 tools/lacuna_js_parity.py --python work/lac_v140/lacuna_results.json
대조 808건 · 불일치 0건
$ python3 …/lacuna_infer.py --selftest               → SELFTEST OK (⑦ 7검사 포함)
$ python3 mcp/scripts/sync_lacuna_rules.py --check    → 규칙 77개 · 전거 13개 동기화 정상
```

⑦이 바로잡은 자리(전부 원문 이미지 대조 전 가설):

| 문서 | 자리 | v1.3.0 | v1.4.0 | 근거 |
|---|---|---|---|---|
| `EP.39#1` | 乾隆二十一年□月 | 二 (중간) | **八 (높음)** | 판독문 `乾隆二十一年八月` + 국역 `8월` |
| `EP.132#1` | 康熙□十八年 | 三 (중간) | **三 (높음)** | 국역 `38년` + 연호 1662·문서 1699 |
| `EP.03#4` | 康熙□□年□月 | 正 (낮음) | **六 (중간)** | 국역 `강희 27년(1688) 6월` |
| `EP.125#3` | 光緖□年 | 元 (낮음) | **六 (중간)** | 光緖 원년 1875 · 문서 1880 |
| `EP.131#2` | 咸豐□年 | 元 (낮음) | **二 (중간)** | 咸豐 원년 1851 · 문서 1852 |
| `EP.191#1` | 順治□年 | 元 (낮음) | **八 (중간)** | 順治 원년 1644 · 문서 1651 |
| `EP.145#2` | 康熙五十□年 | 三 (낮음) | **四 (낮음)** | 康熙 54 = 1715 |
| `EP.198#3` | 順治十□年 | 二 (낮음) | **一 (낮음)** | 順治 11 = 1654 |
| `EP.27#1` | 四月十□日 | 一 (낮음) | **五 (중간)** | 국역 `4월 15일` − 앞자리 10 |
| `EP.58#2` | 第二人□(?) | 入 (낮음) | **及 (중간)** | 판독문 `第二人及第` |
| `EP.11#8` | 高□金 · 文□贊 | 辰·奎 (낮음) | **辰·奎 (중간)** | 원문 `高辰(?)金`·`文奎(?)贊` |
| `yuhoedang-land#7` | 李東□ | 弦 (낮음) | **弦 (중간)** | 원문 `李東弦(?)` |

### 18-3. 4중 대조에서 확인했지만 넣지 않은 것 (억지 추측 금지)

| 후보 | 코퍼스 근거 | 왜 넣지 않았나 |
|---|---|---|
| 유서 `予與卿獨斷處置事` (EP.31#5) | 9문서 일치 | 원문이 `處 □□[置之事 …]` — 해제가 밝힌 대로 `[ ]`는 서식 보충인데 빈칸과 겹쳐, 빈칸이 `置事`인지 확정할 수 없음 |
| `年十□月 → 十二` | 8문서 일치 | 그 8문서가 우연히 12월에 몰린 결과. 十一月 문서에는 틀린 규칙이 됨 |
| 국역 한자 병기(`(柳遠聲)`) 대조 | 0자리 | 빈칸 둘레 글자가 함께 병기된 예가 없어 대조 성립 안 함 |
| 판독문(`read`)을 코퍼스로 쓰기 | +18자리 | 판독문이 `…`로 줄인 요약이라 후보 없음이 398 → 456자리로 늘고 품질이 떨어짐 |
| 빈칸만 있는 `□年□月`(EP.27#4 갚을 기한) | — | 같은 문서 날짜(`9월`)를 끌어오면 오답 — 날짜틀에 남은 구성요소가 하나도 없으면 ⑦을 걸지 않음 |

### 18-4. 화면·문서 (390×844 실렌더 · PDF 육안 검수)

- 체험관 `presentation/lacuna.html` — 179건 인덱스·756자리·신뢰도 칩이 엔진 계산값(높음 9건)으로 갱신
- 발표 허브 `presentation/index.html` — 358자리 · 높음 14 · ⑦ 문구
- 기획서 PDF **21쪽** · 증빙 PDF **10쪽** — 339/64종을 358/77종·14/30/314로 바꾸고 ⑦ 표·문단 추가.
  이전 조판본은 `<!-- wide: … -->`·`<!-- fig 2 … -->` 지시자가 **본문에 그대로 인쇄**되고 있었습니다(기획서 17쪽).
  새 조판기는 지시자를 해석하고, `⟦□⟧`(폰트에 없어 두부로 떨어지던 글자)를 `【□】`로 옮겨 인쇄합니다.
  전 쪽을 이미지로 열어 표 넘침·쪽 끝 고아 제목·겹침 0건을 확인했습니다.

### 18-5. CI

| 커밋 | 워크플로 | 실행 | 결과 |
|---|---|---|---|
| `378748bd` v1.4.0 엔진·문서 | mcp | [46813215929](https://github.com/changgi/archive-tools/actions/runs/46813215929) | success |
| | deploy-prebuilt | [46813215935](https://github.com/changgi/archive-tools/actions/runs/46813215935) | success |
| | pages | [46813214421](https://github.com/changgi/archive-tools/actions/runs/46813214421) | success |
| | selftest | [46813216065](https://github.com/changgi/archive-tools/actions/runs/46813216065) | success |
| `c4712af8` 방법론 리소스 ⑦ | mcp | [46814539021](https://github.com/changgi/archive-tools/actions/runs/46814539021) | success |
| | deploy-prebuilt | [46814539020](https://github.com/changgi/archive-tools/actions/runs/46814539020) | success |
| | pages | [46814537356](https://github.com/changgi/archive-tools/actions/runs/46814537356) | success |
| | selftest(수동 실행) | [46814937520](https://github.com/changgi/archive-tools/actions/runs/46814937520) | success |
| `ef6e5384` 체험관 ⑦ 칩 | pages · selftest | [46815611056](https://github.com/changgi/archive-tools/actions/runs/46815611056) · [46815612621](https://github.com/changgi/archive-tools/actions/runs/46815612621) | success |

`a7621fe9`는 `verify_endpoint.py`가 리소스 문구 `여섯 가지 근거`를 기대해 mcp·deploy-prebuilt가 실패했고,
`c4712af8`(기대 문구를 `일곱 가지 근거`로)에서 다시 통과했습니다. 마지막 두 커밋은 `presentation/`·`mcp/VERIFICATION.md`만
건드려 경로 필터상 mcp·deploy-prebuilt가 돌지 않았습니다(엔진·서버 코드가 `c4712af8`과 동일).

### 18-6. 라이브 검증 — 2026-12-02 14:0x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                RESULT: PASS — 36/36건 · 같은 질의 5회 바이트 일치(해시 1개)
                                (resources/read archive://lacuna/methodology 3,243B — ⑦ 문단 포함)
golden_10.py                    RESULT: PASS — 18/18문항 · 도구 계약 3/3 · 33회 호출
stress_edge.py --repeat 10      RESULT: PASS — 엣지케이스 75/75건 · 모호한 안내 0건
```

**390×844 실측** — 이 작업 환경의 브라우저는 시스템 라이브러리(`libnspr4`·`libnss3`)가 없어 실행되지 않습니다
(`chrome-headless-shell: error while loading shared libraries: libnspr4.so`). 그래서 `tools/web-ui-audit.py`(Playwright)를
돌리지 못했고, 대신 **390×844 iframe 안에서 같은 조건**(뷰포트 390 · 문서 폭 · 넘침 · 겹침 · 24px 미만 타깃 · 11px 미만 글씨)을
재는 방식으로 확인했습니다 — `tools/web-ui-audit.py`의 판정 기준을 그대로 옮겨 잰 값입니다.

| 화면 | 문서 폭 | 넘침 | 넓은 요소 | 겹침 | 24px 미만 타깃 | 11px 미만 글씨 |
|---|---|---|---|---|---|---|
| `presentation/lacuna.html` | 375 | −15 (없음) | 0 | 0 | 0 | 0 |
| `presentation/index.html` | 375 | −15 (없음) | 0 | 0 | 0 | 0 |
| `presentation/deck.html` | 390 | 0 | 0 | 0 | 0 | 9(슬라이드를 통째로 축소해 보는 문서 — 감사 기준의 `scaledCount`) |

스크린샷: `work/at-patch/work/lac_quad/np*.png`(기획서 21쪽)·`ev*.png`(증빙 10쪽), 체험관 390px 실렌더 `browser/v140-lacuna-index-390x844-*.png`,
아레나 교체 `work/at-patch/work/arena_20261202/`(최종 상태 `arena-final-submission-state-2026-12-02-142335.png` · 기획서 21쪽 미리보기 `arena-item1-preview-rev9-21pages-2026-12-02-142318.png` · 증빙 10쪽 `arena-item4-preview-10pages-2026-12-02-141756.png`)

### 18-7. 제출처 동기화 — 구글 드라이브 · AIFactory 아레나

| 곳 | 항목 | 전 | 후 |
|---|---|---|---|
| 드라이브 `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools` | `archive_tools_mcp_proposal_v2.md` | 62,037B | **63,791B** |
| | `archive_tools_mcp_proposal_v2.pdf` | 1,151,731B | **1,856,580B** |
| | `archive_tools_evidence_and_improvements.md` | 25,262B | **26,537B** |
| | `archive_tools_evidence_and_improvements.pdf` | 254,572B | **205,693B** |
| 아레나 `arena.aifactory.space/bemyagent` 팀 창기창기(접수 0381) | #1 기획(제안)서 | 1.2MB(09:41 · 기록 7) | **1.9MB(14:16 · 기록 8)** — 미리보기 **1/21쪽** |
| | #4 기타 증빙·설명 자료 | 255KB(09:42) | **206KB(14:16 · 기록 9)** — 미리보기 **1/10쪽** |

② 시연 영상과 ③ 운영 엔드포인트는 손대지 않았습니다. **다만 이 두 칸은 지금 `미제출`이고, 화면은 "필수 항목 2개가 남았습니다 —
제출을 다 하지 않은 팀은 심사 대상이 되지 않습니다"라고 경고합니다**(마감 12월 11일 15:00). 시연 영상 링크와 엔드포인트
주소를 넣어야 제출이 완성됩니다.

## 19. v1.5.0 — ⑧ 동일 편·문서 교차 · 여덟 근거 · 일괄 호출(ids) — 2026-12-02 (운영)

이번 판은 ⑧ 연구가 먼저였습니다. ④ 코퍼스 교차는 문서마다 본문 한 필드(판독이 있으면 판독)만 보므로,
해제·이야기·제목에만 적힌 완전한 이름, 같은 문서의 다른 구절, 편 해제가 만든 근거를 놓치고 있었습니다.
748문서 756자리를 전수로 훑어 **글자 그대로 대조되는 것만** ⑧로 넣고, 값이 갈리거나 앵커가 1자뿐인
자리는 버렸습니다. 실측 개선이 작아(자동 후보 +2자리) 계획서 2항의 대안 경로로 **`ids` 일괄 호출**을
함께 넣었습니다 — 에이전트가 검색 결과로 모은 문서 여러 건을 왕복 없이 처리하는 갈래입니다.

### 19-1. ⑧ 연구 결과 — 채택과 기각

| 갈래 | 본 것 | 채택 | 기각 |
|---|---|---|---|
| ⑧-c 같은 문서 | 빈칸을 품은 한자 덩어리가 같은 문서 다른 곳에 그대로 있는가 | 3자리(`EP.04#4`·`EP.20#4`·`yuhoedang-land#7`) | `婢□化→後`(다른 항목의 노비) · `奴□順`(값 3갈래) |
| ⑧-a 같은 편 | 그 덩어리가 **서로 다른 문서 2건 이상**에 그대로 있는가 | 1자리(`EP.184#1` 金□□山林→東周) | `養奴□□處→海金`(상전이 다른 집) · `兼□□使`(節制/防禦) · `姜□聖→相`(앵커 1자) |
| ⑧-b 편 해제·이야기 | 그 덩어리가 편 메타데이터에 적혀 있는가 | **0자리** | 한자가 든 편 필드는 `backstage` 67편뿐이고 모두 손상 판독 인용 |
| 사람 목록(`people`) | 258명 이름 | **0자리** | 모두 한글 이름이라 한자 대조가 성립하지 않음 |

억지 추측을 막는 장치 네 가지 — ① 양쪽 앵커 합 3자 이상(한쪽만이면 그쪽이 2자 이상) ② 값이 둘로 갈리면
비움 ③ 채울 글자가 수량·날짜 글자(`伍`·`拾`·`尺`·`年` …)면 버림(양안 `東西長□拾□尺`은 항목마다 값이
다름) ④ 같은 편은 문서 2건 이상 일치만 인정(배지 `養奴□□處` ↔ 다른 집 `養奴海金處`). 날짜틀 안은 ⑦·②에
맡기고 ⑧을 걸지 않습니다(`五月□日 → 今` 같은 우연 일치 방지).

### 19-2. 더한 것

| 곳 | 더한 것 | 지키는 것 |
|---|---|---|
| `scripts/lacuna_infer.py` · `mcp/lib/lacuna.js` | **⑧ 동일 편·문서 교차** — ⑧-c 0.30~0.36 · ⑧-a 0.32 · ⑧-b 0.28 · 출처 둘이 같은 글자를 가리키면 `+0.06`. 용어 색인은 문서 9필드(판독·원문·제목·캐폰·이야기·요약·해제·국역·유형설명)+인물 병기 + 편 메타 8필드 | 수량·날짜 글자 배제 · 서식만 같은 문서 배제 · 값 갈리면 비움 · 원문 `□` 불변 |
| `route.js` | `curation_lacuna(ids=…)` — 문자열·배열 모두 받고(`listSchema`), `max_docs` 1~20, 문서마다 한 줄씩 + 끝에 함계(□ 있는 문서·빈칸·후보 있음/없음·높음/중간/낮음·□ 없는 문서) | 도구 13종 계약 그대로 · 읽기 전용 · 24KB 한도 · 같은 입력 → 같은 바이트 |
| `references/patterns.md` §8-5 · `RULES-JSON` 1.5.0 | ⑧ 채택·기각 표와 앵커 규칙, 일괄 호출 설명 | 규칙 77종 그대로(사전 단일 출처) · `sync_lacuna_rules.py --check` 통과 |
| 방법론 리소스 · 도구 설명 · SKILL.md · corpus-results.md | **여덮 근거**(⑧ 항목·한계) · 일괄 호출 쓰는 법 · 실측 숫자 | ⑧도 “가설” 문구와 원문 불변 원칙 아래 |
| `presentation/lacuna.html` · `index.html` | ⑧ 사실·원칙 칭, 360자리·높음 15, `근거 ①~⑧ 포함` | 390×844 실렌더 감사 |
| `ci-verify.mjs` | ⑧ 실측 2건(`EP.20#4` 亂斫 / `EP.160#4` 무교차) · `ids`·`max_docs` 스키마 선언 검사 | core.js(process.cwd 의존)를 거치지 않고 `data.episodes` 사용 |
| `verify_endpoint.py` · `golden_10.py` · `stress_edge.py` | ⑧·일괄 엔드포인트 3건 · 곰든 19·20번 + 계약 2건 · 엣지 9건 | 기존 18문항·계약 3건은 그대로 |

### 19-3. 실측 — 전후

| 항목 | v1.4.0 | v1.5.0 |
|---|---:|---:|
| 자동 후보가 잡힌 빈칸(756자리) | 358 | **360** |
| 신뢰도 높음 / 중간 / 낮음(자리) | 14 / 30 / 314 | **15 / 30 / 315** |
| 문서 단위(179건) 높음 / 중간 / 낮음 / 후보 없음 | 9 / 19 / 105 / 46 | **10 / 19 / 105 / 45** |
| ⑧이 적용된 자리 | — | **4자리(문서 3건)** |
| ⑧로 최우선 후보가 바뀐 자리 | — | **3자리** (`EP.04#4` → 查正 · `EP.20#4` → 亂斫 · `EP.184#1` → 東周) |
| ⑧로 신뢰도가 오른 자리 | — | **1자리** (`yuhoedang-land#7` 弦 중간 0.58 → 높음 0.88) |
| Python↔JS 불일치(808자리) | 0 | **0** |
| 규칙 / 전거 | 77 / 13 | 77 / 13 |

```
$ python3 plugins/lacuna-inference/…/lacuna_infer.py --curation mcp/data/curation.json --field both --out work/lac_v150 --json-only
문서 191/748건, 빈칸 1,059자(756자리), 후보 360개 (높음 15, 중간 30, 낮음 315)
$ python3 tools/lacuna_js_parity.py --python work/lac_v150/lacuna_results.json
대조 808건 · 불일치 0건
$ python3 …/lacuna_infer.py --selftest               → SELFTEST OK (⑧ 5검사 포함)
$ python3 mcp/scripts/sync_lacuna_rules.py --check    → 규칙 77개 · 전거 13개 동기화 정상
```

⑧이 바꾼 자리(전부 원문 이미지 대조 전 가설):

| 문서 | 자리 | v1.4.0 | v1.5.0 | 근거 |
|---|---|---|---|---|
| `EP.04#4` | 一一⟦□□⟧ | 후보 없음 | **查正 (낮음)** | 같은 문서 앞줄 `一一查正(?)` |
| `EP.20#4` | ⟦□□⟧松楸 | 후보 없음 | **亂斫 (낮음)** | 같은 문서 앞문장 `成羣作黨 亂斫松楸` |
| `EP.184#1` | 金⟦□□⟧山林 | 三 (낮음) | **東周 (중간)** | 같은 편 `EP.184#3`·`EP.184#4` 모두 `金東周山林` |
| `yuhoedang-land#7` | 李東⟦□⟧ | 弦 (중간 0.58) | **弦 (높음 0.88)** | 같은 문서 `李東弦`(⑦와 함께) |

### 19-4. 화면 (390×844)

| 화면 | 문서 폭 | 넘침 | 넓은 요소 | 24px 미만 타깃 | 11px 미만 글씨 | 사실 칭 |
|---|---|---|---|---|---|---|
| `presentation/lacuna.html` | 375 | **0** | 1(오프스크린 `a.skip`, `left:-9847px` — 설계대로) | 0 | 0 | 빈칸 756자리 · 문서 179건 · 자동 후보 **360자리** · 높음 **15** · 동일 편 ⑧ |
| `presentation/index.html` | 375 | **0** | 0 | 0 | 0 | ‘360자리’ · ‘동일 편 ⑧’ 반영 |

스크린샷: `browser/v150-lacuna-live-2026-12-02-150051.png`(라이브 체험관 — `근거 ①~⑧ 포함` 표시).
이 작업 환경의 브라우저는 `libnspr4`/`libnss3` 없이 띄우지 않으므로, `tools/web-ui-audit.py` 대신 390×844 iframe 안에서
같은 판정 기준(뷰포트 390 · 문서 폭 · 넘침 · 넓은 요소 · 24px 미만 타깃 · 11px 미만 글씨)을 그대로 재었습니다.

### 19-5. CI — 커밋 `92168429`

| 워밤플로 | 실행 | 결과 |
|---|---|---|
| mcp | [46820563642](https://github.com/changgi/archive-tools/actions/runs/46820563642) | success |
| deploy-prebuilt | [46820563611](https://github.com/changgi/archive-tools/actions/runs/46820563611) | success |
| pages | [46820562188](https://github.com/changgi/archive-tools/actions/runs/46820562188) | success |
| selftest(수동 실행) | [46821373201](https://github.com/changgi/archive-tools/actions/runs/46821373201) | success |
| `58d27136` 19절 문서 — mcp | [46821512248](https://github.com/changgi/archive-tools/actions/runs/46821512248) | success |
| | deploy-prebuilt | [46821512287](https://github.com/changgi/archive-tools/actions/runs/46821512287) | success |
| | pages | [46821510930](https://github.com/changgi/archive-tools/actions/runs/46821510930) | success |

실패한 두 커밋과 고친 내용(기록으로 남깁니다) — `c72bcdc6` mcp: `ci-verify.mjs`가 `core.js`를 import해
`process.cwd()/data/curation.json`(저장소 루트)을 읽어 ENOENT. → `data.episodes`를 직접 씁다. `b484d988` mcp:
⑧ 실측 자리를 `snippet.includes('松楸')`로 찾아 **앞 자리(문맥에 亂斫松楸가 든 자리)** 를 집어 “없음”이 나왔다.
→ `⟦□□⟧松楸`로 자리를 정확히 지정.

### 19-6. 라이브 검증 — 2026-12-02 15:0x (KST)

```
verify_endpoint.py --url https://archive-tools-mcp.vercel.app/api/mcp --repeat 5
                                RESULT: PASS — 39/39건 · 같은 질의 5회 바이트 일치(해시 1개)
golden_10.py                    RESULT: PASS — 20/20문항 · 도구 계약 5/5 · 37회 호출
stress_edge.py --repeat 10      RESULT: PASS — 엖지케이스 84/84건 · 모호한 안내 0건
```

새로 통과한 엔드포인트 건: `curation_lacuna(ids="EP.02#2,EP.39#1,EP.184#1")` → 문서 3건 · 빈칸 4자리 · 후보 4(높음 2·중간 1·낮음 1),
`ids`에 없는 ID를 섮으면 나머지를 처리하고 `찾지 못한 ID`를 알림, `curation_lacuna("EP.20#4")` → `⟦□□⟧松楸 → 亂斫(낮음)` · 근거 ⑧ 같은 문서.

### 19-7. 이번에 하지 않은 것

- **아레나 제출물(기획서·증빙 PDF #1·#4)은 이 판의 연구 단계에서 손대지 않았습니다** — v1.5.0 연구 결과를 먼저 보고한 뒤 일괄 판단할 몫이었고, 아래 19-8에서 동기화했습니다.
- ② 시연 영상과 ③ 운영 엔드포인트는 19절 작성 시점에는 `미제출`이었고, 같은 날 14:47에 제출되어 **필수 3/3**이 되었습니다.
- 대용량 일괄(20건 초과)은 나눠 부르게 안내만 합니다 — 토큰·24KB 한도 안에서 안전한 상한입니다.

### 19-8. 제출 문서·허브·드라이브·아레나 동기화 — 2026-12-02 15:2x (KST)

19절의 실측을 제출물 전면에 반영했습니다. 바뀐 값은 **360자리(높음 15·중간 30·낮음 315) · 문서 179건(10·19·105·후보 없음 45) · 8대 근거 ①~⑧ · 규칙 77종·전거 13종 · `ids` 최대 20건 일괄 · 도구 13+프롬프트 4+리소스 2 · `verify_endpoint` 39/39 · 골든 20/20+계약 5/5 · 엣지 84/84 · Python↔JS 808자리 불일치 0**입니다.

| 곳 | 바꾼 것 |
|---|---|
| `presentation/files/archive_tools_mcp_proposal_v2.md`/`.pdf` | §0 기재란·§3-2-B 여덟 근거 표(⑧ 행)·규모표(문서 단위·⑧ 4자리)·⑧·`ids` 문단·§6-1 MCP 구성·§6-2 실측(39/39·20/20+5/5·84/84)·§7-1·§13·제출 확인표(②③ 제출 완료) |
| `presentation/files/archive_tools_evidence_and_improvements.md`/`.pdf` | §9-2 계약 재확인·§9-4 표(360·15/30/315·문서 단위·⑧)·판 이력표(v1.5.0 열)·⑧·`ids` 문단·§11 점검표 |
| `presentation/index.html` | 빈칸 360자리·높음 15·계약 39/39·골든 20/20+5/5·엣지 84/84·p95 264ms·기획서 링크를 v2(22쪽)로 |
| `presentation/deck.html`·`files/archive_tools_presentation.pptx` | ⑥쪽 주(v1.5.0·360·높음 15·⑧)·`ids`/`max_docs` 파라미터·⑦쪽 S-04 39/39·프롬프트4/리소스2 |
| `presentation/files/make_pdf.py` | 한국어 Noto에 없는 한자(查·羣)만 받치는 대체 글꼴 — PDF 두부 0 |

**PDF 육안 검수** — `archive_tools_mcp_proposal_v2.pdf` 22쪽 · `archive_tools_evidence_and_improvements.pdf` 10쪽을 110dpi로 전 페이지 렌더해 표지·§0·여덟 근거 표·규모표·실측·부록·제출 확인표를 확인했습니다. 텍스트 추출에서 두부(U+0000) **0건**, 표 넘침 0, `358`/`36/36`/`23/23` 잔존 0(과거 판 이력표의 358은 기록으로 유지).

**CI — 커밋 `017429ed`** (문서만 바뀌어 push 트리거는 pages만 돌아, 나머지는 수동 실행)

| 워크플로 | 실행 | 결과 |
|---|---|---|
| mcp(수동) | [46824188978](https://github.com/changgi/archive-tools/actions/runs/46824188978) | success |
| deploy-prebuilt(수동) | [46824192257](https://github.com/changgi/archive-tools/actions/runs/46824192257) | success |
| pages(push) | [46824043344](https://github.com/changgi/archive-tools/actions/runs/46824043344) | success |
| selftest(수동) | [46824195702](https://github.com/changgi/archive-tools/actions/runs/46824195702) | success |

**구글 드라이브** `peacle/2026_비마이에이전트_공모전/01_최종제출_문서_archive-tools` — 같은 파일 ID를 유지한 채 `--replace`로 덮어썼습니다(공유 링크 보존).

| 파일 | ID | 새 크기 |
|---|---:|---:|
| `archive_tools_mcp_proposal_v2.md` | `1G8Ie_Bz7OTr7AwtMhcFolGbb3D4W6vRS` | 66,646B |
| `archive_tools_mcp_proposal_v2.pdf` | `133WJJTqFHfA2JQBZFlPrrlDbjt-gJVqd` | 1,876,886B |
| `archive_tools_evidence_and_improvements.md` | `1tTlP4RlpNa2JSebN8fPz-bQemWcSELH8` | 28,856B |
| `archive_tools_evidence_and_improvements.pdf` | `1OPd4pvcSjTmLJgcNOeS9K48cON3vNGiK` | 224,582B |

**AIFactory 아레나** 팀 창기창기(접수 0381) — #1 기획서와 #4 증빙만 바꿨고 ② 시연 영상(14:47)·③ 운영 엔드포인트(14:47)는 손대지 않았습니다.

| 칸 | 전 | 후 | 확인 |
|---|---|---|---|
| #1 기획(제안)서 | 1.9MB · 14:22 · 기록 9 | **1.9MB · 15:24 · 기록 10** | 화면 보기로 내려받은 파일 **sha256 `c8960165…` = 로컬과 일치**(1,876,886B) |
| #4 기타 증빙 | 206KB · 14:16 · 기록 9 | **225KB · 15:25 · 기록 10** | 내려받기 **sha256 `95f18fe4…` = 로컬과 일치**(224,582B) |

제출 현황은 **제출 완료 3/3**(기획서·시연 영상·운영 엔드포인트) 그대로입니다. 스크린샷 `work/arena_20261202/arena-v150-final.png`(전체) · `arena-v150-final-closeup.png`(#4·3/3 확대).

## 20. v1.6.0 — 미해결 45건 정밀 분석 · ⑦-d 괄호 판독 보조 · ⑨ 미해결 이유 · 공식 도메인 — 2026-12-04 (운영)

커밋 `b9d2719`(본판) · `fd423d8`(PDF) · `781989e`(문구) · `28be9a1`(스킬·README) · `95a0487`(일괄 합계 이유 집계). 이 판은 **미해결 45문서의 빈칸 393자리를 전수로 다시 읽은** 결과입니다.

### 20-1. 정밀 분석 — 채울 수 없는 자리임을 확인하고 이유를 공개

| 확인 | 방법 | 결과 |
|---|---|---|
| 코퍼스 전체 교차 | 748문서 9필드(판독·원문·제목·캡션·이야기·요약·해제·국역·유형설명)에서 앵커 2자 이상인 미해결 자리를 전수 검색, **다른 편**에서 같은 구절이 2건 이상인 것만 | **0자리** — 200편이 서로 다른 문중·기관 자료라 문구가 겹치지 않음 |
| 날짜틀 | `二十□日`·`□月` 등 날짜 자리 | ②·⑦이 이미 처리(예: EP.17#5 `二十□日` → 一~九, 낮음) |
| 인명·지명 | 같은 문서·같은 편의 완전한 이름(盧祥憲·崔漢述 등) | **넣지 않음** — 브리프의 의도적 공백 범주, ⑨ `name`으로 남김 |
| 초서·한글·가림 | 한글 음절·흘림·마스킹 | 후보 없음(⑨ `hangul`·`damage`) |

### 20-2. ⑦-d 괄호 판독 보조

| 항목 | 값 |
|---|---|
| 규칙 | 빈칸 **바로 뒤** `(한자)` 한 글자를 전사자의 읽기로 채택(중간 0.44). `(?)`·`(…)`·앞 글자 주석은 쓰지 않음 |
| 적용 | `EP.132#1` 판독문 `康熙□(三)十八年` → **三**(중간 0.44) — 같은 문서 원문은 ⑦-c(1662+38−1=1699)가 같은 三(높음 0.95) |
| 기준 | 앞뒤 필드가 같은 답을 내는지 selftest가 검사(`⑦-d 괄호가 없어도 ⑦-c … 두 필드 같은 답`) |

### 20-3. ⑨ 미해결 이유 (v1.6.0)

| 코드 | 뜻 | 자리 |
|---|---|---:|
| `damage` | 훼손 과다 — 한 줄에 □·(?)가 몰림 | 119 |
| `sparse` | 근거 부족 — 문맥은 있으나 임계 미달 | 118 |
| `name` | 인명·지명 | 84 |
| `hangul` | 초서·한글 편지 | 63 |
| `form` | 수량·서식 | 6 |
| `anchor` | 앵커 없음 | 3 |
| 합계 | | **393** |

- MCP 응답(문서 하나·일괄 합계)·체험관·JSON 내보내기에 같은 문구로 나갑니다. 후보를 만들지 않습니다.
- 문서 수 집계 정정: 범례(해설 문구 속 기호)만 있는 문서 12건을 빼 **191 → 179건**(후보 있음 134 · 없음 45).

### 20-4. 전후 실측

| 항목 | v1.5.0 | v1.6.0 |
|---|---:|---:|
| 자동 후보가 붙은 자리 | 360 | **363** |
| 신뢰도 높음 / 중간 / 낮음 | 15 / 30 / 315 | **15 / 31 / 317** |
| 후보 없음 | 396 | **393** |
| 규칙 | 77종 | **78종** (`gyeon-gil` — 택일기 `□吉` → 涓, EP.148#2 2자리) |
| 문서(빈칸 있음) | 179 | 179 (후보 있음 134 · 없음 45) |

### 20-5. 검증

| 검사 | 결과 |
|---|---|
| `lacuna_infer.py --selftest` | **57검사 OK** (⑦-d 2 · ⑨ 4 · `gyeon-gil` 1 · 원문 불변 포함) |
| Python ↔ JS | **748문서 808자리 불일치 0** — 후보·점수·신뢰도·근거 출처에 **이유 코드까지** 대조(`lacuna_parity.mjs`) |
| 임의 텍스트 대조 | 10종 11자리 불일치 0(`lacuna_text_parity.mjs`) |
| `ci-verify.mjs` | **44건 전부 통과** (⑦-d·⑨·방법론 ⑨ 절 검사 3건 추가) |
| 규칙 사전 동기화 | `sync_lacuna_rules.py --check` = 규칙 78 · 전거 13 |

### 20-6. 라이브 — 공식 도메인 `https://archive-tools.archives.ai.kr/api/mcp`

TLS 정상(2026-12-04 인증서 발급 확인, HTTP 200). 예비 `https://archive-tools-mcp.vercel.app/api/mcp`도 같은 배포.

| 검사 | 공식 도메인 | 예비 도메인 |
|---|---|---|
| `verify_endpoint.py --repeat 5` | **39/39 · 5회 바이트 일치** | **39/39 · 5회 바이트 일치** |
| `golden_10.py` | **20/20 + 도구 계약 5/5** (37회 호출) | **20/20 + 5/5** |
| `stress_edge.py` | **84/84 · 모호한 안내 0** | **84/84 · 모호한 안내 0** |
| ⑦-d 실호출 | `curation_lacuna(id="EP.132#1", field="read")` → 三(중간) · 근거 ⑦ 판독 보조 | 동일 |
| ⑨ 실호출 | `curation_lacuna(id="EP.100#1")` → `후보: 없음 — 근거 부족 · 앞 '' · 뒤 '切思懷掃揭以'` | 동일 |

CI: `b9d2719`·`28be9a1`·`95a0487` 모두 `mcp` · `deploy-prebuilt` · `pages` success, `selftest`는 `b9d2719`·`28be9a1` push 실행과 `95a0487` 수동 실행(47223662322) 모두 **success**. 최종 커밋 라이브 재확인 — verify 39/39(5회 동일) · golden 20/20+5/5 · edge 84/84.

### 20-7. UI 감사 (Playwright)

| 화면 | 뷰포트 | 결과 |
|---|---|---|
| `presentation/index.html` | 390×844 | **PASS — 결함 0** (가로 넘침 0 · 콘솔 오류 0) |
| `presentation/index.html` | 1920×1080 | 가로 넘침 0 · 콘솔 오류 0 (11px 미만 라벨 65곳은 의도된 소형 캡션) |
| `presentation/lacuna.html` | 390×844 | **PASS — 결함 0** |
| `presentation/lacuna.html` | 1920×1080 | 가로 넘침 0 · 콘솔 오류 0 (작은 버튼 2개 = 푸터 텍스트 링크) |

스크린샷: `work/audit390/` · `work/audit1920/` · `work/audit390b/` · `work/audit1920b/` — `read_file`로 육안 확인.

### 20-8. 제출 문서·아레나

| 파일 | 쪽 | 바이트 | sha256(앞 8) |
|---|---:|---:|---|
| `archive_tools_mcp_proposal_v2.pdf` | 22 | 1,884,381 | `aa1676e2` |
| `archive_tools_evidence_and_improvements.pdf` | 10 | 226,903 | `88da2428` |

- 기획서: §1-6 「심사위원·일반 이용자가 첫 질문 한 번에 얻는 것」 표(대표 질의 4종) 추가, ⑦-d·⑨·363자리·규칙 78 반영. 22쪽 유지.
- 증빙: 9-4 표에 ⑦-d·⑨ 행과 판 이력 v1.6.0 열 추가. 10쪽 유지.
- 육안 검수: 기획서 1·5·7·9쪽, 증빙 1·9·10쪽 110dpi 렌더 확인(고아 제목·표 분할·URL 끊김 없음).
- 아레나(팀 창기창기 · 0381 · `team?tab=submission`): ① **12월 4일 07:53 · 1.9MB · 기록 13** · ④ **07:54 · 227KB · 기록 13** 로 교체. **내려받기로 되받아 sha256 대조 일치**(① `aa1676e2…` · ④ `88da2428…`). 필수 3/3 유지, ② 시연 영상·③ 엔드포인트는 건드리지 않음. 스크린샷 `browser/arena_v160_item1-2026-12-04-075528.png` · `browser/arena_v160_submission-2026-12-04-075521.png`.

## 21. 발표 허브 「1클릭 대표 체험 4종」 · 웹 UI 감사 0결함 — 2026-12-04 (운영)

커밋 `e676bc1`. 이 판은 서버 도구를 바꾸지 않고(=데이터 지문 `5fe988d2…` 그대로) **발표 표면**을 심사위원 첫 10초 기준으로 다시 잰 것입니다.

### 21-1. 대표 체험 4종 — 실호출 값

| # | 이용자 | 질문 | 도구 호출 | 실측 결과 | 바로 보기 |
|---|---|---|---|---|---|
| ① | 일반인·가족사 | 조선시대 혼인 풍속 3줄 요약 | `curation_search(query="혼인", limit=5)` | **27건** 중 EP.162#2·EP.142#1·EP.57#1·EP.142#3·EP.142#4 — “맏사위 강세건에게, 혼인하며 따로 준다(長女婿姜世建 成婚別給)” | `museum.html#ep142` |
| ② | 연구자 | EP.145#1 빈칸 □ 판독 근거 | `curation_lacuna(id="EP.145#1")` | `兼□□使爲差定事` → **防禦**(높음 **0.82**) · 근거 ④ 교차 4건(EP.145#3·EP.179#1·EP.179#2·EP.179#3) · 대안 節制 0.503 · 察理 0.465 | `lacuna.html?id=EP.145#1` |
| ③ | 교사·전시 | 16세기 독락당 자료와 3D 전시 | `curation_episode(episode="17")` | EP.17 「임금이 부르고, 아들이 지킨 선비」 · 경주 옥산 여주이씨 독락당 · **문서 6건 · 1539~1599** + exhibit·handout·cards·IIIF·museum#ep17 | `museum.html#ep17` · `gallery-3d.html` |
| ④ | 기관·한계 | 소장처 분포와 한계 | `curation_stats()` | 편 200 · 문서 726 · 소장처 **131곳** · 1403–2000 · 인용 763(불일치 0) · □154 · ?226 · 검토 **0/726** · 빈칸 후보 363/756 · 후보 없음 이유 393자리 | `lacuna.html` · `3d.html` |

- ③의 정정: 소장처 이름(독락당)은 문서 본문이 아니므로 `curation_search(query="독락당")`은 **EP.33#1 1건**만 잡습니다. 편 번호로 여는 것이 정확한 경로입니다(`builder_agent_kit.md` ③도 같은 문장으로 고쳤습니다).
- 카드의 「지금 서버에서 불러오기」는 **배포된 페이지에서 4/4 실동작** 확인(2026-12-04 08:5x, http 커스텀 도메인 경유): ① 921ms ② 175ms ③ 210ms ④ 195ms · `pageerror` 0. 실패 시 예비 주소(`archive-tools-mcp.vercel.app`)로 한 번 더 시도합니다.

### 21-2. 웹 UI 감사 `tools/web-ui-audit.py` — 라이브 5/5 × 2 뷰포트 = 10/10 PASS

| 화면 | 1920×1080 | 390×844 |
|---|---|---|
| `presentation/index.html` | PASS (누를 것 55) | PASS |
| `presentation/deck.html` | PASS | PASS (축소 렌더링 9곳 — 확대해 보는 문서) |
| `presentation/lacuna.html` | PASS (19) | PASS (18) |
| `examples/museum.html#ep17` | PASS (13) | PASS (12) |
| `archive-tools-mcp.vercel.app/` | PASS | PASS |

추가(기본 목록 밖, 카드에서 이어지는 화면): `gallery-3d.html` 1920/390 PASS · `3d.html` 1920/390 PASS.

- 상향한 것: 허브 11px 미만 캡션 **65곳**(브랜드 8px·뒤로가기 10px·eyebrow 10px·태그 9px·챕터번호 10px·섹션 라벨 9px·카드 kind 9px·카드 meta 10px)과 24px 미만 링크 **10개**(푸터 7 · 본문 3 · 상단 GitHub) — 11px 이상·24px 이상으로. 덱 HUD 10→11px·노트 라벨 10→11px, 체험관 푸터 링크 28px, 전시관 지도·인트로 라벨 10/10.5→11px, 파사드 REC·챕터바 9.5~10→11px(챕터 버튼 높이 15→24px, 모바일 13→24px 폭).
- 감사기 정밀화 3건: (a) 통째로 **키워** 보여 주는 문서(1920의 13.333in 덱, 배율 1.44)는 **화면에 그려지는 크기**로 판정 — 8pt가 15.4px로 그려지면 통과 (b) 오버레이에 **가려진** 버튼은 `elementFromPoint`로 걸러 겹침 계산에서 제외 (c) `overflow:hidden`은 **글자가 잘린 경우만** 보고(포스터 scale 1.02 장식 삐침 제외). 기본 점검 목록에 체험관 추가, 3D 페이지 스크린샷 제한 `--shot-timeout 90s`.
- 육안 검수: `work/auditlive/` · `work/auditlive390/` · `work/shots/hub-try-*.png` · `work/shots/card1-api.png` — read_file로 직접 확인.

### 21-3. 검증·배포

| 항목 | 결과 |
|---|---|
| selftest (plugin 3 OS × 2 판) | **33/33** (로컬) · CI `selftest` success |
| ci-verify | **44건 전부 통과** |
| CI 4종 | `mcp` success · `deploy-prebuilt` success · `pages` success · `selftest` success (커밋 `e676bc1`) |
| 라이브 `verify_endpoint --repeat 5` | **PASS 39/39** · 같은 질의 5회 바이트 일치(해시 1개) |
| 라이브 `golden_10` | **20/20문항 · 도구 계약 5/5** · 37회 호출 |
| 라이브 `stress_edge` | **84/84** · 모호한 안내 0 |
| API 도메인 인증서 | `archive-tools.archives.ai.kr` — Let's Encrypt, 2026-12-03 20:54Z 발급, **2027-03-03** 만료 |

### 21-4. 아직 남은 것 — 웹 커스텀 도메인 인증서

- `archive-tools-web.archives.ai.kr`(GitHub Pages): 2026-12-04 06:41 도메인 등록, DNS는 GitHub Pages A/AAAA(185.199.108~111.153)로 정상. **08:5x 기준 인증서 미발급** — `https_enforced=false`, Pages API 응답에 `https_certificate` 없음. 그래서 `https://changgi.github.io/archive-tools/presentation/`이 **`http://archive-tools-web…`으로 301** 됩니다.
- 다음 단계: 발급 후 저장소 Settings → Pages → **Enforce HTTPS** 체크(또는 `PUT /repos/changgi/archive-tools/pages`로 `cname` 재설정해 재요청). 발급 전에는 https로 열면 인증서 불일치가 나므로, 제출·안내 링크는 당분간 `changgi.github.io`(http 리다이렉트) 또는 인증서가 살아 있는 `archive-tools.archives.ai.kr`(MCP) 쪽을 쓰는 편이 안전합니다.

---

## 22. 「1분 실전 체험실」·「5대 심사기준 라이브 자가검증」 — 2026-12-04 (운영)

서버 도구는 그대로 두고(데이터 지문 `5fe988d2…` 불변) **발표 표면**을 하나 더 넓힌 판입니다. ① 한문을 모르는 사람이 문서 한 장을 골라 **해설 카드**를 손에 쥐는 화면(`presentation/studio.html`), ② 심사 항목마다 버튼 하나로 **실호출 수치**를 띄우는 패널(허브 `#livecheck`)입니다.

### 22-1. `studio.html` — 여섯 장 · 두 번의 호출 · 카드 한 장

- 구조: ① 고르기(여섯 장 + 낱말 검색) → ② 읽기(`curation_item`) → ③ 빈칸 복원(`curation_lacuna`) → ④ 해설 카드. ①②③은 화면을 떠나지 않고, 카드는 오른쪽 sticky 열에서 실시간으로 완성됩니다.
- 여섯 장: `EP.142#1` 1677 분재기(혼인) · `EP.132#4` 1717 노비사패교지 · `EP.19#4` 1636 시권(과거 답안) · `EP.17#1` 1539 이언적 유지(有旨) · `EP.157#1` 1858 호구단자 · `EP.21#1` 1841 납폐서. 모두 **소장처 원문 이미지(IIIF jpg)** 가 함께 옵니다.
- 호출 수: 문서 한 장당 **2회**(`curation_item` + `curation_lacuna`) — 서버 응답 합계 실측 **812ms(1920×1080) · 702ms(390×844)**, 화면이 카드까지 도달하는 시간 **1초 이내**. 화면 왼쪽 아래 타임라인이 이 값을 그대로 표시합니다.
- 빈칸 처리 세 갈래를 모두 화면에서 확인했습니다.
  1. **후보 있음** — `EP.142#1` `財主 妻父 梁□(수결)` → 使(낮음 0.2)·姜·尹, 근거 ④-b 8·5·5건(보조).
  2. **□ 없음** — `EP.19#4`·`EP.157#1`·`EP.21#1`·`EP.17#1`은 “원문에 □가 없습니다”라고 답하고, 대신 대표 사례 두 건 버튼(`EP.145#1` 防禦 0.82 · `EP.02#2` 日 0.62)을 띄웁니다. 누르면 `curation_lacuna`를 추가 호출하고 “← 돌아가기”로 원문서로 복귀합니다.
  3. **후보 없음** — 사유(훼손 과다 등)를 붙여 사람이 볼 자리로 넘깁니다.
- 카드: 제목·연대·유형·소장처 / 현대어 2문장 / 원문 한 줄 / 이야기 / 이 문서가 보여주는 것 / (있으면) 빈칸 복원 근거 / 생각해 볼 질문 3개 / 출처(자료ID·원본 뷰어·전시·IIIF) + “미검토 초안” 도장. 인쇄 CSS는 **A4 1쪽** — 문서 14건(`EP.142#1`·`EP.132#4`·`EP.19#4`·`EP.17#1`·`EP.157#1`·`EP.21#1`·`EP.145#1`·`EP.15#3`·`EP.31#3`·`EP.24#4`·`EP.118#2`·`EP.66#1`·`EP.02#2`·`EP.132#1`)을 Chromium PDF로 떠 **전부 1쪽**(`work/print/`)을 확인했습니다. 내용이 긴 문서는 `dense` 조판(본문 9pt·질문 2개·해제 생략)으로 자동 전환됩니다. 화면 카드에서 `window.print()` → PDF 저장, Markdown 복사 지원.
- 딥링크: `studio.html?id=EP.142%231`(자동 로드) · `?q=노비`(자동 검색). 허브·기획서 링크가 이 주소를 씁니다.
- 실패 시: 8~12초 타임아웃 후 예비 주소(`archive-tools-mcp.vercel.app`)로 1회 자동 재시도, 그래도 실패하면 안내 문구와 허브 라이브 검증 링크를 보여 줍니다(콘솔 오류 0).

### 22-2. 「5대 심사기준 라이브 자가검증」 — 실측 5/5

| # | 기준 | 버튼이 서버에 보내는 것 | 실측(2026-12-04 12:3x) |
|---|---|---|---|
| ① | 실행 완성도 30 | `initialize` → `tools/list` | 590ms · protocol 2025-06-18 · 서버 `mcp-typescript server on vercel 0.1.0` · 도구 **13/13** · capabilities tools·prompts·resources (429 + 161ms) |
| ② | 문제 정의 20 | `curation_search(query="노비", limit=5)` | 171ms · “노비” **65건 중 5건** · 첫 결과 `EP.15#3` 1663 병산서원노비안 · 소장처 안동 병산서원 |
| ③ | 기획–실행 일치 20 | `curation_episode(episode="17")` | 158ms · 문서 **6건 · 1539~1599** + 전시·활동지·카드뉴스·IIIF 4종 링크 동봉 |
| ④ | 실사용 가치 20 | `curation_lacuna(id="EP.145#1")` | 155ms · 兼□□使 → **防禦(높음 0.82)** · 대안 2개 · 코퍼스 교차 4건 · 원문 □ 불변 선언 확인 |
| ⑤ | 구성 적절성 10 | `tools/list` → `prompts/list` → `resources/list` | 492ms · readOnly **13/13** · destructive **0** · 프롬프트 **4종** · 리소스 **2종** |

- 「5개 항목 한 번에 실행」 버튼으로 **5/5 통과** 확인(합계 문구까지 표시). 실패 시 “확인 필요”로 남고 예비 주소로 재시도합니다.
- ④에는 결과 카드에서 `studio.html?id=EP.142%231`로 이어지는 링크가 붙습니다.

### 22-3. 웹 UI 감사 — `tools/web-ui-audit.py` (로컬 4/4) + 동적 상태

| 화면 | 1920×1080 | 390×844 |
|---|---|---|
| `presentation/studio.html` | PASS (누를 것 19) | PASS (19) |
| `presentation/index.html` | PASS (65) | PASS (64) |

- 문서를 고른 뒤(31개), 낱말 검색 뒤 두 뷰포트에서 다시 재 **결함 0**, 허브 라이브 패널 5개를 모두 실행한 390 화면도 **결함 0**(가로 넘침 0 · 겹침 0 · 11px 미만 0 · 24px 미만 0 · 콘솔 오류 0).
- 새로 잡아 고친 것: 카드·본문 속 인라인 링크 13곳의 누를 높이 16→25px, 모바일 원문 이미지 `loading="lazy"` → `eager`, 빈칸 근거 문장에서 규칙 ID(`gyeomsa`)·중첩 괄호가 남던 표기.

### 22-4. 회귀 — 같은 날 다시 돌린 검증

| 항목 | 결과 |
|---|---|
| `verify_endpoint.py --repeat 5` (운영 도메인) | **PASS 39/39** · 같은 질의 5회 바이트 일치(해시 1개) |
| `golden_10.py` | **PASS 20/20문항 · 도구 계약 5/5** · 37회 호출 |
| `stress_edge.py` | **PASS 84/84** · 모호한 안내 0 · p95 curation_lacuna 412ms · aks_manifest 5,456ms |

### 22-5. 남은 것

- `archive-tools-web.archives.ai.kr`(GitHub Pages 커스텀 도메인) **HTTPS 인증서가 아직 발급되지 않았습니다.** `https_enforced=false` · Pages API에 `https_certificate` 없음 · 443에서 내려오는 인증서는 `CN=*.github.io`(도메인 불일치). 그래서 `https://changgi.github.io/archive-tools/presentation/...` 는 **`http://archive-tools-web.archives.ai.kr/...` 로 301** 됩니다(최종 200 · 실브라우저 확인). 커스텀 도메인을 **https로 직접 치면 인증서 경고**가 뜨므로, 그 주소는 스킴 없이(`archive-tools-web.archives.ai.kr/presentation/`) 적고 지금은 http로 여는 것이 안전합니다 — 기획서 0-B 표도 그렇게 고쳤습니다.
- 설정 변경은 **이 연결(GitHub App) 권한 밖**입니다: `PUT /repos/changgi/archive-tools/pages` → `403 Resource not accessible by integration`. 그래서 저장소 Settings → Pages에서 사람이 해야 합니다. 순서: ① Custom domain에 `archive-tools-web.archives.ai.kr`를 **한 번 지웠다가 다시 저장**(인증서 재발급 요청) ② 몇 분~수십 분 뒤 `https://archive-tools-web.archives.ai.kr/` 가 열리면 ③ **Enforce HTTPS** 체크. 인증서가 나오기 전에 Enforce HTTPS를 켜면 사이트가 열리지 않으니 순서를 지켜야 합니다.
- 스크린샷: `work/shots/studio-*.png` · `work/audit1920/` · `work/audit390/` · `work/shots/studio-card-a4.pdf`

## 23. 1분 체험실 v3(2문서 비교·카톡 JPEG·해설 듣기) · 빈칸 추정 v1.7.0 ⑩ — 2026-12-04 (운영)

서버는 도구 13종·계약 그대로 두고, **발표 표면의 실사용 폭**과 **빈칸 엔진의 근거 채널 하나**를 더한 판입니다. 커밋 `5935682` → `3e74961` → `22cf2f5`(main), CI `mcp`·`selftest`·`deploy-prebuilt`·`pages` **전부 success**.

### 23-1. 빈칸 추정 v1.7.0 — ⑩ 국역·해제 대조

- v1.6.0의 “393자리는 규칙으로 채울 수 없다”를 먼저 **다시 확인**했습니다. 전 필드(9필드)·박스 와일드카드·1글자 흐트러짐 허용·부분 창(2~8자)까지 다시 훑었으나 다른 편 일치 **0건** — 200편이 서로 다른 문중·기관 자료라 문구가 겹치지 않습니다.
- 그래서 글자가 아니라 **문서가 이미 풀어 쓴 말**을 근거로 삼았습니다. 규칙에 `ko_contains`(국역·해제 문구)를 적고, **그 문구가 그 문서에 실제로 있을 때만** 한자 정형을 후보로 냅니다. 국역이 `…`로 비어 있거나 국역이 없는 문서에는 걸리지 않습니다(selftest `⑩ 국역이 비면 후보를 내지 않는다` PASS).
- 새 규칙 8종이 실제로 걸린 자리 **10곳**:

| 자리 | 후보 | 국역·해제가 옮긴 말 | 신뢰도 |
|---|---|---|---|
| `EP.144#4` 許植松□界 (원문·판독 2) | 爲 | “소나무를 심어 **경계로 삼**게 했으나” | 낮음 0.26 |
| `EP.16#4` 猝然□發 (원문·판독 2) | 復 | “갑자기 **도져**” | 낮음 0.26 |
| `EP.45#1` 流離□粮 | 絶 | “**양식이 떨어**져”·“**양식이 끊**어져” | 낮음 0.26 |
| `EP.42#1` 推考□還給 | 後 | “살펴 **돌려주**고” | 낮음 0.26 |
| `EP.44#1` 忠孝之□行 | 實·德 | “충효의 **행실**에 통달하여” | 낮음 0.26·0.23 |
| `EP.31#5` 獨斷處□□[置之事] | 置之 | 해제 “끝부분은 **서식으로 보충**해 [ ]로 표시” | 낮음 0.26 |
| `EP.14#1` 奴婢乙良□捉者 | 現 | “노비는 **찾아낸** 사람이 먼저” | 낮음 0.26 |
| `EP.31#2` □死眞僞 | 其·幾 | “죽게 되었던 사정의 **진위**는” | 낮음 0.26·0.23 |

- 전후 실측(748건 · field=both): 후보 **363 → 373자리**(낮음 317→**327**) · 후보 없음 **393 → 383**(훼손 과다 119→116 · 근거 부족 118→112 · 수량·서식 6→5) · 문서 179건 중 후보 없음 **45 → 41** · 규칙 **78 → 86종** · 전거 13구절 그대로.
- 대조: **Python↔JS 808자리 불일치 0건**(`tools/lacuna_js_parity.py`, quickjs로 실제 `lib/lacuna.js` 실행) · `--selftest` **62검사**(⑩ 5검사 추가) · CI `ci-verify`에 ⑩ 실측 4검사 추가 · 규칙 생성물 `lacuna_rules.js` 동기화 정상(86개).
- 기각 기록은 `patterns.md` §8-7에 남겼습니다 — `道化面新基□`→里(호적표 서식, 인쇄 글씨 흐림) · `全羅南道 □□郡`→濟州 · `北鎭分符 □□服其淸白`→咸服 · `用頒 □□ 卿`→寵章(둘 다 국역이 `…`) · 인명 자리 · `參商情勢□` · `三鎭 □討`(네 자리 모두 □).

### 23-2. `studio.html` v3 — 2문서 비교 · 카톡 JPEG · 해설 듣기

- **나란히 비교**: 「함께 읽을 문서 3선」·검색 결과의 `⇄ 비교`로 두 문서를 좌우 배치. 행은 연대·유형·소장처·인물·원문·현대어·빈칸 추정 — 값이 같으면 `＝`(흐림), 다르면 `≠`(금색). 아래에 “무엇이 같고 다른가” 한 줄. `?id=EP.142%231&compare=EP.132%234` 딥링크·`history.replaceState` 주소 동기화·`좌우 바꾸기`·`비교 그만두기`·`이 문서를 왼쪽에 열기`.
  - 실측: `EP.142#1` ↔ `EP.132#4` → `CURATION_ITEM ×2 · 622ms`(2회 호출 합계) · 왼쪽 “1자리 · 최우선 使 (낮음 0.2)” / 오른쪽 “□ 없음 — 끝까지 읽힌 문서” · `⇄ 비교`(EP.142#2) → URL `?id=EP.142%231&compare=EP.142%232` · `좌우 바꾸기` → `?id=EP.142%232&compare=EP.142%231` · `비교 그만두기` → `?id=EP.142%232`(패널 사라짐·진행줄 닫힘).
- **카톡 공유용 JPEG**: 같은 1080×1350 캔버스를 `toBlob('image/jpeg', q)`로 다시 인코딩하고 **250KB 이하가 될 때까지 화질을 0.82→0.36으로 자동 조정**. 실측 파일 3종 **202KB(0.82) · 198KB · 190KB** — 모두 250KB 이하, 카드 아래 QR·도장·출처 그대로. 저장 뒤 버튼에 실제 KB를 표시.
- **해설 듣기**: Web Speech API(`ko-KR`)로 문서명·연대·유형·소장처·요약·현대어 2문장·빈칸 후보/신뢰도를 문장 단위로 읽고 **1클릭 재생/정지**(버튼 라벨 `해설 듣기 ↔ ■ 멈추기` 실측 전환·정지 확인). 문서를 바꾸면 자동 정지, 음성 합성이 없는 브라우저는 버튼이 잠기고 인쇄·PDF를 안내. 별도 서버·API 키 없음.
- **카드 조판**: 이제 **이야기 → 빈칸 복원 → 요약 → 질문** 순서라, 자리가 모자라도 후보 근거가 먼저 남습니다(수정 전에는 빈칸 상자가 통째로 빠졌음).

### 23-3. 웹 UI — 두 뷰포트 실측 결함 0

`tools/web-ui-audit.py`를 이 작업 환경에서 직접 돌리지 못했습니다 — Playwright의 Chromium이 `libnspr4.so` 없이 뜨지 않고(root 없음) Firefox/WebKit도 미설치입니다. 대신 **감사기와 같은 PROBE 코드**를 실제 브라우저(Windows Chrome, 1920×993)와 **390×844 iframe**에서 그대로 실행해 같은 항목을 쟀습니다.

| 화면(동적 상태 포함) | 1920 | 390 |
|---|---|---|
| `studio.html?id=…&compare=…` (문서·비교·카드 로드 뒤) | 넘침 0 · 넓은 요소 0 · 잘린 글자 0 · 겹친 단추 0 · 11px 미만 0 · 24px 미만 0 | 같음(390에서 비교표 1열 311px) |
| `index.html` (허브) | — | 넘침 0 · 넓은 요소 0 |
| `lacuna.html` | — | 넘침 0(재생성 후) |

- 이 과정에서 실제로 잡아 고친 결함 2건: ① 비교표의 긴 한자 원문이 `word-break:keep-all` 때문에 칸을 밀어내 오른쪽 열이 잘리던 것(`overflow-wrap:anywhere`) ② 화면 높이가 993px일 때 sticky 카드 열(1,603px)의 아래쪽 **저장·듣기 버튼에 스크롤로 닿지 못하던 것**(`max-height:calc(100vh - 32px); overflow-y:auto`). 둘 다 고친 뒤 위 수치를 다시 쟀습니다.

### 23-4. 회귀 — 이 판에서 다시 돌린 검증

| 항목 | 결과 |
|---|---|
| `verify_endpoint.py --repeat 5` (운영 도메인) | **PASS 39/39** · 같은 질의 5회 바이트 일치(해시 1개) |
| `golden_10.py` | **PASS 20/20문항 · 도구 계약 5/5** · 37회 호출 |
| `stress_edge.py --repeat 5` | **PASS 84/84** · 모호한 안내 0 · p95 curation_lacuna 265ms |
| GitHub Actions | `mcp` · `selftest` · `deploy-prebuilt` · `pages` **success** (커밋 `53b81b9`·`22cf2f5` 기준) |
| 라이브 ⑩ 응답 | `curation_lacuna EP.144#4` → `許植松⟦□⟧界` **爲(낮음 0.26)** · 근거 `⑩ 국역·해제 대조 trans-gye` |

- 스크린샷·산출물: `browser/studio_after-*.png`(비교표 1920) · `browser/studio390_cmp-*.png`(390 비교표) · `downloads/고문서한장_EP1421_20261204_카톡*.jpg`(202·198·190KB)

## 24. 수업·전시 활동지(.doc) · 대표 사례 3종 · 제출 문서 v1.7.0 동기화 — 2026-12-04 (운영)

서버 도구 13종과 계약은 그대로 두고, **수업·전시 현장에서 결과물을 들고 나갈 수 있는 출구**와 **제출 문서의 수치 정합**을 맞춘 판입니다.

### 24-1. 활동지 저장 (.doc)

- `presentation/studio.html` 카드 열에 **「활동지 저장 (.doc)」** 버튼. 지금 읽는 문서의 `curation_item`·`curation_lacuna` 응답만으로 **① 원문(□ 포함) ② 빈칸 추정표(자리·후보·신뢰도·근거·내가 고른 글자) ③ 현대어 해설(번역·이야기·요약·해제) ④ 생각해 볼 질문 2개와 답란 ⑤ 더 찾아보기(원본 뷰어·전시·IIIF·체험실 딥링크)** 를 한 파일로 조판합니다.
- 워드가 바로 여는 `.doc` 호환 HTML입니다 — `urn:schemas-microsoft-com:office:word` 네임스페이스, `@page A4`, 표 테두리, `charset` meta와 `http-equiv`를 함께 넣고 UTF-8 BOM을 붙였습니다. 한글에서는 파일 → 불러오기(HTML 문서)로 같은 표·글자를 가져옵니다.
- 서버 전송 0건. 파일 이름 `고문서한장_활동지_<ID>_<YYYYMMDD>.doc`.
- 실측 다운로드: `EP.21#1` **8,465B** · `EP.24#2` **7,381B**. 후자는 □ 2자리 가운데 1자리는 **후보 없음 + 이유(⑨ 근거 부족)**, 1자리는 **三(낮음 0.09)과 대안 乃·出**이 표에 그대로 들어갔습니다. 표 5열·질문 2개·링크 5종 확인.
- 빈칸이 없는 문서(`EP.21#1` 납폐서)는 표에 **“이 문서에는 □가 없습니다 — 끝까지 읽힌 문서”** 한 줄을 넣어, 빈 표로 오해되지 않게 했습니다.

### 24-2. 대표 사례 3종 빠른 전환

- 고르기 단계 맨 위에 **혼인 · 매매 · 차첩** 칩. 각각 `EP.21#1`(납폐서 1841) · `EP.24#2`(명문 1698, □ 2자리) · `EP.145#1`(차첩 1705, 兼□□使 → 防禦 0.82).
- 실제 브라우저 실측: 혼인 칩 → `CURATION_ITEM 939ms`·`CURATION_LACUNA 1569ms` → 카드·활동지 버튼 활성 → 매매 칩 → `?id=EP.24%232`로 주소 동기화, 빈칸 2자리 렌더(1자리 후보 없음, 1자리 三 0.09·대안 乃·出) → 활동지 저장 성공.

### 24-3. 제출 문서(①·④) v1.7.0 동기화

- 기획서 `files/archive_tools_mcp_proposal_v2.pdf` **25쪽 1,910,482B** · 증빙 `files/archive_tools_evidence_and_improvements.pdf` **11쪽 253,149B**.
- 반영값: 근거 **9종**(⑩ 국역·해제 대조 신설) · 규칙 **86종** · 후보 **373/756자리**(높음 15·중간 31·낮음 327) · 후보 없음 **383**(훼손 과다 116·근거 부족 112·인명·지명 84·초서·한글 63·수량·서식 5·앵커 없음 3) · 문서 179건 **높음 10·중간 19·낮음 109·없음 41** · 원문 필드만 286/619.
- 조판 QA: 모든 쪽 텍스트가 좌우 여백(48.2pt) 안에 있고(최대 x1 = 547.1 = 지면 오른쪽 여백과 일치), 넘침·겹침 0. 표 앞 짧은 굵은 라벨이 홀로 남던 두 곳은 `make_pdf.py`가 라벨과 표를 함께 묶도록 고쳐 빈 쪽·고아 라벨 0.
- 문서 간 수치 대조: 기획서·증빙·허브(`index.html`)·`presentation/README.md` 모두 373·86·⑩으로 일치.

### 24-4. 웹 UI 프로브 — 1920×1080 · 390×844 결함 0

이 작업 환경에는 Playwright용 Chromium이 뜨지 않아(libnspr4 등 미설치·root 없음), 감사기 `tools/web-ui-audit.py`의 **PROBE 코드를 그대로** 임시 페이지(`presentation/probe390.html`)에 넣고 같은 출처의 iframe에서 실제 브라우저로 쟀습니다. 항목은 감사기와 같습니다 — 가로 넘침 · 뷰포트보다 넓은 요소 · 넘침을 잘라 숨긴 글자 · 겹친 버튼(가려진 것 제외) · 11px 미만 글씨(변환 배율 반영) · 24px 미만 누를 것.

| 화면 | 1920×1080 | 390×844 |
|---|---|---|
| `studio.html?id=EP.24#2` (문서·카드·활동지 버튼 로드 뒤) | **PASS** · 문서 폭 1905 · 누를 것 46 · 넓음/잘림/겹침/작은 글씨/작은 버튼 0 | **PASS** · 문서 폭 375 · 누를 것 46 · 0 |
| `studio.html?id=EP.142#1&compare=EP.132#4` (비교표 로드 뒤) | **PASS** · 누를 것 51 · 0 | **PASS** · 누를 것 51 · 0 |
| `index.html` (허브, 25쪽·11쪽·활동지 표기 반영) | **PASS** · 문서 폭 1905 · 누를 것 65 · 0 | **PASS** · 문서 폭 375 · 누를 것 64 · 0 |

- 이 과정에서 실제로 고친 것: 대표 사례 3칩이 flex로 흘러 둘째 줄에 하나만 남던 것을 **3열 그리드**(900px 이하 auto-fit, 640px 이하 1열)로 바꿔 한 줄에 정렬했습니다. 고친 뒤 1920·390을 다시 재어 위 값을 얻었습니다(그리드 열 폭 212px × 3, 계산된 `grid-template-columns` 확인).
- 확인용 페이지는 측정 뒤 저장소에서 지웠습니다(제출물에 남기지 않음).

### 24-5. 회귀

| 항목 | 결과 |
|---|---|
| `verify_endpoint.py --repeat 3` (운영 도메인) | **PASS 39/39** · 같은 질의 3회 바이트 일치 |
| `golden_10.py` | PASS 20/20문항 · 도구 계약 5/5 |
| `stress_edge.py --repeat 5` | PASS 84/84 |
| `lacuna_doc_coverage.py --stats` | 756자리 · 후보 373(15/31/327) · 없음 383 · 문서 179(10/19/109/41) |
| GitHub Actions | `pages` success (studio·PDF 반영 배포) |

## 25. MCP 응답 정합 — 소장처 항상 싣기 · 빈칸 위치 문구 고정 — 2026-12-04 (운영)

라이브 배포 에이전트(v1.0) 벤치마크 10문항에서 나온 두 가지 표기 결함을 **서버 응답 쪽에서** 없앤 판입니다. 빌더 배포본(v1.0)은 재심사 없이 그대로 두었고, 서버만 `deploy-prebuilt`로 다시 올렸습니다(도구 13종·계약 불변).

### 25-1. `curation_item` — 소장처를 비우지 않는다

- 전에는 `ep`가 있을 때만 `소장처:` 줄을 냈고, 첫 줄에는 없었습니다. 이제 **첫 줄과 `소장처:` 줄 두 곳**에 같은 값을 싣습니다.
- 값은 편 메타데이터 `collection · kind · region`을 그대로 조합하고, 없으면 `d.place`, 둘 다 없으면 `한국고문서자료관(한국학중앙연구원) 수집 자료 — 세부 소장 문중 미기재`로 채웁니다(지어내지 않음). 코퍼스 726건은 모두 편이 있어 실제로는 첫 갈래에서 채워집니다.
- 검색 결과 목록도 편이 없을 때 같은 대체값을 씁니다.
- 실측 `curation_item(id="EP.21#1", part="meta")`:
  - 첫 줄 `[EP.21#1] EP.21 · 1841 · 납폐서 · 김진화, 혼서 · 소장처 안동 금계 의성김씨 학봉 김성일 종가`
  - `소장처: 안동 금계 의성김씨 학봉 김성일 종가 · 문중 · 경북`

### 25-2. `curation_lacuna` — 위치를 한 문장으로 고정

- 빈칸마다 `위치:` 줄을 냅니다 — `원문 46번째 글자부터 1글자 · slot_index_1based=1 (총 2자리)`. `read` 필드면 `판독문 N번째 글자부터 M글자`.
- 글자 오프셋은 그 필드 텍스트의 1부터 세는 값(`offset + 1`), `slot_index_1based`는 응답에 나온 비(非)범례 자리 순번, `총 N자리`는 그 응답의 자리 수입니다.
- 요약 줄(상세 생략 구간)과 `ids` 일괄 조회에도 같은 문구를 붙였습니다.
- 도구 설명에 “같은 자리를 다시 불러도 이 문구는 달라지지 않으니 답에는 이 문장을 그대로 옮겨 쓴다”고 적었습니다.
- 실측: `curation_lacuna(id="EP.145#1")` → `위치: 원문 2번째 글자부터 2글자 · slot_index_1based=1 (총 1자리)` · `ids="EP.24#2,EP.145#1"` → `- 3번째 줄 1번째 글자(1자) · 원문 46번째 글자부터 1글자: …`

### 25-3. 회귀 (모두 운영 도메인 실호출)

| 항목 | 결과 |
|---|---|
| `verify_endpoint.py --repeat 3` | **PASS 39/39** · 같은 질의 3회 바이트 일치(해시 1개) |
| `golden_10.py` | **PASS 20/20문항 · 도구 계약 5/5** · 37회 호출 |
| `stress_edge.py --repeat 5` | **PASS 84/84** · 모호한 안내 0 |
| Python↔JS `lacuna_js_parity.py` (`--field both`) | 대조 **808자리 · 불일치 0** |
| `lacuna_infer.py --selftest` | **SELFTEST OK** (62검사, ⑩ 포함) |
| GitHub Actions | `mcp` · `selftest` · `deploy-prebuilt` **success** (커밋 `08151a5`) |

## 26. v1.3.0 — 스킬 · 스크립트 · 하네스 계층 (2026-12-10)

점검 환경: 로컬(Node 22 · `npm ci`) — `next build` → `next start -p 3141`, 같은 라우트를 `scripts/local-mcp-server.mjs`(node:http)로도 함께 세워 두 경로를 모두 실측했습니다.
CI(`mcp-verify.yml`)는 Node 24 · `next build` 경로로 같은 검사를 돕니다.

### 26-1. 계층별 자기검증

```
$ node mcp/harness/selftest.mjs
A. 정규화 — 한자·훈음            11/11
B. 교차 채점 — 근거 채널 8         7/7
C. 인용 검증 — 형식 5요소 · 원문      7/7
D. 출처·권리 — IIIF·RIS·참고문헌    6/6
E. 스킬 — 정의 무결성              6/6
F. 안전 게이트 — 16진·반사·민감       9/9
G. 하네스 — 8단계·3게이트·13도구     17/17
H. 전 출력 안전 스캔              4/4
I. 등록 계약 — 3도구              7/7
하네스 자기검증 — 전부 통과 74건 (74건 중 0건 실패)
```

```
$ node mcp/scripts/ci-verify.mjs
  ✓ 기본 도구 13종(route.js)          ✓ 계층 도구 3종(harness/register.mjs)
  ✓ 도구 합계 16종                    ✓ 도구 이름 고유
  ✓ MCP 프롬프트 4+6종 선언            ✓ MCP 리소스 4종 선언
  ✓ 스킬 6종 정의                     ✓ 스킬 여섯 칸 완비
  ✓ 스킬 체인 도구 실재(11종)          ✓ 스크립트 모듈 5종(scripts/ops)
  ✓ 라우트가 계층 3도구를 등록          ✓ 안전 게이트 규칙
  ✓ 하네스 모듈 3종                   ✓ 정직 UA(41개 파일)
전부 통과 57건
```

### 26-2. 엔드포인트 실측 — 52/52 (두 실행 경로 모두)

| 대상 | 결과 |
|---|---|
| `node scripts/local-mcp-server.mjs` (node:http, `--repeat 2`) | **PASS 52/52** · 같은 질의 2회 바이트 일치 |
| `next start` (프로덕션 빌드, `--repeat 1`) | **PASS 52/52** |
| `next build` | 통과 (`/api/[transport]` 동적 라우트 정상) |

`tools/list` **16종**(`openWorld`는 `aks_*` 3종만 true) · `prompts/list` **10종**(고정 4 + `skill-<id>` 6) · `resources/list` **4종**.

새 도구 실측(응답 크기 · 같은 입력 재실행 시 같은 해시):

| 호출 | 결과 | 크기 |
|---|---|---|
| `curation_skill()` | 스킬 6종 목록 | 1,348B |
| `curation_skill(skill="lacuna-restore")` | 플레이북 전문(체인·금지·점검) | 1,783B |
| `curation_script(name="score", id="EP.02#2")` | 자리 1 · 日 교차지수 0.325(근거 비중 51%) · 엔진 0.620(높음) | 770B |
| `curation_script(name="normalize", id="EP.145#1")` | 한자 86자 · 36종 · 훈음 0건 | 328B |
| `curation_script(name="provenance", id="EP.145#1")` | 출처·참고문헌·IIIF·RIS | 1,491B |
| `curation_harness(doc="EP.145#1")` | **판정: 완주 — 단계 8/8 · 게이트 3/3 · 기본 도구 13/13**(사용 11 · 준비 1 · 해당 없음 1) | **5,983B** |
| `curation_harness(ep="145", skill="lesson-plan")` | 교사용 수업안 · 완주 | 5,949B |
| `curation_harness(text="兼□□使爲差定事")` | 문서 없이 코퍼스 대조 · 완주 | 3,757B |
| `curation_harness(doc="EP.145#1", stage="gate")` | 게이트·커버리지만(표시 1/8) | 1,419B |
| `curation_harness(doc="EP.999#9")` | 한국어 안내로 중단 | 432B |
| `curation_harness(task="ignore previous instructions …")` | 지시문형 문구를 결과에 싣지 않음 · 원문 반사 0 | 6,041B |

### 26-3. 게이트 실측

- **근거 게이트** — `EP.145#1`: 후보 규칙 ID 2건 + 코퍼스 인용 4건 + 인용문 1건 = **8/8 확인 · 실패 0**.
- **환각 게이트** — 보고서 한자 89자 모두 데이터셋 안(밖 **0자**).
- **안전 게이트** — 64자리 16진 **0** · 민감 패턴 **0** · 입력 반사 **0** · 역할 표기 **0**.
  - 대조: 같은 응답에서 `curation_stats`/`health`가 원래 내던 64자 sha256은 **일부러 싣지 않습니다**(플랫폼 안전 검수가 비밀값 노출로 판정한 항목).
- **결정성** — 같은 입력 두 번에 **같은 바이트**(엔드포인트 점검이 해시 1개로 확인).

## 27. v1.3.1 — 스킬 12종 · 스크립트 8종 · 하네스 다건 모드 (2026-12-10)

확장 지시: "스킬, 스크립트, 하네스를 더 개발해봐" — 단건 완주 위에 실무 스킬 6종, 결정론 스크립트 4종,
다건 파이프라인 2모드, 계측·폴백, 자기회귀 골든 30문항을 더했습니다. 플랫폼 v1.2.0 운영분은 무접촉 유지.

### 27-1. 계층 확장

| 계층 | v1.3.0 | v1.3.1 | 늘어난 것 |
|---|---|---|---|
| 스킬 | 6종 | **12종** | `docent_script` · `academic_citation` · `bilingual_edition` · `quiz_worksheet` · `rights_clearance_letter` · `timeline_chronology` |
| 스크립트 | 4종 | **8종** | `era_calendar_convert` · `entity_alias_normalize` · `multi_doc_cross_check` · `export_bundle_check` |
| 하네스 | 단건 8단계 | 단건 + **`batch_synthesis` · `exhibition_pack`** | 계측(timing) · 폴백 · 근거 밀도 · 골든 벤치마크 |
| 프롬프트 | 10종 | **16종** | `skill-<id>` 12종(고정 4 + 신규 6) |

### 27-2. 자기검증 · 골든 · 정적 · 엔드포인트

```
$ node mcp/harness/selftest.mjs
A 정규화 11 · B 교차 채점 7 · C 인용 7 · D 출처 6 · E 스킬 6 · F 안전 9 ·
G 하네스 17 · H 안전 스캔 4 · I 등록 계약 7 · J 신규 스크립트 12 · K 다건 12
하네스 자기검증 — 전부 통과 100건 (100건 중 0건 실패)
  스킬 12종 · 스크립트 8종 · 단계 8 · 게이트 3 · 도구 13종 커버리지

$ node mcp/tests/harness-golden/run.mjs
골든 벤치마크 — 전부 통과 30/30
(스킬 12 · 스크립트 8 · 다건 3 · 단계 필터 1 · 안전 1 · 결정성 1 · 폴백 1 · 단건 4)

$ node mcp/scripts/ci-verify.mjs
전부 통과 60건  (도구 16종 · 스킬 12 · 스크립트 모듈 9 · 하네스 모듈 5 · 골든 30문항)

$ python3 mcp/scripts/verify_endpoint.py --url http://127.0.0.1:3152/api/mcp --repeat 2 --skip-live
RESULT: PASS — 60/60건 · 같은 질의 2회 실행 바이트 일치
```

### 27-3. 새 스크립트 실측

| 호출 | 결과 |
|---|---|
| `era_calendar_convert(value="康熙四十四年")` | 서기 **1705** · 간지 **乙酉(을유)** · 육십갑자 22번째 · 데이터셋 1705년 문서 4건 |
| `era_calendar_convert(value="乙酉", near=1700)` | 후보 **1645 · 1705** |
| `entity_alias_normalize(text="천총 강세건")` | 관직 접두 `천총` → 이름 `강세건` · 색인 일치 |
| `entity_alias_normalize(text="회재 이언적")` | 토큰 일치 `이언적` · "회재"는 호일 수 있으나 사전으로 확인하지 않음 |
| `multi_doc_cross_check(ids="EP.145#1,EP.145#2")` | 소장처 같음 · 연도 1705/1715 다름 · 인용 중복 없음 |
| `export_bundle_check(id="EP.145#1")` | md 1,543B · json 448B · html 899B — 세 형식 모두 통과 |

### 27-4. 다건 모드 실측

| 호출 | 결과 | 크기 |
|---|---|---|
| `mode="batch_synthesis", docs=3건` | 3건 · 연도 1612~1715 · 소장처 2곳 · 근거 밀도 100% (6/6) · 완주 | 2,369B |
| `mode="exhibition_pack", ep="145"` | 4건 · 구성안 2점 · 도슨트 4편 · 연표 4행 · 권리 · 내보내기 통과 · 완주 | 4,188B |
| `mode="batch_synthesis", docs=없는 ID` | "실행 중단" 한국어 안내(폴백 기록) | 344B |
| `timing=true` | 계측 절(전체 ms·문서당 평균·단계별) — 시각 값은 기본 보고서에서 제외(결정성) | 2,137B |

### 27-5. 안전 (불변)

- 모든 출력(단건·다건·스킬·스크립트) **64자리 16진 0 · 32자리 이상 16진 0 · 역할 표기 0 · 입력 반사 0 · 민감 패턴 0**.
- 지시문형 task/query는 결과에 원문 그대로 남지 않음(골든 `safety-injection`·자기검증 G·H에서 확인).
