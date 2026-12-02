#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""코퍼스 틀 조회 — 앞 문맥·뒤 문맥 사이에 실제로 어떤 글자가 오는지 센다(규칙 설계용).

  python3 tools/lacuna_frame_probe.py "莫" "支"            # 748건에서 莫?支 빈도
  python3 tools/lacuna_frame_probe.py "乎" "今" --gap 1
  python3 tools/lacuna_frame_probe.py "先破" "方" --gap 1

주석 표시 `(?)`는 지우고, `□`는 '아무 글자'로 본다(엔진 clean_ctx와 같은 규칙).
"""
import argparse
import importlib.util
import json
import os
import re
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CURATION = os.path.join(ROOT, 'mcp', 'data', 'curation.json')
ENGINE = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'scripts', 'lacuna_infer.py')
PATTERNS = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'references', 'patterns.md')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('left')
    ap.add_argument('right')
    ap.add_argument('--gap', type=int, default=1)
    ap.add_argument('--top', type=int, default=12)
    args = ap.parse_args()
    spec = importlib.util.spec_from_file_location('eng', ENGINE)
    eng = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(eng)
    payload = json.load(open(CURATION, encoding='utf-8'))
    docs = payload['docs']
    keys = eng.assign_keys(docs)
    cnt = Counter()
    where = {}
    for k, d in zip(keys, docs):
        for f in ('original', 'read'):
            t = d.get(f) or ''
            if not t:
                continue
            c = eng.clean_ctx(t)
            for m in re.finditer(re.escape(args.left) + '(.{%d})' % args.gap + re.escape(args.right), c):
                g = m.group(1)
                if '□' in g or '▢' in g:
                    continue
                cnt[g] += 1
                where.setdefault(g, []).append(f"{k}:{f}")
    tot = sum(cnt.values())
    print(f"틀 '{args.left}[{args.gap}]{args.right}' — 코퍼스 {tot}곳")
    for g, n in cnt.most_common(args.top):
        print(f"  {g}  {n}곳  ({', '.join(where[g][:4])})")
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
