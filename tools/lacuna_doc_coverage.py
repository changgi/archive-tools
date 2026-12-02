#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""문서 단위 빈칸 커버리지 집계·덤프 — lacuna.html 「코퍼스 빈칸 탐색」 카드와 같은 기준.

카드 한 장 = 문서 하나, 그 문서 빈칸 가운데 가장 높은 신뢰도의 대표 후보 하나.
이 스크립트는 그 기준으로 문서 179건의 신뢰도 분포를 세고, 지정한 신뢰도의 문서마다
빈칸 위치 전부의 앞뒤 문맥을 출력한다(규칙 설계용).

사용:
  python3 tools/lacuna_doc_coverage.py --stats
  python3 tools/lacuna_doc_coverage.py --only 없음 --out work/lac_ctx/none_docs.txt
  python3 tools/lacuna_doc_coverage.py --only 낮음 --out work/lac_ctx/low_docs.txt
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
RANK = {'높음': 3, '중간': 2, '낮음': 1, '없음': 0}


def engine():
    spec = importlib.util.spec_from_file_location('lacuna_infer_doc', ENGINE)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def ctx(text, offset, run, w):
    a = max(0, offset - w)
    b = min(len(text), offset + run + w)
    return text[a:offset] + '⟦' + text[offset:offset + run].replace('▢', '□') + '⟧' + text[offset + run:b]


def analyse():
    payload = json.load(open(CURATION, encoding='utf-8'))
    docs = payload.get('docs') or []
    episodes = {e.get('ep'): e for e in (payload.get('episodes') or [])}
    eng = engine()
    pats = eng.load_patterns(PATTERNS)
    res = eng.analyze(docs, episodes, pats, eng.FIELD_ORDER, eng.DEFAULT_BOXES, 3)
    keys = eng.assign_keys(docs)
    by_key = {k: d for k, d in zip(keys, docs)}
    per = {}
    for it in res['items']:
        if it.get('legend'):
            continue
        per.setdefault(it['doc'], []).append(it)
    return eng, by_key, per, res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='', help='없음/낮음/중간/높음 — 그 신뢰도의 문서만 덤프')
    ap.add_argument('--out', default='')
    ap.add_argument('--stats', action='store_true')
    ap.add_argument('--width', type=int, default=30)
    ap.add_argument('--max-items', type=int, default=8, help='문서당 보여 줄 빈칸 수')
    args = ap.parse_args()

    eng, by_key, per, res = analyse()
    rows = []
    for doc, items in per.items():
        best = None
        for it in items:
            for c in it['candidates'][:1]:
                if best is None or c['score'] > best['score']:
                    best = c
        conf = best['confidence'] if best else '없음'
        rows.append({'doc': doc, 'conf': conf, 'n': len(items), 'boxes': sum(i['run'] for i in items),
                     'best': best, 'items': items})
    rows.sort(key=lambda r: (-RANK[r['conf']], -r['n'], r['doc']))
    dist = {}
    for r in rows:
        dist[r['conf']] = dist.get(r['conf'], 0) + 1
    leg = [it for it in res['items'] if it.get('legend')]
    if args.stats:
        print(json.dumps({
            'docs_body_lacuna': len(rows),
            'slots': sum(r['n'] for r in rows),
            'boxes': sum(r['boxes'] for r in rows),
            'legend_docs': len({it['doc'] for it in leg}),
            'legend_slots': len(leg),
            'doc_confidence': dist,
            'slot_confidence': res and eng.summarize(res, {'docs_scanned': 748})['confidence'],
        }, ensure_ascii=False, indent=2))
        return 0

    lines = []
    n = 0
    for r in rows:
        if args.only and r['conf'] != args.only:
            continue
        n += 1
        d = by_key.get(r['doc']) or {}
        lines.append('━' * 70)
        lines.append(f"[{n}] {r['doc']} · {d.get('type') or '유형 미상'} · {d.get('year') or '연도 미상'} · 빈칸 {r['n']}자리 {r['boxes']}자 · 대표 {r['conf']}")
        lines.append(f"제목: {d.get('title')}")
        note = (d.get('note') or '').replace('\n', ' ')
        if note:
            lines.append(f"해제: {note[:300]}")
        for it in r['items'][:args.max_items]:
            text = d.get(it['field']) or ''
            conf = it['candidates'][0]['confidence'] if it['candidates'] else '없음'
            lines.append(f"  [{it['field']}] L{it['line']}C{it['col']} run{it['run']} {conf}: {ctx(text, it['offset'], it['run'], args.width)}")
            if it['candidates']:
                top = it['candidates'][0]
                rid = ','.join(x['id'] for x in top['rules'])
                lines.append(f"       → {top['text']} ({top['confidence']} {top['score']}) [{rid}]")
        if len(r['items']) > args.max_items:
            lines.append(f"  …외 {len(r['items']) - args.max_items}자리")
        lines.append('')
    out = '\n'.join(lines)
    if args.out:
        os.makedirs(os.path.dirname(args.out) or '.', exist_ok=True)
        open(args.out, 'w', encoding='utf-8').write(out)
        print(f"{n} docs → {args.out}")
    else:
        sys.stdout.write(out)
    return 0


if __name__ == '__main__':
    sys.exit(main())
