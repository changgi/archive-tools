#!/usr/bin/env python3
"""범용 하네스 러너 — 단계(stage) 프롬프트를 가진 프로그램을 사료·편 단위로 돌린다.

프로그램
  doc-review    : 문서 1건 3중 대조(원문↔판독↔번역) + 인용 대조 — 1단계
  episode-check : 편 1개 큐레이션 검증 — 2단계(구성·문서 → 유형·통계 위치)
  deep          : 빈칸 고난도 사료 4~5라운드(재반론·검증) — rounds.py 결과 위에 이어서
  finalize      : 빈칸 최종 확정 + 전시·수업용 소개·질문·주의 — deep 결과 위에 이어서

실행 예
  python3 pipeline.py --program doc-review --tasks ../../tasks_docs.json --workers 8
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

sys.path.insert(0, os.path.dirname(__file__))
from rounds import Budget, call_agent, load_key  # noqa: E402

OUT = "/workspace/bma500k/out"

DOC_REVIEW = [("D1", """고문서 기록 조사 비서님, 「{key}」({title} · {type} · {year}) 문서의 판독을 3중 대조로 점검해 주세요.
curation_item 으로 part="all" 전문(원문·판독·번역·해제)을 읽고, curation_quotes 로 이 문서의 인용을 대조해
① 원문과 판독이 어긋난 글자 ② 판독과 번역이 어긋난 구절 ③ 빠지거나 더 들어간 글자 ④ 사람이 원문 이미지로 확인해야 할 곳
을 찾아 주세요. 없으면 "어긋남 없음"이라고 쓰고, 있는 것만 표로 8줄 안으로 답하세요. 원문 글자를 새로 지어내지 마세요.""")]

EPISODE_CHECK = [
    ("E1", """고문서 기록 조사 비서님, 전시 「{ep}」({title})의 큐레이션을 검증해 주세요.
curation_episode 로 기획 의도·구성·문서 목록을 확인하고, 대표 문서 2건을 curation_item 으로 읽어
① 편 설명이 사료와 어긋난 곳 ② 빠진 핵심 사실 ③ 교사·관람객에게 보강할 한 문장을 정리해 주세요. 8줄 안으로 답하세요."""),
    ("E2", """같은 편 「{ep}」의 위치를 유형·분포로 검증해 주세요.
doc_type 으로 이 편 문서들의 유형 정의를 확인하고 curation_stats 로 코퍼스 전체 분포와 비교해
① 이 편의 유형이 코퍼스에서 차지하는 위치 ② 희귀하거나 흔한 이유 ③ 편 설명에 넣으면 좋은 비교 수치를 정리해 주세요. 6줄 안으로 답하세요.
[1단계 답변]
{prev}"""),
]

DEEP = [
    ("R4", """3라운드 판정에 다시 반론을 붙여 주세요. 「{key}」의 유보·미해결 자리 가운데 판정이 뒤집힐 수 있는 것을 골라,
curation_quotes·curation_search·curation_timeline 으로 새 근거를 찾고 ① 뒤집힐 자리 ② 새 근거 ③ 그래도 남는 불확실성만 8줄 안으로 답하세요.
[3라운드]
{prev}"""),
    ("R5", """최종 검증입니다. 「{key}」의 자리별 결론을 curation_lacuna 로 마지막으로 대조하고,
① 4라운드에서 바뀐 자리 ② 최종 판정(채택/유보/미해결) ③ 심사·수업에 쓸 때의 주의 문장을 8줄 안으로 답하세요.
[4라운드]
{prev}"""),
]


FINALIZE = [
    ("F1", """「{key}」({title} · {year} · {type})의 빈칸 판정을 최종 확정해 주세요.
curation_lacuna 로 자리별 후보를 다시 받고, curation_quotes·curation_search 로 남은 의문의 용례를 한 번 더 확인한 뒤
자리마다 ① 최종 판정(채택/유보/미해결) ② 채택이면 근거 채널 ③ 유보·미해결이면 전시·수업에서 남겨야 할 주의 한 문장
을 6줄 안으로 정리하세요. 원문 □는 그대로 두고 새 한자를 지어내지 마세요.
[5라운드]
{prev}"""),
    ("F2", """같은 문서 「{key}」를 전시·수업에 쓰는 사람을 위해 정리해 주세요.
