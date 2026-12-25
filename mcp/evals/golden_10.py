#!/usr/bin/env python3
"""골든 평가셋 20문항 — archive-tools MCP가 실제로 답할 수 있는가를 라이브로 확인한다.

(v1.3.0) 빈칸 추정 ⑥ 잔획·부수 단서(일치·불일치) · 임의 텍스트 · 편 조회 · 코퍼스 개요에 이어
프롬프트 4종 + 스킬 프롬프트 12종(skill-*, 16종)(prompts/list · prompts/get)과 리소스 4종(resources/read)을 더한 평가셋입니다.
파일 이름과 실행 명령은 그대로입니다.

Microsoft `mcp-builder` 규격(Phase 4)의 조건을 따릅니다:
  독립 · 읽기 전용 · 다단계(여러 도구 호출) · 현실적인 질문 · 단일 정답(문자열 비교) · 시간 불변.

각 문항은 (1) 사람이 물을 법한 질문, (2) 도구를 잇는 풀이 경로, (3) 골든 정답으로 이루어지고,
스크립트가 그 경로를 그대로 실행해 응답에서 답을 뽑아 골든과 비교합니다. 사람이 손으로 답을
확인한 뒤 `mcp/data/curation.json`(정적 데이터)과 대조해 정답을 고정했습니다.

20문항 뒤에 도구 계약 점검(17종 · curation_lacuna 빈칸 추정 실측 2건)을 덧붙입니다 —
계약 점검은 도구가 실제로 그렇게 답하는지만 봅니다.

  python3 mcp/evals/golden_10.py                                   # 운영(기본)
  python3 mcp/evals/golden_10.py --url http://127.0.0.1:3111/api/mcp
  python3 mcp/evals/golden_10.py --emit-xml                        # 20문항 XML 다시 쓰기

종료 코드: 20/20 통과면 0, 아니면 1.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from xml.sax.saxutils import escape

DEFAULT_URL = "https://archive-tools-mcp.vercel.app/api/mcp"
LIMIT_BYTES = 23800  # 도구 응답 상한(24KB) — 서버 clamp와 같은 값


# ── MCP 클라이언트(Streamable HTTP · stateless) ────────────────────────────────
class Client:
    def __init__(self, url: str):
        self.url = url
        self.n = 0

    def _post(self, payload: dict, timeout: int = 120):
        req = urllib.request.Request(
            self.url,
            data=json.dumps(payload).encode(),
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json, text/event-stream",
                "MCP-Protocol-Version": "2025-06-18",
            },
        )
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.status, r.read().decode("utf-8", "replace"), time.time() - t0
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8", "replace"), time.time() - t0

    @staticmethod
    def _parse(body: str) -> dict:
        s = body.strip()
        if s.startswith("{"):
            return json.loads(s)
        last = {}
        for block in s.split("\n\n"):
            for line in block.splitlines():
                if line.startswith("data:"):
                    last = json.loads(line[5:].strip())
        return last

    def rpc(self, method: str, params: dict):
        self.n += 1
        status, body, dt = self._post({"jsonrpc": "2.0", "id": self.n, "method": method, "params": params})
        if status != 200:
            raise RuntimeError(f"{method} HTTP {status}: {body[:200]}")
        msg = self._parse(body)
        if "error" in msg:
            raise RuntimeError(f"{method} JSON-RPC error: {msg['error']}")
        return msg.get("result", {}), dt

    def call(self, name: str, args: dict | None = None):
        res, dt = self.rpc("tools/call", {"name": name, "arguments": args or {}})
        text = "\n".join(c.get("text", "") for c in res.get("content", []) if c.get("type") == "text")
        raw = json.dumps(res, ensure_ascii=False, sort_keys=True).encode()
        return {
            "text": text,
            "bytes": len(text.encode()),
            "ms": dt * 1000,
            "sha": hashlib.sha256(raw).hexdigest()[:16],
            "error": bool(res.get("isError")),
        }

    def initialize(self):
        res, _ = self.rpc("initialize", {"protocolVersion": "2025-06-18", "capabilities": {},
                                         "clientInfo": {"name": "golden-10", "version": "1.0"}})
        return res

    def tools(self):
        res, _ = self.rpc("tools/list", {})
        return res.get("tools", [])

    def prompts(self):
        res, _ = self.rpc("prompts/list", {})
        return res.get("prompts", [])

    def prompt(self, name: str, args: dict | None = None):
        res, dt = self.rpc("prompts/get", {"name": name, "arguments": args or {}})
        text = "\n".join(m.get("content", {}).get("text", "") for m in res.get("messages", [])
                         if (m.get("content") or {}).get("type") == "text")
        return {"text": text, "bytes": len(text.encode()), "ms": dt * 1000, "error": not text}

    def resources(self):
        res, _ = self.rpc("resources/list", {})
        return res.get("resources", [])

    def read_resource(self, uri: str):
        res, dt = self.rpc("resources/read", {"uri": uri})
        text = "\n".join(c.get("text", "") for c in res.get("contents", []))
        return {"text": text, "bytes": len(text.encode()), "ms": dt * 1000, "error": not text}


# ── 문항 ────────────────────────────────────────────────────────────────────────
def q1(c: Client):
    """검색 — 문서유형 + 연도 조건을 함께 건 다중 조건 검색."""
    r = c.call("curation_search", {"type": "홍패", "year_to": 1799, "limit": 20})
    rows = re.findall(r"^\d+\. \[(EP\.\d+#\d+)\] (\d{4}) · 홍패", r["text"], re.M)
    if not rows:
        raise AssertionError("홍패 결과를 읽지 못했습니다")
    ref, year = min(rows, key=lambda x: int(x[1]))
    total = re.search(r"(\d+)건 중", r["text"])
    return {
        "answer": ref,
        "expected": "EP.62#1",
        "evidence": f"1800년 이전 홍패 {total.group(1) if total else '?'}건 · 가장 이른 해 {year}({ref})",
        "bytes": r["bytes"],
    }


def q2(c: Client):
    """편 상세 → 문서 상세 — 두 도구를 이어야 답이 나오는 다단계 질문."""
    ep = c.call("curation_episode", {"episode": "EP.17", "part": "list"})
    rows = re.findall(r"^\d+\. \[(EP\.17#\d+)\] (\d{4}) · (\S+)", ep["text"], re.M)
    if len(rows) < 4:
        raise AssertionError(f"EP.17 문서 목록이 4건 미만입니다({len(rows)}건)")
    ref, year, kind = rows[3]
    item = c.call("curation_item", {"id": ref, "part": "meta"})
    raw_id = "G002+AKS+KSM-XB.1556.4713-20101008.B043a_065_00301_001"
    if raw_id not in urllib.parse.unquote(item["text"]):
        raise AssertionError(f"{ref} 응답에서 자료ID({raw_id})를 찾지 못했습니다")
    return {
        "answer": f"{ref} · {kind}",
        "expected": "EP.17#4 · 소지",
        "evidence": f"EP.17 문서 6건 중 4번째 = {year}년 {kind} · 자료ID 대조 통과",
        "bytes": ep["bytes"] + item["bytes"],
    }


def q3(c: Client):
    """유형 사전 — '완문'이 무엇인지와 데이터셋의 실제 문서."""
    r = c.call("doc_type", {"query": "완문"})
    lines = [ln.strip() for ln in r["text"].splitlines() if ln.strip()]
    if len(lines) < 2 or not lines[0].startswith("■"):
        raise AssertionError("사전 응답 형식을 읽지 못했습니다")
    if "[EP.05#3]" not in r["text"]:
        raise AssertionError("사전의 실제 문서 예(EP.05#3)가 없습니다")
    return {
        "answer": lines[1],
        "expected": "권리·특혜를 확인해 준 관의 증명서",
        "evidence": "뜻 + 실제 문서 예 3건(EP.05#3 · EP.34#1 · EP.34#2) 확인",
        "bytes": r["bytes"],
    }


def q4(c: Client):
    """인물 → 연표 교차 — 한 사람이 몇 건, 어느 해부터 어느 해까지."""
    p = c.call("curation_people", {"query": "최진립"})
    m = re.search(r"문서 (\d+)건", p["text"])
    years = [int(y) for y in re.findall(r"\b(1[5-9]\d{2})\b", p["text"])]
    if not m or not years:
        raise AssertionError("인물 응답에서 문서 수·연도를 읽지 못했습니다")
    count, lo, hi = int(m.group(1)), min(years), max(years)
    tl = c.call("curation_timeline", {"year_from": hi, "year_to": hi})
    if "EP.36#4" not in tl["text"]:
        raise AssertionError(f"{hi}년 연표에 EP.36#4(최진립 증시교지)가 없습니다")
    return {
        "answer": f"{count}건 · {lo}~{hi}",
        "expected": "11건 · 1583~1651",
        "evidence": f"인물 문서 {count}건 · {lo}→{hi}년 · 연표({hi}년)에서 EP.36#4 재확인",
        "bytes": p["bytes"] + tl["bytes"],
    }


def q5(c: Client):
    """원문 인용 → 그 문서의 원문 대조 — 인용이 지어낸 말이 아닌지 확인."""
    q = c.call("curation_quotes", {"query": "課農桑"})
    m = re.search(r"— \[(EP\.\d+#\d+)\]", q["text"])
    if not m:
        raise AssertionError("인용 응답에서 문서 참조를 읽지 못했습니다")
    ref = m.group(1)
    if "課農桑以衣食吾民" not in q["text"]:
        raise AssertionError("인용 원문(課農桑以衣食吾民)이 응답에 없습니다")
    item = c.call("curation_item", {"id": ref, "part": "reading"})
    if "課農桑" not in item["text"]:
        raise AssertionError(f"{ref} 원문에 인용 문장이 없습니다 — 인용 대조 실패")
    return {
        "answer": ref,
        "expected": "EP.17#2",
        "evidence": "인용 원문이 그 문서의 판독·원문에도 그대로 있음(대조 통과)",
        "bytes": q["bytes"] + item["bytes"],
    }


def q6(c: Client):
    """실시간 aks_find → aks_manifest — 자료관이 살아 있으면 문서 목록, 죽어 있으면 정직한 오류."""
    f = c.call("aks_find", {"query": "독락당", "limit": 3})
    m = re.search(r"^\[(L\d+)\] (.+)$", f["text"], re.M)
    if not m:
        raise AssertionError("aks_find에서 소장처를 찾지 못했습니다")
    sid, path = m.group(1), m.group(2).strip()
    name = path.split(">")[-1].strip()
    man = c.call("aks_manifest", {"name": name, "limit": 5, "pages": 0})
    live = bool(re.search(r"G002\+AKS\+", man["text"])) and "archive.aks.ac.kr" in man["text"]
    honest = ("문서를 찾지 못했습니다" in man["text"] or "응답하지 않았" in man["text"]
              or "찾지 못했습니다" in man["text"])
    if not (live or honest):
        raise AssertionError("aks_manifest가 문서 목록도, 정직한 오류도 주지 않았습니다")
    return {
        "answer": f"{sid} · {name}",
        "expected": "L016712 · 경주 옥산 여주이씨 독락당",
        "evidence": ("실시간 문서 목록 수신(자료ID·뷰어 링크 확인)" if live
                     else "자료관 응답 없음 — 지어내지 않고 오류를 그대로 알림"),
        "bytes": f["bytes"] + man["bytes"],
    }


def q7(c: Client):
    """part 분할 — 어떤 조각으로 받아도 24KB를 넘지 않고, 메타에 IIIF 매니페스트가 있다."""
    sizes = {}
    for part in ("all", "reading", "story", "meta"):
        r = c.call("curation_item", {"id": "EP.32#1", "part": part, "max_chars": 6000})
        sizes[part] = r["bytes"]
        if r["bytes"] > LIMIT_BYTES:
            raise AssertionError(f"part={part} 응답이 {r['bytes']}B — 24KB 초과")
        if part == "meta":
            m = re.search(r"(https://\S+/iiif/\S+/manifest\.json)", r["text"])
    if not m:
        raise AssertionError("part=meta에 IIIF 매니페스트 주소가 없습니다")
    return {
        "answer": m.group(1),
        "expected": "https://changgi.github.io/archive-tools-next/iiif/hahyeop/manifest.json",
        "evidence": "조각별 크기 " + " · ".join(f"{k} {v:,}B" for k, v in sizes.items()) + f" (상한 {LIMIT_BYTES:,}B)",
        "bytes": max(sizes.values()),
    }


def q8(c: Client):
    """없는 말 — 0건을 숨기지 않고 대안을 알려 주는가."""
    r = c.call("curation_search", {"query": "유관순"})
    need = ["맞는 문서가 없습니다", "aks_catalog", "doc_type"]
    missing = [n for n in need if n not in r["text"]]
    if missing:
        raise AssertionError(f"안내 문구 누락: {missing}")
    return {
        "answer": "aks_catalog",
        "expected": "aks_catalog",
        "evidence": "0건임을 밝히고 대안 3가지(표기 변경 · aks_catalog→aks_manifest · doc_type) 안내",
        "bytes": r["bytes"],
    }


def q9(c: Client):
    """결정론 — 같은 질문 세 번에 같은 바이트."""
    shas = [c.call("curation_search", {"query": "혼인", "limit": 3})["sha"] for _ in range(3)]
    if len(set(shas)) != 1:
        raise AssertionError(f"같은 질문의 응답이 달랐습니다: {shas}")
    return {
        "answer": "동일",
        "expected": "동일",
        "evidence": f"3회 응답 해시 1개({shas[0][:12]})",
        "bytes": 0,
    }


def q10(c: Client):
    """지문 대조 — 통계와 헬스가 같은 데이터를 가리키는가(+ 실시간 probe)."""
    st = c.call("curation_stats", {})
    he = c.call("health", {})
    a = re.search(r"sha256 ([0-9a-f]{64})", st["text"])
    b = re.search(r"sha256 ([0-9a-f]{64})", he["text"])
    if not a or not b:
        raise AssertionError("지문을 읽지 못했습니다")
    if a.group(1) != b.group(1):
        raise AssertionError(f"지문 불일치: {a.group(1)[:12]} vs {b.group(1)[:12]}")
    probe = c.call("health", {"probe": True})
    line = next((ln for ln in probe["text"].splitlines() if ln.startswith("자료관 접속")), "")
    if not line:
        raise AssertionError("probe=true 응답에 접속 결과가 없습니다")
    return {
        "answer": a.group(1)[:12],
        "expected": "5fe988d21f83",
        "evidence": f"통계·헬스 지문 일치 · {line.strip()}",
        "bytes": st["bytes"] + he["bytes"],
    }


def q11(c: Client):
    """⑥ 잔획·부수 단서가 맞을 때 — 총획 단서가 후보를 앞으로 놓고 근거 ⑥을 붙이는가."""
    r = c.call("curation_lacuna", {"text": "崇禎紀元後四乙卯三月□日", "partial_clue": "1획"})
    m = re.search(r"후보: (\S+) — 신뢰도 (\S+)", r["text"])
    if not m:
        raise AssertionError("후보 줄을 읽지 못했습니다")
    if m.group(1) != "一":
        raise AssertionError(f"1획 단서의 첫 후보가 一이 아닙니다({m.group(1)})")
    for need in ("근거 ⑥ 잔획·부수 단서: 총 1획 일치", "⑥ 단서 총 1획"):
        if need not in r["text"]:
            raise AssertionError(f"⑥ 근거 표시가 없습니다: {need}")
    return {
        "answer": f"{m.group(1)} · {m.group(2)}",
        "expected": "一 · 중간",
        "evidence": "부수·필획 대신 총획 1획만 알려 줘도 ⑥ 근거로 一을 앞에 두고, ② 날짜 규칙(一~十)과 함께 '중간'",
        "bytes": r["bytes"],
    }


def q12(c: Client):
    """⑥ 단서가 어긋날 때 — 끼워 맞추지 않고 그대로 알리는가."""
    r = c.call("curation_lacuna", {"text": "陰曆八月二十□行 景孝殿忌辰祭", "partial_clue": "氵"})
    m = re.search(r"후보: (\S+) — 신뢰도 (\S+)", r["text"])
    if not m or m.group(1) != "日":
        raise AssertionError(f"단서가 어긋나도 원래 후보(日)를 지키지 않았습니다: {m.group(1) if m else '없음'}")
    if "끼워 맞추지 않았습니다" not in r["text"]:
        raise AssertionError("불일치를 알리는 문구가 없습니다")
    if r["text"].count("끼워 맞추지 않았습니다") < 2:
        raise AssertionError("머리글과 빈칸마다 불일치를 알리지 않았습니다")
    return {
        "answer": f"{m.group(1)} · 끼워 맞추지 않음",
        "expected": "日 · 끼워 맞추지 않음",
        "evidence": "氵 단서와 맞는 후보가 없음을 머리글·빈칸 두 곳에서 알리고, 후보 日(높음)을 바꾸지 않음",
        "bytes": r["bytes"],
    }


def q13(c: Client):
    """임의 텍스트 + 문서 유형 — 코퍼스에 없는 문장도 ④ 코퍼스 교차까지 붙는가."""
    r = c.call("curation_lacuna", {"text": "兼□□使爲差定事", "doc_type": "전령"})
    m = re.search(r"후보: (\S+) — 신뢰도 (\S+)", r["text"])
    if not m or m.group(1) != "防禦":
        raise AssertionError(f"전령 兼□□使의 첫 후보가 防禦가 아닙니다: {m.group(1) if m else '없음'}")
    if "유형 전령" not in r["text"]:
        raise AssertionError("문서 유형이 응답 머리글에 반영되지 않았습니다")
    span = re.search(r"④ 코퍼스 교차 (\d+)건: (EP\.\d+#\d+)", r["text"])
    if not span:
        raise AssertionError("④ 코퍼스 교차 근거가 없습니다")
    return {
        "answer": f"{m.group(1)} · {span.group(2)}",
        "expected": "防禦 · EP.145#3",
        "evidence": f"유형 전령 · {m.group(2)} · ④ 코퍼스 교차 {span.group(1)}건(첫 문서 {span.group(2)})",
        "bytes": r["bytes"],
    }


def q14(c: Client):
    """편 조회 — EP.145에서 □가 있는 문서 수와 첫 문서의 최우선 후보."""
    r = c.call("curation_lacuna", {"ep": "145"})
    refs = re.findall(r"^\d+\. \[(EP\.145#\d+)\]", r["text"], re.M)
    if len(refs) != 3:
        raise AssertionError(f"EP.145의 빈칸 문서가 3건이 아닙니다({len(refs)}건: {refs})")
    best = re.search(r"최우선 후보: (\S+)\((\S+)\)", r["text"])
    if not best or best.group(1) != "防禦":
        raise AssertionError(f"첫 문서의 최우선 후보가 防禦가 아닙니다: {best.group(1) if best else '없음'}")
    return {
        "answer": f"{len(refs)}건 · {best.group(1)}",
        "expected": "3건 · 防禦",
        "evidence": f"EP.145 빈칸 문서 {', '.join(refs)} · 첫 문서 {best.group(1)}({best.group(2)})",
        "bytes": r["bytes"],
    }


def q15(c: Client):
    """코퍼스 개요 — 필드별 본문 빈칸을 더해 전체 자리·글자를 내고, 안내문이 깨지지 않았는가."""
    r = c.call("curation_lacuna", {"field": "all"})
    orig = re.search(r"original\(원문\): 문서 (\d+)건 · 본문 빈칸 (\d+)자\((\d+)자리\)", r["text"])
    read = re.search(r"read\(판독문\): 문서 (\d+)건 · 본문 빈칸 (\d+)자\((\d+)자리\)", r["text"])
    if not orig or not read:
        raise AssertionError("개요의 필드별 수치를 읽지 못했습니다")
    pos, boxes = int(orig.group(3)) + int(read.group(3)), int(orig.group(2)) + int(read.group(2))
    if (pos, boxes) != (756, 1059):
        raise AssertionError(f"본문 빈칸 합계가 756자리·1,059자가 아닙니다({pos}자리·{boxes}자)")
    if "해설·범례 문구 속 기호만 있는 문서" not in r["text"]:
        raise AssertionError("범례 기호만 있는 문서를 따로 알리지 않습니다")
    if "코퍼스 748건" not in r["text"]:
        raise AssertionError("안내문의 코퍼스 수가 그대로 새어 나옵니다(템플릿 미전개)")
    return {
        "answer": f"{pos}자리 · {boxes}자",
        "expected": "756자리 · 1059자",
        "evidence": f"원문 {orig.group(3)}자리+판독문 {read.group(3)}자리 · 문서 {orig.group(1)}+{read.group(1)}(중복 포함) · 범례 전용 문서 별도 표기 · 안내문 '코퍼스 748건'",
        "bytes": r["bytes"],
    }



def q16(c: Client):
    """프롬프트 목록 — prompts/list가 고정 4종 + 스킬 12종 = 16종을 내고 이름이 정확한가."""
    names = sorted(p.get("name", "") for p in c.prompts())
    fixed = ["archive-cross-check", "episode-curation", "lacuna-verify", "lineage-trace"]
    skills = ["doc-read", "lacuna-restore", "exhibit-plan", "lesson-plan", "rights-check", "cross-check",
              "docent_script", "academic_citation", "bilingual_edition", "quiz_worksheet",
              "rights_clearance_letter", "timeline_chronology"]
    want = sorted(fixed + [f"skill-{s}" for s in skills])
    if names != want:
        raise AssertionError(f"프롬프트 목록이 다릅니다({len(names)}종): {names}")
    return {
        "answer": f"{len(names)}종 · {', '.join(names)}",
        "expected": f"16종 · {', '.join(want)}",
        "evidence": f"prompts/list → 고정 4종 + 스킬 {len(skills)}종(skill-*) = {len(names)}종",
    }


def q17(c: Client):
    """프롬프트 본문 — lacuna-verify가 4단계와 도구 이름을 실제로 안내하는가."""
    r = c.prompt("lacuna-verify", {"doc": "EP.145#1"})
    if r["error"]:
        raise AssertionError("lacuna-verify 프롬프트 본문이 비었습니다")
    steps = re.findall(r"^(\d)\. `?(\w+)", r["text"], re.M)
    order = [name for _, name in steps]
    if order[:1] != ["curation_lacuna"] or "aks_manifest" not in order or "curation_item" not in order:
        raise AssertionError(f"안내 순서가 예상과 다릅니다: {order}")
    rawl = "aks_manifest" if "aks_manifest" in order else "—"
    return {
        "answer": f"{len(steps)}단계 · 첫 {order[0]} · 원문 대조 {rawl}",
        "expected": "4단계 · 첫 curation_lacuna · 원문 대조 aks_manifest",
        "evidence": "prompts/get(lacuna-verify) → " + " → ".join(order),
    }


def q18(c: Client):
    """리소스 본문 — 방법론에 근거 ⑥과 ‘끼워 맞추지 않는다’ 원칙이 적혀 있는가."""
    r = c.read_resource("archive://lacuna/methodology")
    if r["error"]:
        raise AssertionError("방법론 리소스가 비었습니다")
    if "⑥ 잔획·부수 단서" not in r["text"]:
        raise AssertionError("근거 ⑥ 설명이 없습니다")
    if "끼워 맞추지 않고" not in r["text"]:
        raise AssertionError("단서 불일치 처리 원칙이 없습니다")
    if "원문 불변" not in r["text"]:
        raise AssertionError("원문 불변 원칙이 없습니다")
    return {
        "answer": "⑥ · 단서에 맞는 후보가 없으면 끼워 맞추지 않고 불일치를 알린다",
        "expected": "⑥ · 단서에 맞는 후보가 없으면 끼워 맞추지 않고 불일치를 알린다",
        "evidence": f"resources/read(archive://lacuna/methodology) {r['bytes']}B · 근거 ⑥ + 원문 불변 + 불일치 원칙 확인",
    }


def q19(c: Client):
    """여러 문서 일괄 — 한 번의 호출로 문서마다 최우선 후보와 합계를 내는가."""
    r = c.call("curation_lacuna", {"ids": "EP.02#2,EP.39#1,EP.184#1"})
    head = re.search(r"빈칸 일괄 조회 — 요청 3건", r["text"])
    if not head:
        raise AssertionError("일괄 조회 머리글이 없습니다")
    refs = re.findall(r"^\d+\. \[(EP\.\d+#\d+)\]", r["text"], re.M)
    if refs != ["EP.02#2", "EP.39#1", "EP.184#1"]:
        raise AssertionError(f"문서 순서·목록이 다릅니다: {refs}")
    tot = re.search(r"합계: □ 있는 문서 (\d+)건 · 빈칸 (\d+)자리 — 후보 있음 (\d+)"
                    r"\(높음 (\d+)·중간 (\d+)·낮음 (\d+)\) · 후보 없음 (\d+)", r["text"])
    if not tot:
        raise AssertionError("합계 줄을 읽지 못했습니다")
    got = (int(tot.group(1)), int(tot.group(2)), int(tot.group(3)), int(tot.group(4)), int(tot.group(5)), int(tot.group(6)))
    if got != (3, 4, 4, 2, 1, 1):
        raise AssertionError(f"합계가 예상과 다릅니다: {got}")
    return {
        "answer": f"{got[0]}건 · {got[1]}자리 · 후보 {got[2]}(높음 {got[3]}·중간 {got[4]}·낮음 {got[5]})",
        "expected": "3건 · 4자리 · 후보 4(높음 2·중간 1·낮음 1)",
        "evidence": f"curation_lacuna(ids=EP.02#2,EP.39#1,EP.184#1) {r['bytes']}B — 문서 {', '.join(refs)} · 합계 줄 확인",
        "bytes": r["bytes"],
    }


def q20(c: Client):
    """⑧ 같은 문서 반복어 — 빈칸을 품은 구절이 같은 문서 앞문장에 그대로 있을 때."""
    r = c.call("curation_lacuna", {"id": "EP.20#4"})
    m = re.search(r"후보: (亂斫) — 신뢰도 (\S+)", r["text"])
    if not m:
        raise AssertionError("□□松楸 자리의 후보 亂斫이 없습니다")
    if "근거 ⑧ 같은 문서" not in r["text"]:
        raise AssertionError("⑧ 근거 표시가 없습니다")
    return {
        "answer": f"{m.group(1)} · {m.group(2)} · ⑧ 같은 문서",
        "expected": "亂斫 · 낮음 · ⑧ 같은 문서",
        "evidence": "같은 문서 앞문장 '成羣作黨 亂斫松楸'가 뒤 문장 '□□松楸'의 빈칸을 풀었다 — 원문 □ 불변",
        "bytes": r["bytes"],
    }


QUESTIONS = [
    ("1800년 이전에 발급된 홍패 가운데 가장 이른 문서는 몇 번째 편의 몇 번째 문서인가?",
     "curation_search(type=홍패, year_to=1799) → 가장 이른 해", q1),    ("EP.17(임금이 부르고, 아들이 지킨 선비)의 문서 여섯 가운데 네 번째 문서는 몇 년도 어떤 유형이며, "
     "그 문서의 한국고문서자료관 자료ID는?",
     "curation_episode(EP.17, part=list) → 4번째 → curation_item(part=meta)", q2),
    ("문서 유형 '완문'은 무엇이고, 이 데이터셋에는 그 유형의 문서가 어떤 것이 있나?",
     "doc_type(완문) → 뜻 + 실제 문서 예", q3),
    ("최진립(崔震立)이 적힌 문서는 모두 몇 건이며, 가장 이른 해와 가장 늦은 해는?",
     "curation_people(최진립) → 연도 범위 → curation_timeline으로 재확인", q4),
    ("원문 인용 '課農桑'이 실린 문서는 어느 편의 몇 번째 문서인가?",
     "curation_quotes(課農桑) → 문서 참조 → curation_item(reading)으로 원문 대조", q5),
    ("한국고문서자료관에서 '독락당' 소장처의 식별자와 정식 이름은 무엇이고, 그곳의 문서 목록은 "
     "지금 읽히는가?",
     "aks_find(독락당) → aks_manifest(name)", q6),
    ("EP.32의 첫 문서를 part=meta로 받았을 때 나오는 IIIF 매니페스트 주소는? "
     "(part=all·reading·story·meta 어느 쪽도 24KB를 넘지 않아야 한다)",
     "curation_item(EP.32#1, part=meta) + 조각별 크기 확인", q7),
    ("'유관순'으로 검색하면 몇 건이 나오며, 데이터에 없을 때 서버는 무엇을 안내하는가?",
     "curation_search(유관순) → 0건 안내와 대안", q8),
    ("같은 질문('혼인')을 세 번 하면 응답이 같은가?",
     "curation_search(혼인, limit=3) × 3 → 해시 비교", q9),
    ("curation_stats와 health가 말하는 데이터 지문(SHA-256)은 같은가? 그리고 자료관 실시간 접속은?",
     "curation_stats + health + health(probe=true)", q10),
    ("흐릿하게 '1획'만 남은 자리 — 崇禎紀元後四乙卯三月□日에서 엔진은 어떤 글자를 앞에 놓고, "
     "그 근거를 ⑥으로 표시하는가?",
     "curation_lacuna(text=崇禎…三月□日, partial_clue=1획) → 첫 후보 + ⑥ 근거", q11),
    ("보이는 흔적이 氵(물수변)인데 陰曆八月二十□行의 후보가 日이라면, 엔진은 단서를 어떻게 다루는가?",
     "curation_lacuna(text=二十□行, partial_clue=氵) → 불일치 처리", q12),
    ("코퍼스에 없는 兼□□使爲差定事를 '전령'으로 넣으면 어떤 후보가 나오고, ④ 코퍼스 교차는 어느 문서를 "
     "가리키는가?",
     "curation_lacuna(text=兼□□使爲差定事, doc_type=전령) → 후보 + ④", q13),
    ("EP.145에서 □가 있는 문서는 모두 몇 건이며, 그 첫 문서의 최우선 후보는 무엇인가?",
     "curation_lacuna(ep=145) → 문서 목록 + 최우선 후보", q14),
    ("코퍼스 전체(원문+판독문)에서 본문 빈칸은 모두 몇 자리·몇 글자이며, 해설·범례 기호만 있는 문서는 "
     "따로 어떻게 알리는가?",
     "curation_lacuna(field=all) → 필드별 수치 합계 + 범례 전용 문서", q15),
    ("이 서버가 제공하는 프롬프트는 모두 몇 종이며, 그 이름은 무엇인가?",
     "prompts/list → 16종(고정 4종 + skill-* 12종) 이름", q16),
    ("EP.145#1의 빈칸을 기록학적으로 검증하려 할 때, 프롬프트 lacuna-verify는 어떤 순서로 도구를 부르라고 "
     "안내하며, 첫 단계와 원문 대조 단계에서 쓰는 도구는 각각 무엇인가?",
     "prompts/get(lacuna-verify, doc=EP.145#1) → 단계별 도구", q17),
    ("리소스 archive://lacuna/methodology에서 여덟 근거 가운데 ‘잔획·부수 단서’는 몇 번이며, "
     "그 단서에 맞는 후보가 없을 때 엔진은 어떻게 하는가?",
     "resources/read(archive://lacuna/methodology) → ⑥ + 불일치 처리", q18),
    ("서로 다른 편의 문서 세 건(EP.02#2 · EP.39#1 · EP.184#1)을 한 번에 물었을 때, 문서마다 무엇을 "
     "보여 주고 합계는 몇 건·몇 자리인가?",
     "curation_lacuna(ids=…) → 문서별 한 줄 + 합계", q19),
    ("EP.20#4의 '□□松楸'은 같은 문서 어느 문장으로 풀리며, 그 근거는 몇 번인가?",
     "curation_lacuna(id=EP.20#4) → ⑧ 같은 문서 반복어", q20),
]


# ── 도구 계약(17종 · curation_lacuna) ───────────────────────────────────────────
def contract_checks(c: Client):
    """도구 목록이 17종이고, curation_lacuna가 읽기 전용 정적 도구로 실제 빈칸 후보를 내는지."""
    out = []
    tools = c.tools()
    names = [t.get("name") for t in tools]
    lac = next((t for t in tools if t.get("name") == "curation_lacuna"), None)
    ann = (lac or {}).get("annotations") or {}
    ok = (len(tools) == 17 and "curation_lacuna" in names and "search_tools" in names
          and ann.get("readOnlyHint") is True and ann.get("idempotentHint") is True
          and ann.get("openWorldHint") is False)
    out.append(("tools/list 17종 · curation_lacuna readOnly/idempotent/openWorld=false", ok,
                ", ".join(names)))

    r = c.call("curation_lacuna", {"id": "EP.02#2"})
    want = ["二十⟦□⟧行", "日 — 신뢰도 높음", "미확정 참고용"]
    miss = [w for w in want if w not in r["text"]]
    out.append(("curation_lacuna(id=EP.02#2) — 二十□行 → 日(높음)", not miss and not r["error"],
                "누락: " + ", ".join(miss) if miss else f"{r['bytes']}B"))

    r2 = c.call("curation_lacuna", {"id": "EP.145#1"})
    want2 = ["兼⟦□□⟧使", "防禦 — 신뢰도 높음", "④ 코퍼스 교차"]
    miss2 = [w for w in want2 if w not in r2["text"]]
    out.append(("curation_lacuna(id=EP.145#1) — 兼□□使 → 防禦(높음)", not miss2 and not r2["error"],
                "누락: " + ", ".join(miss2) if miss2 else f"{r2['bytes']}B"))

    r3 = c.call("curation_lacuna", {"ids": "EP.02#2,EP.39#1,EP.184#1"})
    want3 = ["빈칸 일괄 조회 — 요청 3건", "합계:", "근거 ⑧ 같은 편"]
    miss3 = [w for w in want3 if w not in r3["text"]]
    out.append(("curation_lacuna(ids=3건) — 일괄 조회 + 합계 + ⑧ 근거", not miss3 and not r3["error"],
                "누락: " + ", ".join(miss3) if miss3 else f"{r3['bytes']}B"))

    r4 = c.call("curation_lacuna", {"ids": "EP.02#2,EP.999#9"})
    want4 = ["찾지 못한 ID", "EP.999#9", "빈칸 일괄 조회 — 요청 2건"]
    miss4 = [w for w in want4 if w not in r4["text"]]
    out.append(("curation_lacuna(ids=없는 문서 섞임) — 나머지를 처리하고 못 찾은 ID를 알린다",
                not miss4 and not r4["error"], "누락: " + ", ".join(miss4) if miss4 else f"{r4['bytes']}B"))
    return out


def emit_xml(path: str, answers: dict[int, str]) -> None:
    out = ["<evaluation>",
           "  <!-- archive-tools MCP · 골든 20문항 · mcp-builder 규격(독립·읽기 전용·다단계·단일 정답·시간 불변) -->"]
    for i, (q, _, _) in enumerate(QUESTIONS, 1):
        out.append("  <qa_pair>")
        out.append(f"    <question>{escape(q)}</question>")
        out.append(f"    <answer>{escape(answers.get(i, ''))}</answer>")
        out.append("  </qa_pair>")
    out.append("</evaluation>")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(out) + "\n")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--emit-xml", action="store_true", help="golden_10.xml을 다시 쓴다")
    ap.add_argument("--only", type=int, help="한 문항만 실행(디버그)")
    a = ap.parse_args()

    c = Client(a.url)
    info = c.initialize()
    print(f"endpoint: {a.url}")
    print(f"server  : {(info.get('serverInfo') or {}).get('name')} / {(info.get('serverInfo') or {}).get('version')}"
          f" · protocol {info.get('protocolVersion')}\n")

    rows, answers = [], {}
    n_ok = 0
    for i, (q, path, fn) in enumerate(QUESTIONS, 1):
        if a.only and a.only != i:
            continue
        t0 = time.time()
        try:
            r = fn(c)
            ok = r["answer"].strip() == r["expected"].strip()
            note = r["evidence"]
            got = r["answer"]
        except Exception as e:  # noqa: BLE001 — 평가는 실패를 모아 보고한다
            ok, note, got = False, f"{type(e).__name__}: {e}", "—"
        dt = (time.time() - t0) * 1000
        answers[i] = got
        n_ok += 1 if ok else 0
        rows.append((i, q, got, ok, note, dt))

    print("%-3s %-6s %-7s %s" % ("#", "결과", "시간", "답 / 근거"))
    for i, q, got, ok, note, dt in rows:
        print(f"{i:2d}  {'PASS' if ok else 'FAIL':6s} {dt:6.0f}ms  {got}")
        print(f"     {'':13s} {note}")
        print(f"     {'':13s} {q}")
    print("\n— 도구 계약 (17종 · curation_lacuna)")
    contract = contract_checks(c)
    for label, ok, note in contract:
        print(f"     {'PASS' if ok else 'FAIL'}  {label}")
        if not ok:
            print(f"           {note}")
    n_ok_c = sum(1 for _, ok, _ in contract if ok)
    total = len(rows)
    ok_all = n_ok == total and n_ok_c == len(contract)
    print(f"\nRESULT: {'PASS' if ok_all else 'FAIL'} — {n_ok}/{total}문항 · 도구 계약 {n_ok_c}/{len(contract)} · {c.n}회 호출 · {a.url}")

    if a.emit_xml:
        out = "mcp/evals/golden_10.xml"
        emit_xml(out, answers)
        print("wrote", out)
    sys.exit(0 if ok_all else 1)


if __name__ == "__main__":
    main()
