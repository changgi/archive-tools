#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""로컬에서 자바스크립트 엔진을 실제로 돌려 파이썬 판과 대조한다.

node 가 없는 작업 환경에서도 CI의 `lacuna_parity.mjs`와 같은 비교를 하기 위한 보조 도구.
ES 모듈(import/export)을 한 스코프로 펴서 quickjs 로 실행한다.

  python3 tools/lacuna_js_parity.py --python work/lac_v140/lacuna_results.json
"""
import argparse
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.path.join(ROOT, "mcp", "lib")
CURATION = os.path.join(ROOT, "mcp", "data", "curation.json")


def bundled_source():
    parts = []
    for name in ("lacuna_rules.js", "lacuna_radicals.js", "text.js", "lacuna.js"):
        src = open(os.path.join(LIB, name), encoding="utf-8").read()
        out = []
        skip_block = False
        for line in src.split("\n"):
            if skip_block:
                if "}" in line:
                    skip_block = False
                continue
            if line.startswith("import "):
                continue
            if line.startswith("export {"):
                skip_block = "}" not in line
                continue
            if line.startswith("export "):
                line = line[len("export "):]
                if line.startswith("default "):
                    line = line[len("default "):]
            out.append(line)
        parts.append("\n".join(out))
    return "\n;\n".join(parts)


POLYFILL = r"""
if (typeof TextEncoder === 'undefined') {
  globalThis.TextEncoder = class {
    encode(str) {
      const bytes = [];
      for (const ch of String(str)) {
        const c = ch.codePointAt(0);
        if (c < 0x80) bytes.push(c);
        else if (c < 0x800) bytes.push(0xC0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) bytes.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else bytes.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
      return new Uint8Array(bytes);
    }
  };
}
if (typeof TextDecoder === 'undefined') {
  globalThis.TextDecoder = class {
    decode(buf) {
      const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
      let out = '', i = 0;
      while (i < b.length) {
        const c = b[i++];
        if (c < 0x80) out += String.fromCharCode(c);
        else if (c < 0xE0) out += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
        else if (c < 0xF0) out += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
        else out += String.fromCodePoint(((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
      }
      return out;
    }
  };
}
"""

DRIVER = r"""
const DATA = JSON.parse(__CURATION__);

function assignKeys(docs) {
  const keys = []; const used = new Map(); let ps = 0;
  for (const d of docs) {
    let k;
    if (d.ep === null || d.ep === undefined || d.ep === '' || d.ep === 'None') {
      k = d.slug ? `${d.slug}#${d.o}` : `PS#${++ps}`;
    } else { k = `${d.ep}#${d.o}`; }
    if (used.has(k)) { used.set(k, used.get(k) + 1); k = `${k}~${used.get(k)}`; }
    else used.set(k, 0);
    keys.push(k);
  }
  return keys;
}

const docs = DATA.docs || [];
const keys = assignKeys(docs);
const keyOf = new Map(docs.map((d, i) => [d, keys[i]]));
const corpus = buildCorpus(docs, (d) => keyOf.get(d));
const rawCorpus = buildCorpus(docs, (d) => keyOf.get(d), { clean: false });
const cites = buildCitationCorpus();
const episodes = new Map((DATA.episodes || []).map((e) => [e.ep, e]));
const termPools = buildTermPools(docs, (d) => keyOf.get(d), DATA.episodes || []);
const out = [];
docs.forEach((d, i) => {
  const ep = episodes.get(d.ep) || {};
  const items = analyzeDocument({ doc: d, key: keys[i], field: 'all', corpus, cites, rawCorpus, iiif: ep.iiif || '', pools: termPools });
  for (const it of items) {
    out.push({
      id: it.id, doc: it.doc, field: it.field, line: it.line, col: it.col, run: it.run, legend: !!it.legend,
      snippet: it.snippet,
      c: (it.candidates || []).map((c) => [c.text, c.score, c.confidence]),
    });
  }
});
JSON.stringify(out);
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--python", required=True, help="lacuna_infer.py --json-only 결과 경로")
    a = ap.parse_args()

    payload = json.load(open(a.python, encoding="utf-8"))
    cur = json.load(open(CURATION, encoding="utf-8"))

    ctx = quickjs.Context()
    ctx.set_memory_limit(1 << 30)
    ctx.set_max_stack_size(8 << 20)
    ctx.eval(POLYFILL)
    ctx.eval(bundled_source())
    ctx.eval("globalThis.__CURATION__ = " + json.dumps(json.dumps(cur, ensure_ascii=False)))
    js_items = json.loads(ctx.eval(DRIVER))

    py_items = payload["items"]
    if len(py_items) != len(js_items):
        print(f"항목 수 불일치: 파이썬 {len(py_items)} · JS {len(js_items)}")
        return 1
    sig = lambda x: f"{x['doc']}|{x['field']}|{x['line']}|{x['col']}|{x['run']}"
    py_map = {sig(x): x for x in py_items}
    js_map = {sig(x): x for x in js_items}
    only_py = [k for k in py_map if k not in js_map]
    only_js = [k for k in js_map if k not in py_map]
    bad = 0
    if only_py:
        print(f"파이썬에만 있는 빈칸 {len(only_py)}건: {only_py[:4]}")
        bad += len(only_py)
    if only_js:
        print(f"JS에만 있는 빈칸 {len(only_js)}건: {only_js[:4]}")
        bad += len(only_js)
    for k, p in py_map.items():
        j = js_map.get(k)
        if not j:
            continue
        if p["snippet"] != j["snippet"]:
            print("문맥 다름", k)
            bad += 1
        pc = [[c["text"], round(c["score"], 6), c["confidence"]] for c in p["candidates"]]
        jc = [[c[0], round(c[1], 6), c[2]] for c in j["c"]]
        if pc != jc:
            bad += 1
            if bad <= 8:
                print("후보 불일치", k)
                print("  PY", pc[:3])
                print("  JS", jc[:3])
    print(f"대조 {len(py_items)}건 · 불일치 {bad}건")
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
