#!/usr/bin/env python3
"""검증 게이트 — 3라운드 기록이 '실증'으로 성립하는지 기계적으로 확인한다.

확인 항목
  G1 완주: 한 사료에 R1·R2·R3가 모두 있고 차단(guardrail)되지 않았다.
  G2 도구: R1·R3는 curation_lacuna를, R2는 근거 도구(편·인물·연표·인용·검색) 중 2종 이상을 실제 호출했다.
  G3 인용: 답변에 나온 문서ID(EP.xx#y)가 데이터셋에 실재한다.
  G4 판정: R3 답변에 채택/유보/미해결 판정이 드러난다.
결과: out/gate.json · 사료별 통과/실패와 집계
"""
import argparse
import json
import re

DATA = "/workspace/bma500k/at/mcp/data/curation.json"
EVIDENCE_TOOLS = {"curation_episode", "curation_people", "curation_timeline",
                  "curation_quotes", "curation_search", "curation_item", "doc_type"}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="inp", default="/workspace/bma500k/out/rounds.jsonl")
    ap.add_argument("--out", default="/workspace/bma500k/out/gate.json")
    args = ap.parse_args()

    d = json.load(open(DATA, encoding="utf-8"))
    valid = {f"{x['ep']}#{x['o']}" for x in d["docs"] if x.get("ep")}
    valid |= {f"{x['slug']}#{x['o']}" for x in d["docs"] if not x.get("ep")}

    rows = []
    for line in open(args.inp, encoding="utf-8"):
        rec = json.loads(line)
        rounds = {r["round"]: r for r in rec.get("rounds", [])}
        tools = {k: [t["name"] for t in v.get("tools", [])] for k, v in rounds.items()}
        text3 = (rounds.get("R3") or {}).get("text", "")
        ids = set(re.findall(r"[A-Z][A-Za-z0-9.\-]*#\d{1,2}", text3))
        g = {
            "G1": all(k in rounds for k in ("R1", "R2", "R3")) and not any(r.get("blocked") for r in rounds.values()),
            "G2": ("curation_lacuna" in tools.get("R1", []))
                  and len(EVIDENCE_TOOLS & set(tools.get("R2", []))) >= 2
                  and ("curation_lacuna" in tools.get("R3", [])),
            "G3": ids.issubset(valid),   # 지어낸 문서ID가 없다(인용이 없으면 위반은 아님 — 인용률은 따로 센다)
            "G4": any(w in text3 for w in ("채택", "유보", "미해결")),
        }
        rows.append({"key": rec["key"], "gate": g, "pass": all(g.values()),
                     "verdicts": {w: len(re.findall(w, text3)) for w in ("채택", "유보", "미해결")},
                     "ids_cited": len(ids),
                     "tools": {"R1": tools.get("R1", []), "R2": tools.get("R2", []), "R3": tools.get("R3", [])}})

    passed = sum(1 for r in rows if r["pass"])
    tool_count: dict[str, int] = {}
    for r in rows:
        for lst in r["tools"].values():
            for t in lst:
                tool_count[t] = tool_count.get(t, 0) + 1
    out = {"docs": len(rows), "pass": passed, "fail": len(rows) - passed,
           "rates": {k: sum(1 for r in rows if r["gate"][k]) for k in ("G1", "G2", "G3", "G4")},
           "docs_citing_ids": sum(1 for r in rows if r.get("ids_cited")),
           "tool_calls": dict(sorted(tool_count.items(), key=lambda x: -x[1])),
           "total_tool_calls": sum(tool_count.values()), "rows": rows}
    json.dump(out, open(args.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ("docs", "pass", "fail", "rates", "docs_citing_ids", "total_tool_calls")}, ensure_ascii=False))
    print(json.dumps(out["tool_calls"], ensure_ascii=False))
    return 0 if passed == len(rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
