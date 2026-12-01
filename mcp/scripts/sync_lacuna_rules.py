#!/usr/bin/env python3
"""패턴 사전(plugins/lacuna-inference/…/references/patterns.md)의 RULES-JSON 을
MCP 서버가 읽는 `mcp/lib/lacuna_rules.js` 로 옮긴다 — 사전의 단일 출처를 지키기 위한 생성기.

  python3 mcp/scripts/sync_lacuna_rules.py           # 다시 만들기
  python3 mcp/scripts/sync_lacuna_rules.py --check    # 지금 파일이 사전과 같은지(다르면 종료 코드 1)

규칙을 고칠 때는 patterns.md(사람용 표 + RULES-JSON)를 고치고 이 스크립트를 돌린다.
ci-verify.mjs 도 같은 대조를 한다(생성물이 사전과 어긋나면 CI 실패).
"""
import argparse
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # archive-tools/
DEFAULT_PATTERNS = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference',
                                'references', 'patterns.md')
OUT = os.path.join(ROOT, 'mcp', 'lib', 'lacuna_rules.js')
BLOCK = re.compile(r'<!--\s*RULES-JSON-BEGIN\s*-->(.*?)<!--\s*RULES-JSON-END\s*-->', re.S)


def load_rules(path):
    raw = open(path, encoding='utf-8').read()
    m = BLOCK.search(raw)
    if not m:
        raise SystemExit(f'RULES-JSON 블록이 없습니다: {path}')
    block = re.sub(r'^```(?:json)?\s*|\s*```$', '', m.group(1).strip(), flags=re.S)
    data = json.loads(block)
    if not data.get('rules') or not data.get('citations'):
        raise SystemExit(f'규칙·전거가 비었습니다: {path}')
    return data


def render(data):
    body = json.dumps(data, ensure_ascii=False, indent=2)
    head = (
        '// 자동 생성 파일 — 손으로 고치지 마세요.\n'
        '// 원본: plugins/lacuna-inference/skills/lacuna-inference/references/patterns.md (RULES-JSON 블록)\n'
        '// 다시 만들기: python3 mcp/scripts/sync_lacuna_rules.py   ·   대조만: --check\n'
    )
    return head + 'export const LACUNA_PATTERNS = ' + body + ';\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--patterns', default=DEFAULT_PATTERNS)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if not os.path.exists(a.patterns):
        print(f'패턴 사전을 찾지 못했습니다: {a.patterns}', file=sys.stderr)
        return 2
    want = render(load_rules(a.patterns))
    have = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    if a.check:
        if want == have:
            d = json.loads(want.split('export const LACUNA_PATTERNS = ', 1)[1].rstrip(';\n'))
            print(f'lacuna_rules.js 동기화 정상 — 규칙 {len(d["rules"])}개 · 전거 {len(d["citations"])}개')
            return 0
        print('lacuna_rules.js 가 patterns.md 와 다릅니다 — python3 mcp/scripts/sync_lacuna_rules.py 로 다시 만드세요.',
              file=sys.stderr)
        return 1
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(want)
    d = load_rules(a.patterns)
    print(f'→ {os.path.relpath(OUT, ROOT)} (규칙 {len(d["rules"])}개 · 전거 {len(d["citations"])}개)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
