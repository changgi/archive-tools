#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""후보 없는 빈칸(□)의 앞뒤 틀 빈도 — 어떤 정형이 아직 규칙에 없는지 찾는다.

  python3 tools/lacuna_frame_stats.py --conf 없음 --n 2
"""
import argparse
import importlib.util
import json
import os
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CURATION = os.path.join(ROOT, 'mcp', 'data', 'curation.json')
ENGINE = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'scripts', 'lacuna_infer.py')
PATTERNS = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'references', 'patterns.md')


def engine():
    spec = importlib.util.spec_from_file_location('lacuna_infer_fr', ENGINE)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--conf', default='없음')
    ap.add_argument('--n', type=int, default=2, help='앞뒤로 볼 글자 수')
    ap.add_argument('--min', type=int, default=2, help='이 횟수 이상만')
    ap.add_argument('--types', action='store_true', help='문서 유형별로 나눠 본다')
    args = ap.parse_args()

    payload = json.load(open(CURATION, encoding='utf-8'))
    docs = payload.get('docs') or []
    episodes = {e.get('ep'): e for e in (payload.get('episodes') or [])}
    eng = engine()
    pats = eng.load_patterns(PATTERNS)
    res = eng.analyze(docs, episodes, pats, eng.FIELD_ORDER, eng.DEFAULT_BOXES, 3)
    keys = eng.assign_keys(docs)
    by_key = {k: d for k, d in zip(keys, docs)}
    frames = Counter()
    frame_docs = {}
    for it in res['items']:
        if it.get('legend'):
            continue
        conf = it['candidates'][0]['confidence'] if it['candidates'] else '없음'
        if conf != args.conf:
            continue
        d = by_key.get(it['doc']) or {}
        f = (it['left'][-args.n:] + '□' + it['right'][:args.n])
        if args.types:
            f = f"[{d.get('type') or '미상'}] {f}"
        frames[f] += 1
        frame_docs.setdefault(f, set()).add(it['doc'])
    rows = [(f, c, len(frame_docs[f])) for f, c in frames.items() if c >= args.min]
    rows.sort(key=lambda r: (-r[1], r[0]))
    for f, c, nd in rows:
        print(f"{c:3d}곳 {nd:3d}문서  {f}")
    print(f"— {sum(frames.values())}자리 · 틀 {len(frames)}종 (≥{args.min}회 {len(rows)}종)")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
