#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""빈칸(□) 전수 문맥 덤프 — 후보 없음/낮음 자리의 원문 앞뒤를 그대로 출력한다.

분석·규칙 설계용 도구(배포 페이지 생성과 무관). 엔진(lacuna_infer.py)을 그대로 불러
presentation/lacuna.html·MCP 도구가 보는 것과 같은 결과를 본다.

사용:
  python3 tools/lacuna_context_dump.py --stats
  python3 tools/lacuna_context_dump.py --conf 없음 --out work/lac_ctx/none.txt
  python3 tools/lacuna_context_dump.py --conf 낮음 --limit 40
"""
import argparse
import importlib.util
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CURATION = os.path.join(ROOT, 'mcp', 'data', 'curation.json')
ENGINE = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'scripts', 'lacuna_infer.py')
PATTERNS = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference', 'references', 'patterns.md')
BOX = '□▢'


def engine():
    spec = importlib.util.spec_from_file_location('lacuna_infer_dump', ENGINE)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def ctx(text, offset, run, w):
    """빈칸 앞뒤 w글자 — 빈칸은 ⟦□⟧ 로 표시한다."""
    a = max(0, offset - w)
    b = min(len(text), offset + run + w)
    return text[a:offset] + '⟦' + text[offset:offset + run].replace('▢', '□') + '⟧' + text[offset + run:b]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--conf', default='', help='높음/중간/낮음/없음 — 빈 값이면 전부')
    ap.add_argument('--field', default='', help='original/read — 빈 값이면 전부')
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--out', default='')
    ap.add_argument('--stats', action='store_true')
    ap.add_argument('--width', type=int, default=28, help='빈칸 앞뒤로 보여 줄 글자 수')
    args = ap.parse_args()

    payload = json.load(open(CURATION, encoding='utf-8'))
    docs = payload.get('docs') or []
    episodes = {e.get('ep'): e for e in (payload.get('episodes') or [])}
    eng = engine()
    pats = eng.load_patterns(PATTERNS)
    res = eng.analyze(docs, episodes, pats, eng.FIELD_ORDER, eng.DEFAULT_BOXES, 3)
    summary = eng.summarize(res, {'docs_scanned': len(docs)})

    if args.stats:
        print(json.dumps(summary, ensure_ascii=False, indent=2))
        return 0

    keys = eng.assign_keys(docs)
    by_key = {}
    for k, d in zip(keys, docs):
        by_key[k] = d

    lines = []
    n = 0
    per_doc = {}
    for it in sorted(res['items'], key=eng.doc_sort_key if False else lambda x: x['id']):
        conf = it['candidates'][0]['confidence'] if it['candidates'] else '없음'
        if args.conf and conf != args.conf:
            continue
        if args.field and it['field'] != args.field:
            continue
        n += 1
        if args.limit and n > args.limit:
            break
        d = by_key.get(it['doc']) or {}
        W = args.width
        text = d.get(it['field']) or ''
        raw = ctx(text, it['offset'], it['run'], W)
        lines.append(f"### {n}. {it['doc']} L{it['line']}C{it['col']} run{it['run']} · {d.get('type') or '유형 미상'} · {d.get('year') or '연도 미상'} · {it['field']} · {conf}")
        lines.append(f"제목: {d.get('title')}")
        note = (d.get('note') or '').replace('\n', ' ')
        if note:
            lines.append(f"해제: {note[:260]}")
        lines.append(f"  {raw}")
        if it['candidates']:
            for c in it['candidates'][:3]:
                rid = ','.join(r['id'] for r in c['rules'])
                extra = []
                if c['corpus']:
                    extra.append(f"corpus{len(c['corpus'])}({list(c['corpus'])[0]})")
                if c.get('citations'):
                    extra.append(f"cite{len(c['citations'])}")
                if c.get('wildcard'):
                    extra.append(f"wild{len(c['wildcard'])}")
                if c.get('parallel'):
                    extra.append(f"par{len(c['parallel'])}")
                if c.get('loose'):
                    extra.append(f"loose{len(c['loose'])}")
                lines.append(f"  → {c['text']} ({c['confidence']} {c['score']}) rules=[{rid}] {' '.join(extra)}")
        lines.append('')
        per_doc[it['doc']] = per_doc.get(it['doc'], 0) + 1
    out = '\n'.join(lines)
    if args.out:
        os.makedirs(os.path.dirname(args.out) or '.', exist_ok=True)
        open(args.out, 'w', encoding='utf-8').write(out)
        print(f"{n} items · {len(per_doc)} docs → {args.out}")
    else:
        sys.stdout.write(out)
    return 0


if __name__ == '__main__':
    sys.exit(main())