curation_item 으로 원문·판독·해제를 확인하고 ① 한 문장 소개 ② 학생에게 던질 질문 2개 ③ 인용할 때 주의할 점 1가지
를 6줄 안으로 쓰세요. 데이터에 있는 문자열만 인용하고, 판독·번역이 사람 대조 전 초안임을 밝히세요.
[1단계]
{prev}"""),
]


RECHECK = [("C1", """다른 검토자로서 「{key}」({title} · {type} · {year})의 판독을 처음부터 독립적으로 다시 대조해 주세요.
curation_item part="all" 로 원문·판독·번역·해제를 읽고 curation_quotes 로 인용을 확인해
① 원문과 판독이 어긋난 글자 ② 판독과 번역이 어긋난 구절 ③ 빠지거나 더 들어간 글자 ④ 원문 이미지로 사람이 확인할 자리
를 찾으세요. 1차 검토에서 지적이 있었다면 그것이 실제인지도 판단하되 1차 답변은 보지 말고 데이터만 보세요.
없으면 "어긋남 없음"이라고만 쓰고, 있는 것만 표로 8줄 안으로 답하세요. 원문 글자를 새로 지어내지 마세요.""")]

PROGRAMS = {"doc-review": DOC_REVIEW, "episode-check": EPISODE_CHECK, "deep": DEEP, "finalize": FINALIZE, "recheck": RECHECK}


def run(task: dict, stages: list, api_key: str, budget: Budget, out_path: str, lock) -> dict:
    tid = task["id"]
    rec = {"id": tid, "meta": {k: v for k, v in task.items() if k != "id"},
           "started": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "rounds": []}
    prev = task.get("prev", "")
    for name, tpl in stages:
        if not budget.take():
            rec["aborted"] = "budget"
            break
        prompt = tpl.format(key=task.get("key", tid), ep=task.get("ep", tid), title=task.get("title", ""),
                            type=task.get("type", ""), year=task.get("year", ""), prev=prev[-2200:])
        rnd = {"round": name, "prompt": prompt, "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
        try:
            r = call_agent(api_key, prompt)
            rnd.update({"text": r["text"], "tools": r["tools"], "blocked": r["blocked"], "seconds": r["seconds"]})
            if r["blocked"]:
                rnd["error"] = "guardrail_blocked"
            prev = r["text"]
        except Exception as e:  # noqa: BLE001
            rnd["error"] = f"{type(e).__name__}: {e}"
        rec["rounds"].append(rnd)
        if rnd.get("error") == "guardrail_blocked":
            break
    rec["finished"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    with lock:
        with open(out_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return rec


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--program", required=True, choices=sorted(PROGRAMS))
    ap.add_argument("--tasks", required=True)
    ap.add_argument("--out", default="")
    ap.add_argument("--max-calls", type=int, default=3000)
    ap.add_argument("--max-won", type=int, default=460000)
    ap.add_argument("--won-per-call", type=int, default=230)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()

    stages = PROGRAMS[args.program]
    out_path = args.out or os.path.join(OUT, f"{args.program}.jsonl")
    tasks = json.load(open(args.tasks, encoding="utf-8"))
    if isinstance(tasks, dict):
        tasks = tasks.get("tasks") or tasks.get("targets") or []
    done = set()
    if os.path.exists(out_path):
        for line in open(out_path, encoding="utf-8"):
            try:
                r = json.loads(line)
            except Exception:
                continue
            if len(r.get("rounds", [])) >= len(stages) and not any(x.get("error") for x in r["rounds"]):
                done.add(r["id"])
    todo = [t for t in tasks if t["id"] not in done]
    if args.limit:
        todo = todo[:args.limit]
    print(f"program={args.program} tasks={len(tasks)} done={len(done)} todo={len(todo)}", flush=True)

    api_key = load_key()
    budget = Budget(args.max_calls, args.max_won, args.won_per_call)
    import threading
    lock = threading.Lock()
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(run, t, stages, api_key, budget, out_path, lock): t for t in todo}
        for i, fu in enumerate(as_completed(futs), 1):
            rec = fu.result()
            if i % 10 == 0 or i == len(futs):
                print(f"[{i}/{len(futs)}] calls={budget.calls} last={rec['id']} stopped={budget.stopped}", flush=True)
    print(json.dumps({"calls": budget.calls, "stopped": budget.stopped}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
