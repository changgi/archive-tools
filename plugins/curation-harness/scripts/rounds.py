#!/usr/bin/env python3
"""3라운드 교차 반론 하네스 — Agent v1.2(플랫폼 내 MCP v1.2.0) 실호출판.

자리(□)가 있는 사료 한 건마다 세 번의 라운드를 돈다.
  R1 후보 제시  — curation_item + curation_lacuna 로 자리별 후보·신뢰도·근거
  R2 역사·문맥 반론 — curation_episode · curation_people · curation_timeline ·
                       curation_quotes · curation_search 로 반론과 대안 후보
  R3 최종 합의  — R1·R2 를 종합해 자리별 판정(채택/유보/미해결)과 근거

호출 기록(도구 이름·입력·출력 요약·응답 원문·소요)은 JSONL 로 남기고,
예산 상한(호출 수·추정 금액)에 닿으면 스스로 멈춘다(재개 가능).
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

ENDPOINT = "https://archive-tools-20bd21.agent.be-myagent.ai/agent/v1/run"
KEY_PATH = "/workspace/at-work/presentation/files/private/bemyagent_apikey_arena.txt"
OUT_DIR = "/workspace/bma500k/out"

R1 = """고문서 기록 조사 비서님, 「{key}」({title} · {year} · {type}) 문서의 훼손 빈칸 □를 다시 판독하려 합니다.
curation_item 으로 원문·판독·해제를 읽고 curation_lacuna 로 자리별 후보를 받아, 자리마다
① 가장 유력한 후보 ② 신뢰도(0~1) ③ 근거 채널(정형·코퍼스 교차·전거·내부 대조 등) ④ 그 글자인 이유 한 문장
을 표로 정리해 주세요. 후보가 없는 자리는 미해결 이유를 적어 주세요. 원문 □는 그대로 두고, 12줄 안으로 답하세요."""

R2 = """같은 문서 「{key}」의 1라운드 후보에 반론을 세워 주세요.
curation_episode 로 같은 편의 다른 문서를, curation_people·curation_timeline 으로 같은 인물·시대 자료를, curation_quotes·curation_search 로 같은 정형 표현의 용례를 찾아
① 각 후보를 기각할 근거 ② 더 나은 대안 후보 ③ 반론에도 살아남는 후보를 정리해 주세요. 데이터에 있는 문자열만 인용하고 새 한자를 지어내지 마세요. 10줄 안으로 답하세요.

[1라운드 답변]
{r1}"""

R3 = """1라운드 후보와 2라운드 반론을 종합해 「{key}」의 자리별 최종 판정을 내려 주세요.
curation_lacuna 로 엔진 후보를 다시 확인한 뒤, 자리마다 ① 최종 후보 ② 조정 신뢰도(0~1) ③ 판정(채택/유보/미해결) ④ 결정적 근거 1~2개 ⑤ 남은 위험을 적어 주세요.
판정 기준 — 채택: 두 라운드 근거가 일치하고 코퍼스 교차나 정형이 확인됨 / 유보: 근거는 있으나 대안을 배제하지 못함 / 미해결: 근거 부족. 12줄 안으로 답하세요.

[1라운드]
{r1}

