#!/usr/bin/env python3
"""50만 원 투입 실증 — 사이트·리포트에 실을 데이터로 접는다.

입력  out/rounds.jsonl(3라운드) · out/doc_review.jsonl(문서 3중 대조) · out/coverage.json · out/gate.json
출력  presentation/data/lacuna_rounds_500k.json
      presentation/data/doc_review_500k.json
"""
import json
import re
import statistics

BASE = "/workspace/bma500k"
AT = f"{BASE}/at"
VERDICTS = ("채택", "유보", "미해결")


def verdicts_of(text):
    """표의 '판정' 칸에서 자리별 판정을 센다."""
    tally = {v: 0 for v in VERDICTS}
    rows = 0
    for line in text.splitlines():
        if not line.strip().startswith("|"):
            continue
        cells = [c.strip().strip("*").strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 2 or set("".join(cells)) <= set("-: "):
            continue
        # (a) 두 칸 표 — '| ③ 판정 | **유보**. … |'
        if len(cells) == 2 and "판정" in cells[0]:
            for v in VERDICTS:
                if cells[1].startswith(v):
                    tally[v] += 1
                    rows += 1
                    break
            continue
        # (b) 여러 칸 표 — '③ 판정' 다음 칸이 판정
        for i, c in enumerate(cells[:-1]):
            if c.startswith("③") and "판정" in c:
                nxt = cells[i + 1]
                for v in VERDICTS:
                    if nxt.startswith(v):
                        tally[v] += 1
                        rows += 1
                        break
                break
        else:
            # (c) 판정 머리글이 없는 표 — 칸이 판정어로 시작하면 그 칸을 센다
            for c in cells[2:]:
                hit = next((v for v in VERDICTS if c.startswith(v)), None)
                if hit:
                    tally[hit] += 1
                    rows += 1
                    break
    if rows == 0:
        # 결론 문장 — '판정' 가까운 곳의 판정어를 먼저 본다
        m = re.search(r"판정[^\n]{0,60}?(채택|유보|미해결)", text)
        if not m:
            m = re.search(r"(채택|유보|미해결)", text)
        if m:
            tally[m.group(1)] += 1
            rows += 1
    return tally, rows


def confidence_pairs(text):
    """'0.75' 처럼 조정 신뢰도로 제시된 값과 엔진 값을 뽑는다(가능할 때만)."""
    adj = [float(x) for x in re.findall(r"조정 신뢰도[^0-9]{0,12}(0?\.\d+)", text)]
    eng = [float(x) for x in re.findall(r"엔진[^0-9]{0,12}(0?\.\d+)", text)]
    return adj, eng


def main():
    deep = json.load(open(f"{AT}/presentation/data/opus55_lacuna_deep.json", encoding="utf-8"))["documents"]
    gate = json.load(open(f"{BASE}/out/gate.json", encoding="utf-8"))
    cov = json.load(open(f"{BASE}/out/coverage.json", encoding="utf-8"))
    gate_by = {r["key"]: r for r in gate["rows"]}

    recs = {}
    for line in open(f"{BASE}/out/rounds.jsonl", encoding="utf-8"):
        r = json.loads(line)
        if any(x.get("error") for x in r["rounds"]):
            continue
        recs[r["key"]] = r

    docs = []
    totals = {v: 0 for v in VERDICTS}
    adj_all, eng_all = [], []
    calls = 0
    for key, r in sorted(recs.items()):
        rounds = {x["round"]: x for x in r["rounds"]}
        r1t = (rounds.get("R1") or {}).get("text", "")
        r2t = (rounds.get("R2") or {}).get("text", "")
        r3t = (rounds.get("R3") or {}).get("text", "")
        tally, rows = verdicts_of(r3t)
        for v in VERDICTS:
            totals[v] += tally[v]
        adj, eng = confidence_pairs(r3t)
        adj_all += adj
        eng_all += eng
        tools = {k: [t["name"] for t in (rounds.get(k) or {}).get("tools", [])] for k in ("R1", "R2", "R3")}
        calls += sum(1 for k in ("R1", "R2", "R3") if k in rounds)
        prior = deep.get(key) or {}
        docs.append({
            "key": key, "title": prior.get("title", ""), "type": prior.get("type", ""),
            "year": prior.get("year", ""), "ep": prior.get("ep", ""),
            "prior_positions": len(prior.get("runs") or []),
            "verdicts": tally, "judged_slots": rows,
            "pass": gate_by.get(key, {}).get("pass", False),
            "gate": gate_by.get(key, {}).get("gate", {}),
            "tools": tools,
            "tool_calls": sum(len(v) for v in tools.values()),
            "seconds": round(sum((rounds.get(k) or {}).get("seconds", 0) for k in ("R1", "R2", "R3")), 1),
            "r1": r1t, "r3": r3t,
            "r2_head": r2t[:1200],
        })

    # 엔진 신뢰도 → 3라운드 조정 신뢰도 (짝이 맞는 값만)
    conf = None
    if adj_all:
        conf = {
            "adjusted_mean": round(statistics.mean(adj_all), 3),
            "adjusted_median": round(statistics.median(adj_all), 3),
            "adjusted_n": len(adj_all),
            "engine_values_cited_mean": round(statistics.mean(eng_all), 3) if eng_all else None,
            "engine_values_cited_n": len(eng_all),
        }

    tool_hist = gate.get("tool_calls", {})
    out = {
        "schema": "archive-tools/harness-rounds/1.0",
        "generated_at": "2026-12-10T23:30:00+09:00",
        "title": "고난도 빈칸 3라운드 교차검증 — 50만 원 투입 실증",
        "agent": "archive-tools-20bd21.agent.be-myagent.ai (Agent v1.2 · 플랫폼 내 MCP v1.2.0)",
        "method": {
            "R1": "후보 제시 — curation_item 원문·판독·해제 + curation_lacuna 자리별 후보",
            "R2": "역사·문맥 반론 — 같은 편·인물·시대·정형 용례로 기각 근거와 대안",
            "R3": "최종 합의 — 엔진 후보 재확인 + 자리별 채택/유보/미해결과 조정 신뢰도",
        },
        "totals": {
            "documents": len(docs), "agent_calls": calls,
            "tool_calls_in_agent": gate.get("total_tool_calls", sum(d["tool_calls"] for d in docs)),
            "judged_slots": sum(d["judged_slots"] for d in docs),
            "verdicts": totals,
            "gate_pass": gate.get("pass"), "gate_total": gate.get("docs"),
            "gate_rates": gate.get("rates"),
            "docs_citing_ids": gate.get("docs_citing_ids"),
            "coverage": {"ok": cov.get("ok"), "total": cov.get("total"), "listed": cov.get("tools_listed")},
        },
        "tools": tool_hist,
        "confidence": conf,
        "docs": docs,
    }
    json.dump(out, open(f"{AT}/presentation/data/lacuna_rounds_500k.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("rounds:", json.dumps(out["totals"], ensure_ascii=False))
    print("confidence:", conf)

    # ── 문서 3중 대조 ────────────────────────────────────────────────
    drows = {}
    for line in open(f"{BASE}/out/doc_review.jsonl", encoding="utf-8"):
        r = json.loads(line)
        if any(x.get("error") for x in r["rounds"]):
            continue
        drows[r["id"]] = r
    reviews = []
    clean = 0
    buckets = {"원문↔판독": 0, "판독↔번역": 0, "빠지거나 더": 0, "이미지 확인": 0}
    for k, r in sorted(drows.items()):
        t = r["rounds"][0].get("text", "")
        none = "어긋남 없음" in t and t.count("어긋남 없음") >= 2
        if none:
            clean += 1
        if re.search(r"원문[^\n]{0,30}(어긋|다르|불일치)", t):
            buckets["원문↔판독"] += 1
        if re.search(r"판독[^\n]{0,30}번역[^\n]{0,40}(어긋|빠|다르)", t) or "번역에" in t and "빠졌" in t:
            buckets["판독↔번역"] += 1
        if re.search(r"(빠지거나 더|빠진 글자|더 들어간)", t):
            buckets["빠지거나 더"] += 1
        if re.search(r"이미지[^\n]{0,20}확인", t):
            buckets["이미지 확인"] += 1
        reviews.append({"key": k, "clean": none,
                        "tools": [x["name"] for x in r["rounds"][0].get("tools", [])],
                        "text": t})
    dr = {
        "schema": "archive-tools/harness-doc-review/1.0",
        "generated_at": out["generated_at"],
        "agent": out["agent"],
        "totals": {"documents": len(reviews), "clean": clean, "with_findings": len(reviews) - clean,
                   "bucket_docs": buckets},
        "docs": reviews,
    }
    json.dump(dr, open(f"{AT}/presentation/data/doc_review_500k.json", "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print("doc-review:", json.dumps(dr["totals"], ensure_ascii=False))


if __name__ == "__main__":
    main()
