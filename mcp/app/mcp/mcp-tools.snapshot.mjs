// app/mcp/mcp-tools.snapshot.mjs — tools/list · initialize 응답의 빌드 시점 고정본.
// (2026-12-10 v1.3.1) 플랫폼 프로브가 컨테이너 직후 tools/list 를 던질 때 데이터 2.5MB 적재를
// 기다리지 않도록, 실제 핸들러가 돌려주는 값을 그대로 저장해 둔다.
// 이 파일은 손으로 쓰지 않는다 — `node scripts/tools-snapshot-handler.mjs --write` 로 생성하고
// `node scripts/tools-snapshot.mjs --check <포트>` 로 실제 핸들러와 같은지 대조한다.
export default {
  "serverInfo": {
    "name": "mcp-typescript server on vercel",
    "version": "0.1.0"
  },
  "instructions": "「고문서 한 장」 정적 데이터셋(200편 · 문서 726건)의 판독·번역·해제·이야기와 훼손 빈칸(□) 추정 후보를 돌려주는 읽기 전용 조회기. 모든 응답은 데이터에 있는 문자열과 계산 결과이며, 검토 칸이 빈 문서의 판독·번역은 사람 대조 전 초안이다.",
  "tools": [
    {
      "name": "curation_search",
      "description": "「고문서 한 장」 큐레이션 데이터셋(200편 · 문서 726건 — 판독 · 번역 · 해제 · 이야기 전문)에서 낱말 · 한자 · 인물 · 문서유형 · 연대로 찾는다. 조선시대 고문서(고신 · 교지 · 홍패 · 호구단자 · 명문 · 편지 …)의 판독·번역·해제 전문을 함께 돌려준다. 결과마다 문서 id가 붙는다. 예: query=\"이언적\", query=\"혼인 납폐서\", type=\"홍패\", year_from=1800.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "default": "",
            "description": "찾을 낱말 — 한국어 · 한자 · 이름 · 문서명 일부. 여러 낱말이면 모두 들어간 문서를 먼저 찾고, 없으면 하나라도 들어간 문서를 보여 준다. 비우면 필터만 적용"
          },
          "type": {
            "type": "string",
            "default": "",
            "description": "문서유형 (예: 고신, 교지, 홍패, 호구단자, 명문, 분재기, 편지, 유서)"
          },
          "person": {
            "type": "string",
            "default": "",
            "description": "인물 이름 (예: 이언적, 최진립)"
          },
          "year_from": {
            "type": [
              "number",
              "string"
            ],
            "description": "시작 연도 (1000~2100)"
          },
          "year_to": {
            "type": [
              "number",
              "string"
            ],
            "description": "끝 연도 (1000~2100)"
          },
          "episode": {
            "type": "string",
            "default": "",
            "description": "편 번호 또는 폴더 이름 (예: \"17\", \"EP.17\", \"dongnakdang\")"
          },
          "scope": {
            "type": "string",
            "default": "series",
            "description": "series=정식 200편(726건)만 · all=번호 전 기획 예시 3편(22건) 포함"
          },
          "limit": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 문서 수 (1~20, 기본 8)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_search",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_item",
      "description": "큐레이션 문서 한 건의 전문 — 소장처(문중·기관 · 유형 · 지역) · 판독(이미지에서 읽은 글자) · 원문 · 번역 · 해제 · 요약 · 이야기와 전시 웹페이지 · 수업 활동지 · 카드뉴스 · IIIF · 원본 뷰어 링크까지. id는 자료ID 또는 \"EP.17#3\"(편#순서). part로 읽기/이야기/메타만 골라 받을 수 있다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "description": "자료ID(G002+AKS+…) 또는 \"EP.17#3\" · \"dongnakdang#2\""
          },
          "part": {
            "type": [
              "string",
              "number"
            ],
            "default": "all",
            "description": "all=전문 · reading=판독·원문·번역·해제 · story=이야기·캡션 · meta=머리 정보와 링크만"
          },
          "max_chars": {
            "type": [
              "number",
              "string"
            ],
            "description": "항목별 글자 상한 400~6000(기본 3000, 원문·번역은 더 넉넉)"
          }
        },
        "required": [
          "id"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_item",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_episode",
      "description": "「고문서 한 장」 한 편(회차)의 구성 — 제목 · 소장처 · 시대 · 기획 의도 · 큐레이터 노트 · 문서 목록과 이 편의 산출물 링크(전시 웹페이지 · 수업 활동지 · 카드뉴스 · IIIF · 기록 꾸러미). 200편 모두 같은 구조.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "episode": {
            "type": "string",
            "description": "편 번호 또는 폴더 이름 (예: \"17\", \"EP.17\", \"dongnakdang\")"
          },
          "part": {
            "type": [
              "string",
              "number"
            ],
            "default": "all",
            "description": "all=전부 · list=문서 목록만 · meta=기획 의도와 링크만"
          }
        },
        "required": [
          "episode"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_episode",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_people",
      "description": "큐레이션에 나오는 인물 258명 찾아보기 — 이름으로 찾으면 그 사람이 적힌 문서와 편을 보여 준다(여러 편에 걸친 인물 포함). 문서에 적힌 이름만 세며, 같은 이름이 같은 사람인지는 문서로만 확인할 수 있다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "default": "",
            "description": "이름 일부 (예: \"이언적\", \"최진립\", \"김씨\")"
          },
          "limit": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 인물 수 (1~60, 기본 15)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_people",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_timeline",
      "description": "큐레이션 문서 726건의 연표 — 연도 범위로 그 시대 문서를 시간순으로 본다(연대 미상 52건 제외). 연도는 문서명·연호에서 읽은 값이고, 추정·자료관 연대는 데이터에 근거가 표시돼 있다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "year_from": {
            "type": [
              "number",
              "string"
            ],
            "description": "시작 연도 (예: 1592)"
          },
          "year_to": {
            "type": [
              "number",
              "string"
            ],
            "description": "끝 연도 (예: 1700)"
          },
          "episode": {
            "type": "string",
            "default": "",
            "description": "한 편 안에서만 볼 때(예: \"17\")"
          },
          "limit": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 문서 수 (1~60, 기본 25)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_timeline",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_quotes",
      "description": "문서 위에 적힌 문장 763곳 — \"현대어 풀이(原文)\" 쌍으로 검색한다. 원문과 그 현대어 풀이(뜻)를 낱말 또는 한자로 찾는다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "default": "",
            "description": "찾을 낱말 · 한자 (예: \"농사\", \"課農桑\", \"어머니\")"
          },
          "limit": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 인용 수 (1~30, 기본 15)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_quotes",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "doc_type",
      "description": "고문서 유형 사전 — 고신 · 교지 · 홍패 · 백패 · 호구단자 · 준호구 · 납폐서 · 명문 · 분재기 · 완문 · 소지 · 상량문 … 의 뜻과 읽는 법(서식 설명), 그리고 데이터셋에서 그 유형의 실제 문서 예를 돌려준다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "query": {
            "type": "string",
            "description": "문서 유형 이름 (예: \"홍패\", \"준호구\", \"분재기\") — 이름 일부로도 찾는다"
          }
        },
        "required": [
          "query"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "doc_type",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_lacuna",
      "description": "고문서 훼손 빈칸(□)의 추정 후보 — 원문은 그대로 두고 근거·신뢰도·출처(EP.xx#y)·원문 이미지 주소를 함께 낸다. 근거는 ① 관용구·서간 투식 ② 날짜·간지·관직·수량 정형 ③ 경전 인용 ④ 같은 데이터셋 다른 문서와의 문맥 교차 ⑤ 원문 이미지(사람 확인) ⑥ 잔획·부수 단서 ⑦ 문서 내부 대조 ⑧ 동일 편·문서 교차 ⑩ 국역·해제 대조 아홉 가지다. id는 문서 하나(\"EP.02#2\"), ids는 여러 문서(최대 20건), ep는 편 하나의 □ 있는 문서 요약, text는 □를 넣은 임의의 한문(2,000자 이하)이다. partial_clue는 보이는 부수·변방(氵·亻·訁·辶 등)·이름(삼수변)·총획(10획) 단서다. 결과는 미확정 참고용 가설이며 원문 판독이 아니다. 빈칸마다 위치를 `위치: 원문 31번째 글자부터 1글자 · slot_index_1based=1 (총 2자리)` 형식의 한 문장으로 고정해 낸다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "id": {
            "type": "string",
            "default": "",
            "description": "문서 ID — 자료ID 또는 \"EP.02#2\"(편#순서). 비우면 ids·ep·text로 넘어간다"
          },
          "ids": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ],
            "default": "",
            "description": "여러 문서를 한 번에 — 쉼표로 나열(\"EP.02#2,EP.39#1\") 또는 문자열 배열. 문서마다 빈칸·최우선 후보를 한 줄로 주고 끝에 합계(후보 있음/없음·신뢰도 분포)를 낸다. 최대 20건(max_docs)"
          },
          "ep": {
            "type": "string",
            "default": "",
            "description": "편 번호 또는 폴더 이름 (예: \"145\", \"EP.145\") — id 없이 그 편에서 □가 있는 문서를 요약"
          },
          "text": {
            "type": "string",
            "default": "",
            "description": "임의 텍스트 — □(빈칸)를 넣은 고문서 한문 한두 줄(최대 2,000자). id·ids·ep 없이 이것만 주면 코퍼스 748건과 대조해 즉시 추론한다"
          },
          "doc_type": {
            "type": "string",
            "default": "",
            "description": "text의 문서 유형(선택) — 예: 간찰, 전령, 차첩, 소지. 규칙의 유형 정합(types)에 쓴다"
          },
          "partial_clue": {
            "type": "string",
            "default": "",
            "description": "잔획·부수 단서(선택) — 보이는 부수·변방(氵 亻 訁 辶 日 木 心 艹 金 手 口 女 王 山 石 禾 竹 …)이나 이름(삼수변·사람인변·책받침·날일·나무목·초두머리), 총획(예: 10획). 맞는 후보를 앞에 놓고, 맞는 후보가 없으면 끼워 맞추지 않고 단서 불일치를 알린다"
          },
          "field": {
            "type": [
              "string",
              "number"
            ],
            "default": "original",
            "description": "original=판독 전 원문(기본) · read=판독문 · all=둘 다"
          },
          "max_candidates": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 후보 수 (1~5, 기본 3)"
          },
          "max_docs": {
            "type": [
              "number",
              "string"
            ],
            "description": "ids 일괄 조회에서 한 번에 볼 문서 수 (1~20, 기본 12)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_lacuna",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_stats",
      "description": "「고문서 한 장」 데이터셋의 규모와 분포 — 편·문서·소장처·연대 범위·판독 한자·인용·인물 수, 문서 유형·세기·소장처 종류·지역 분포, 검토 진행 상황. 데이터의 지문(SHA-256)도 함께 준다.",
      "inputSchema": {
        "$schema": "http://json-schema.org/draft-07/schema#",
        "type": "object",
        "properties": {}
      },
      "annotations": {
        "title": "curation_stats",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "health",
      "description": "이 서버의 상태 — 버전 · 제공 도구 목록 · 데이터셋 지문과 규모. 언제나 같은 값을 돌려준다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "probe": {
            "type": "boolean",
            "default": false,
            "description": "true면 archive.aks.ac.kr에 실제로 한 번 접속해 결과를 덧붙인다(값이 매번 달라짐)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "health",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_skill",
      "description": "과업별 표준 실행 스킬(플레이북) 12종을 보여 준다 — 입력 · 도구 체인(순서와 인자) · 출력 규격 · 금지 사항 · 자기 점검. 스킬: doc-read · lacuna-restore · exhibit-plan · lesson-plan · rights-check · cross-check · docent_script · academic_citation · bilingual_edition · quiz_worksheet · rights_clearance_letter · timeline_chronology. skill을 비우면 목록, skill을 주면 그 스킬의 전문.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "skill": {
            "type": "string",
            "default": "",
            "description": "스킬 id (doc-read · lacuna-restore · exhibit-plan · lesson-plan · rights-check · cross-check · docent_script · academic_citation · bilingual_edition · quiz_worksheet · rights_clearance_letter · timeline_chronology) — 비우면 전체 목록"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_skill",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_script",
      "description": "결정론 스크립트 8종을 직접 실행한다. normalize(한자·훈음 정규화) · score(빈칸 후보를 근거 채널 8개로 교차 채점) · cite(인용 5요소 형식 + 원문 대조) · provenance(출처·참고문헌·IIIF·RIS) · era_calendar_convert(연호·간지 ↔ 서기) · entity_alias_normalize(인명·관직·지명 이칭 정규화) · multi_doc_cross_check(문서 2~6건 연도·인물·소장처·인용 교차) · export_bundle_check(마크다운·JSON·HTML 내보내기 무결성·한글/영문 혼재).",
      "inputSchema": {
        "type": "object",
        "properties": {
          "name": {
            "type": "string",
            "description": "스크립트 이름 (normalize · score · cite · provenance · era_calendar_convert · entity_alias_normalize · multi_doc_cross_check · export_bundle_check)"
          },
          "id": {
            "type": "string",
            "default": "",
            "description": "문서 ID (예: \"EP.145#1\") — text와 함께 쓰지 않는다"
          },
          "text": {
            "type": "string",
            "default": "",
            "description": "임의 한문(□ 포함 가능, 2,000자 이하) — normalize·score에서 문서 없이 실행"
          },
          "doc_type": {
            "type": "string",
            "default": "",
            "description": "text의 문서 유형(선택) — 예: 간찰, 전령, 차첩"
          },
          "quotes": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ],
            "default": "",
            "description": "cite에서 대조할 인용문 — 문자열 배열 또는 줄바꿈으로 구분"
          },
          "field": {
            "type": "string",
            "default": "",
            "description": "normalize에서 훈음 표기로 읽어 볼 값 (예: \"날 일\", \"날(일)\", \"日(날 일)\")"
          },
          "ids": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ],
            "default": "",
            "description": "multi_doc_cross_check에서 교차할 문서 ID 2~6건 (쉼표 또는 배열)"
          },
          "value": {
            "type": "string",
            "default": "",
            "description": "era_calendar_convert에 넣을 표기 (예: \"康熙四十四年\", \"乙酉\", \"1705\")"
          },
          "near": {
            "type": [
              "number",
              "string"
            ],
            "description": "era_calendar_convert에서 간지를 좁힐 기준 연도 (예: 1700)"
          },
          "format": {
            "type": "string",
            "default": "",
            "description": "export_bundle_check에서 검사할 형식(json · html · markdown) — 비우면 자동 판별"
          }
        },
        "required": [
          "name"
        ],
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_script",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    },
    {
      "name": "curation_harness",
      "description": "전 기능 오케스트레이터 — 한 번의 호출로 8단계(계획 · 탐색 · 전문 · 빈칸 · 스크립트 · 근거 · 게이트 · 고지)를 강제 실행한다. 탐색(검색·편·연표·통계·유형·인물) · 전문(판독·번역·해제·검토 상태) · 빈칸(□ 후보·근거·신뢰도) · 스크립트(교차 채점·정규화·인용·출처) · 근거 게이트(후보·인용 원문 대조) · 환각 게이트(보고서 한자가 데이터셋 안인지) · 안전 게이트(64자리 16진·입력 반사·민감 패턴 0건) · 미검토 고지. 도구 13종 커버리지를 표로 남겨 빠진 기능이 없음을 보이고, 하나라도 빠지면 판정이 '미완주'가 된다.",
      "inputSchema": {
        "type": "object",
        "properties": {
          "task": {
            "type": "string",
            "default": "",
            "description": "사용자의 요청 한 줄(선택) — 보고서 머리에 안전하게 정리해 싣는다"
          },
          "doc": {
            "type": "string",
            "default": "",
            "description": "문서 ID (예: \"EP.145#1\") 또는 자료ID"
          },
          "query": {
            "type": "string",
            "default": "",
            "description": "문서를 모를 때 찾을 낱말"
          },
          "ep": {
            "type": "string",
            "default": "",
            "description": "편 번호 (예: \"145\") — 그 편에서 문서를 골라 시작"
          },
          "text": {
            "type": "string",
            "default": "",
            "description": "임의 한문(□ 포함, 2,000자 이하) — 문서 없이 코퍼스 대조"
          },
          "skill": {
            "type": "string",
            "default": "",
            "description": "스킬 id (doc-read · lacuna-restore · exhibit-plan · lesson-plan · rights-check · cross-check · docent_script · academic_citation · bilingual_edition · quiz_worksheet · rights_clearance_letter · timeline_chronology) — 비우면 대상에서 추론"
          },
          "mode": {
            "type": "string",
            "enum": [
              "single",
              "batch_synthesis",
              "exhibition_pack"
            ],
            "default": "single",
            "description": "single=문서 한 건 · batch_synthesis=여러 문서를 엮어 종합 · exhibition_pack=전시 패키지(구성안·도슨트·연표·권리·내보내기 검사)"
          },
          "docs": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "array",
                "items": {
                  "type": "string"
                }
              }
            ],
            "default": "",
            "description": "다건 모드에서 엮을 문서 ID 2~8건 (쉼표 또는 배열)"
          },
          "max_docs": {
            "type": [
              "number",
              "string"
            ],
            "description": "다건 모드 문서 상한 (1~12, 기본 6)"
          },
          "timing": {
            "type": "boolean",
            "default": false,
            "description": "true면 단계별 소요시간을 붙인다(시각 값 — 실행마다 달라짐). 기본은 끔(결정성 유지)"
          },
          "stage": {
            "type": "string",
            "default": "",
            "description": "한 단계만 보기: plan·resolve·read·lacuna·scripts·evidence·gate·notice · 비우면 전 단계"
          },
          "remote": {
            "type": "boolean",
            "default": false,
            "description": "true면 aks_*(한국고문서자료관) 원본 목록을 실제 조회 — 값이 매번 달라지고 느려진다"
          },
          "max_slots": {
            "type": [
              "number",
              "string"
            ],
            "description": "보여 줄 빈칸 자리 수 (1~12, 기본 4)"
          },
          "max_candidates": {
            "type": [
              "number",
              "string"
            ],
            "description": "자리마다 보여 줄 후보 수 (1~3, 기본 2)"
          }
        },
        "additionalProperties": false,
        "$schema": "http://json-schema.org/draft-07/schema#"
      },
      "annotations": {
        "title": "curation_harness",
        "readOnlyHint": true,
        "destructiveHint": false,
        "idempotentHint": true,
        "openWorldHint": false
      },
      "execution": {
        "taskSupport": "forbidden"
      }
    }
  ]
};
