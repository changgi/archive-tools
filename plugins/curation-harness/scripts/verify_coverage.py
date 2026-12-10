#!/usr/bin/env python3
"""전 기능 커버리지 게이트 — MCP 16도구를 실제로 호출해 증거를 남긴다.

공개 MCP(13도구)를 직접 부른다(과금 없음). 플랫폼 내 MCP(v1.2.0)는 정적 10도구만 싣기 때문에,
`aks_*` 3종은 이 게이트에서만 확인된다. 결과: out/coverage.json
"""
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
from mcp_client import MCPClient  # noqa: E402

OUT = "/workspace/bma500k/out"

CASES = [
    ("health", {}),
    ("curation_stats", {}),
    ("curation_search", {"query": "차첩", "limit": 3}),
    ("curation_item", {"id": "EP.145#1", "part": "reading"}),
    ("curation_episode", {"episode": "EP.145"}),
    ("curation_people", {"query": "강세건"}),
    ("curation_timeline", {"from": 1700, "to": 1710, "limit": 3}),
    ("curation_quotes", {"query": "差定", "limit": 3}),
    ("doc_type", {"type": "차첩"}),
    ("curation_lacuna", {"id": "EP.145#1", "max_candidates": 3}),
    ("aks_catalog", {"q": "제주"}),
    ("aks_find", {"name": "경성당"}),
    ("aks_manifest", {"name": "경성당", "match": "관고"}),
    ("curation_skill", {"skill": "lacuna-restore"}),
    ("curation_script", {"name": "score", "id": "EP.145#1"}),
    ("curation_harness", {"doc": "EP.145#1", "skill": "lacuna-restore", "max_slots": 2}),
]


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    c = MCPClient()
    init = c.initialize()
    tools = [t["name"] for t in c.list_tools()]
    rows = []
    for name, args in CASES:
        t0 = time.time()
        rec = {"tool": name, "args": args, "listed": name in tools}
        try:
            text = c.call(name, args)
            rec.update({"ok": bool(text), "bytes": len(text.encode()), "sec": round(time.time() - t0, 2),
                        "head": text[:240].replace("\n", " ")})
        except Exception as e:  # noqa: BLE001
            rec.update({"ok": False, "error": f"{type(e).__name__}: {e}", "sec": round(time.time() - t0, 2)})
        rows.append(rec)
        print(f"{'OK ' if rec.get('ok') else 'FAIL'} {name:18s} {rec.get('bytes', 0):6d}B {rec.get('sec')}s", flush=True)
    ok = sum(1 for r in rows if r.get("ok"))
    out = {"at": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "endpoint": c.url,
           "listed_tools": tools, "tools_listed": len(tools), "cases": rows,
           "ok": ok, "total": len(rows), "server": (init.get("result") or {}).get("serverInfo", {})}
    json.dump(out, open(f"{OUT}/coverage.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"coverage {ok}/{len(rows)} · listed {len(tools)}")
    return 0 if ok == len(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