[2라운드]
{r2}"""


def load_key() -> str:
    with open(KEY_PATH) as f:
        return f.read().strip()


def call_agent(key: str, prompt: str, timeout: int = 240, retries: int = 3) -> dict:
    """플랫폼 호출 — 429(과다 요청)·5xx는 잠시 쉬었다 다시 보낸다. 429는 과금되지 않는다."""
    body = json.dumps({"input_value": prompt}).encode()
    last = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(ENDPOINT, data=body, method="POST")
        req.add_header("Content-Type", "application/json")
        req.add_header("x-api-key", key)
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read().decode("utf-8", "replace")
            dt = time.time() - t0
            d = json.loads(raw)
            text, tools, blocked = parse_run(d)
            return {"text": text, "tools": tools, "blocked": blocked, "seconds": round(dt, 2), "raw": d}
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (429, 500, 502, 503) and attempt < retries:
                time.sleep(6 * (attempt + 1))
                continue
            raise
    raise last  # pragma: no cover


def parse_run(d: dict) -> tuple[str, list, bool]:
    """응답에서 최종 답변 텍스트와 도구 호출 목록을 꺼낸다."""
    text = ""
    tools: list[dict] = []
    blocked = False
    outs = d.get("outputs") or []
    guard = d.get("guardrail") or {}
    if guard.get("blocked"):
        blocked = True
    for o in outs:
        for inner in (o.get("outputs") or []):
            res = inner.get("results") or {}
            msg = res.get("message") or {}
            data = msg.get("data") or {}
            if data.get("text"):
                text = data["text"]
            if msg.get("text") and not text:
                text = msg["text"]
            for blk in (msg.get("content_blocks") or []):
                for c in (blk.get("contents") or []):
                    if c.get("type") == "tool_use":
                        out = c.get("output") or {}
                        otext = ""
                        try:
                            otext = (out.get("content") or [{}])[0].get("text", "")
                        except Exception:
                            otext = json.dumps(out, ensure_ascii=False)[:400]
                        tools.append({"name": c.get("name"), "input": c.get("tool_input"),
                                      "output_head": (otext or "")[:600], "output_len": len(otext or "")})
    return text, tools, blocked


class Budget:
    """호출 수·추정 금액 상한. 넘으면 새 호출을 시작하지 않는다."""

    def __init__(self, max_calls: int, max_won: int, won_per_call: int):
        self.max_calls = max_calls
        self.max_won = max_won
        self.won = won_per_call
        self.calls = 0
        self.spent = 0
        self.lock = threading.Lock()
        self.stopped = False

    def take(self) -> bool:
        with self.lock:
            if self.stopped:
                return False
            if self.calls >= self.max_calls or self.spent + self.won > self.max_won:
                self.stopped = True
                return False
            self.calls += 1
            self.spent += self.won
            return True


def run_target(key: str, target: dict, api_key: str, budget: Budget, out_path: str, log_lock: threading.Lock) -> dict:
    rec = {"key": key, "started": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "rounds": []}
    ctx1 = ctx2 = ""
    for name, tpl in (("R1", R1), ("R2", R2), ("R3", R3)):
        if not budget.take():
            rec["aborted"] = "budget"
            break
        prompt = tpl.format(key=key, title=target.get("title", ""), year=target.get("year", ""),
                            type=target.get("type", ""), r1=ctx1[-1800:], r2=ctx2[-1800:])
        rnd = {"round": name, "prompt": prompt, "ts": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
        try:
            r = call_agent(api_key, prompt)
            rnd.update({"text": r["text"], "tools": r["tools"], "blocked": r["blocked"], "seconds": r["seconds"]})
            if r["blocked"]:
                rnd["error"] = "guardrail_blocked"
            if name == "R1":
                ctx1 = r["text"]
            elif name == "R2":
                ctx2 = r["text"]
        except Exception as e:  # noqa: BLE001 — 한 건 실패가 전체를 멈추지 않는다
            rnd["error"] = f"{type(e).__name__}: {e}"
        rec["rounds"].append(rnd)
        if rnd.get("error") == "guardrail_blocked":
            break
    rec["finished"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    with log_lock:
        with open(out_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return rec


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--targets", required=True, help="targets JSON 경로")
    ap.add_argument("--out", default=os.path.join(OUT_DIR, "rounds.jsonl"))
    ap.add_argument("--max-calls", type=int, default=600)
    ap.add_argument("--max-won", type=int, default=430000)
    ap.add_argument("--won-per-call", type=int, default=320)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N건만(시험용)")
    args = ap.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    targets = json.load(open(args.targets, encoding="utf-8"))
    if isinstance(targets, dict):
        targets = targets.get("targets", [])
    done = set()
    if os.path.exists(args.out):
        for line in open(args.out, encoding="utf-8"):
            try:
                rec = json.loads(line)
            except Exception:
                continue
            if len(rec.get("rounds", [])) >= 3:
                done.add(rec["key"])
    todo = [t for t in targets if t["key"] not in done]
    if args.limit:
        todo = todo[:args.limit]
    print(f"targets={len(targets)} done={len(done)} todo={len(todo)}", flush=True)

    api_key = load_key()
    budget = Budget(args.max_calls, args.max_won, args.won_per_call)
    lock = threading.Lock()
    ok = fail = 0
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(run_target, t["key"], t, api_key, budget, args.out, lock): t for t in todo}
        for i, fu in enumerate(as_completed(futs), 1):
            rec = fu.result()
            if rec.get("aborted"):
                fail += 1
            else:
                ok += 1
            if i % 5 == 0 or i == len(futs):
                print(f"[{i}/{len(futs)}] calls={budget.calls} est={budget.spent}원 "
                      f"last={rec['key']} rounds={len(rec.get('rounds', []))} stopped={budget.stopped}", flush=True)
    print(json.dumps({"done": ok, "aborted": fail, "calls": budget.calls, "est_won": budget.spent}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
