#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""@@…@@ 자리 표식을 실제 값으로 채우고 두 PDF를 만든다.

  python3 presentation/files/fill_and_make_pdf.py --builder 7cf830 \
      --release 7cf83047-1370-46f1-b0dc-4749fa73cb73 --date 12-04 --time 18:05
  python3 presentation/files/fill_and_make_pdf.py --check   # 남은 표식만 확인

- 표식이 하나라도 남으면 PDF를 만들지 않고 실패한다(제출물에 @@가 새는 것을 막는다).
- 같은 값을 build_vars.json 에 남겨 표지·꼬리말(make_pdf.py)도 같은 주소를 쓰게 한다.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DOCS = [HERE / 'archive_tools_mcp_proposal_v2.md', HERE / 'archive_tools_evidence_and_improvements.md']
VARS = HERE / 'build_vars.json'


def tokens(s: str) -> list[str]:
    return sorted(set(re.findall(r'@@[A-Z_]+@@', s)))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--builder')
    ap.add_argument('--release')
    ap.add_argument('--date')
    ap.add_argument('--time')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()

    if a.check:
        left = 0
        for p in DOCS:
            t = tokens(p.read_text(encoding='utf-8'))
            print(p.name, t or 'OK')
            left += len(t)
        print(VARS.name, 'exists' if VARS.exists() else 'none')
        return 0 if not left else 1

    missing = [k for k, v in {'--builder': a.builder, '--release': a.release,
                              '--date': a.date, '--time': a.time}.items() if not v]
    if missing:
        print('missing args', missing)
        return 2

    VARS.write_text(json.dumps({'builder': a.builder, 'release': a.release,
                                'date': a.date, 'time': a.time}, ensure_ascii=False, indent=1), encoding='utf-8')

    for p in DOCS:
        s = p.read_text(encoding='utf-8')
        s = s.replace('2026-12-@@DATEDAY@@', f'2026-{a.date}')
        s = s.replace('@@DATEDAY@@', a.date)
        s = s.replace('@@RELEASE_LONG@@', a.release)
        s = s.replace('@@RELEASE@@', a.release)
        s = s.replace('@@BUILDER@@', a.builder)
        s = s.replace('@@TIME@@', a.time)
        p.write_text(s, encoding='utf-8')
        left = tokens(s)
        if left:
            print('STILL LEFT', p.name, left)
            return 3

    for doc in ('proposal', 'evidence'):
        r = subprocess.run([sys.executable, str(HERE / 'make_pdf.py'), '--doc', doc], check=False)
        if r.returncode:
            return r.returncode
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
