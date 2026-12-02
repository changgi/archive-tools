#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""잔획·부수 단서(partial_clue) 사전 생성기 — Unihan kRSUnicode·kTotalStrokes → radicals.json

  python3 mcp/scripts/build_lacuna_radicals.py --unihan /path/Unihan.zip
  python3 mcp/scripts/build_lacuna_radicals.py --check      # 제너레이터 정의가 산출물과 같은지

산출물 두 곳(단일 출처):
  plugins/lacuna-inference/skills/lacuna-inference/references/radicals.json   (파이썬이 읽음)
  mcp/lib/lacuna_radicals.js                                                 (JS 가 읽음)

한자 → [부수 번호, 총 획수] 표는 Unihan 에서 만든다. 부수 단서 이름(삼수변·사람인변 …)과
변형 글자(氵·亻·訁 …)는 아래 CLUES 표가 사전이다 — 이 표를 고치면 두 산출물이 함께 바뀐다.

Unihan: https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip
  Unihan_IRGSources.txt 의 kRSUnicode(부수.잔획) · kTotalStrokes(총획)
"""
import argparse
import json
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # archive-tools/
JSON_OUT = os.path.join(ROOT, 'plugins', 'lacuna-inference', 'skills', 'lacuna-inference',
                        'references', 'radicals.json')
JS_OUT = os.path.join(ROOT, 'mcp', 'lib', 'lacuna_radicals.js')
VERSION = '1.0.0'

# 부수 단서 사전 — id, 부수 번호, 대표 글자, 변형(부수로 쓰일 때의 모양), 한국어 이름, 위치 힌트
# position: left(변) · top(머리) · bottom(받침) · right(방) · any
CLUES = [
    ('water', 85, '水', ['氵', '氺'], ['물수', '물수변', '삼수변'], 'left'),
    ('person', 9, '人', ['亻'], ['사람인', '사람인변'], 'left'),
    ('speech', 149, '言', ['訁'], ['말씀언'], 'left'),
    ('walk', 162, '辵', ['辶', '⻌'], ['책받침', '쉬엄쉬엄갈착'], 'left'),
    ('sun', 72, '日', [], ['날일'], 'any'),
    ('tree', 75, '木', [], ['나무목'], 'any'),
    ('heart', 61, '心', ['忄', '㣺'], ['마음심'], 'any'),
    ('grass', 140, '艸', ['艹'], ['초두머리', '풀초'], 'top'),
    ('metal', 167, '金', ['钅'], ['쇠금'], 'left'),
    ('hand', 64, '手', ['扌'], ['손수'], 'left'),
    ('mouth', 30, '口', [], ['입구'], 'any'),
    ('woman', 38, '女', [], ['계집녀'], 'any'),
    ('jade', 96, '玊', ['玉', '王'], ['구슬옥', '임금왕'], 'any'),
    ('mountain', 46, '山', [], ['뫼산'], 'any'),
    ('stone', 112, '石', [], ['돌석'], 'any'),
    ('grain', 115, '禾', [], ['벼화'], 'left'),
    ('bamboo', 118, '竹', ['⺮'], ['대죽'], 'top'),
    ('mound', 170, '阜', ['阝'], ['언덕부', '좌부방'], 'left'),
    ('city', 163, '邑', ['⻏'], ['고을읍', '우부방'], 'right'),
    ('ice', 15, '冫', [], ['이수변', '얼음빙'], 'left'),
    ('roof', 40, '宀', [], ['갓머리', '집면'], 'top'),
    ('shed', 53, '广', [], ['엄호', '집엄'], 'top'),
    ('gate', 169, '門', [], ['문문'], 'any'),
    ('rain', 173, '雨', [], ['비우'], 'top'),
    ('earth', 32, '土', [], ['흙토'], 'any'),
    ('fire', 86, '火', ['灬'], ['불화'], 'any'),
    ('silk', 120, '糸', ['糹', '纟'], ['실사'], 'left'),
    ('cart', 159, '車', [], ['수레거'], 'any'),
    ('horse', 187, '馬', [], ['말마'], 'any'),
    ('bird', 196, '鳥', [], ['새조'], 'any'),
    ('fish', 195, '魚', [], ['물고기어'], 'any'),
    ('rice', 119, '米', [], ['쌀미'], 'any'),
    ('eye', 109, '目', [], ['눈목'], 'any'),
    ('ear', 128, '耳', [], ['귀이'], 'any'),
    ('foot', 157, '足', [], ['발족'], 'any'),
    ('altar', 113, '示', ['礻'], ['보일시'], 'left'),
    ('clothes', 145, '衣', ['衤'], ['옷의'], 'left'),
    ('food', 184, '食', ['飠', '饣'], ['밥식'], 'left'),
    ('leaf', 181, '頁', [], ['머리혈'], 'any'),
    ('white', 106, '白', [], ['흰백'], 'any'),
    ('field', 102, '田', [], ['밭전'], 'any'),
    ('stand', 117, '立', [], ['설립'], 'any'),
    ('bow', 57, '弓', [], ['활궁'], 'any'),
    ('axe', 69, '斤', [], ['도끼근'], 'any'),
    ('square', 70, '方', [], ['모방'], 'any'),
    ('corpse', 44, '尸', [], ['주검시'], 'any'),
    ('towel', 50, '巾', [], ['수건건'], 'any'),
    ('step', 60, '彳', [], ['두인변', '조금걸을척'], 'left'),
    ('strike', 66, '攴', ['攵'], ['등글월문', '칠복'], 'right'),
    ('script', 67, '文', [], ['글월문'], 'any'),
    ('shell', 154, '貝', [], ['조개패'], 'any'),
    ('dish', 108, '皿', [], ['그릇명'], 'any'),
    ('wine', 164, '酉', [], ['닭유'], 'any'),
    ('dagger', 172, '隹', [], ['새추'], 'any'),
    ('wind', 182, '風', [], ['바람풍'], 'any'),
    ('head', 185, '首', [], ['머리수'], 'any'),
    ('bone', 188, '骨', [], ['뼈골'], 'any'),
    ('ghost', 194, '鬼', [], ['귀신귀'], 'any'),
    ('deer', 198, '鹿', [], ['사슴록'], 'any'),
    ('black', 203, '黑', [], ['검을흑'], 'any'),
    ('nose', 209, '鼻', [], ['코비'], 'any'),
    ('tooth', 211, '齒', [], ['이치'], 'any'),
    ('dragon', 212, '龍', [], ['용룡'], 'any'),
    ('turtle', 213, '龜', [], ['거북귀'], 'any'),
    ('drum', 207, '鼓', [], ['북고'], 'any'),
    ('rat', 208, '鼠', [], ['쥐서'], 'any'),
    ('hemp', 200, '麻', [], ['삼마'], 'any'),
    ('yellow', 201, '黃', [], ['누를황'], 'any'),
    ('millet', 202, '黍', [], ['기장서'], 'any'),
    ('plow', 127, '耒', [], ['쟁기뢰'], 'left'),
    ('leather', 177, '革', [], ['가죽혁'], 'left'),
    ('old', 125, '老', ['耂'], ['늙을로'], 'any'),
    ('feather', 124, '羽', [], ['깃우'], 'any'),
    ('sheep', 123, '羊', [], ['양양'], 'any'),
    ('net', 122, '网', ['罒'], ['그물망'], 'top'),
    ('cave', 116, '穴', [], ['구멍혈'], 'top'),
    ('sick', 104, '疒', [], ['병질엄'], 'top'),
    ('roof2', 8, '亠', [], ['돼지해머리'], 'top'),
    ('knife', 18, '刀', ['刂'], ['칼도'], 'right'),
    ('strength', 19, '力', [], ['힘력'], 'right'),
    ('big', 37, '大', [], ['큰대'], 'any'),
    ('small', 42, '小', ['⺌'], ['작을소'], 'top'),
    ('inch', 41, '寸', [], ['마디촌'], 'right'),
    ('child', 39, '子', [], ['아들자'], 'any'),
    ('evening', 36, '夕', [], ['저녁석'], 'any'),
    ('moon', 74, '月', [], ['달월'], 'any'),
    ('say', 73, '曰', [], ['가로왈'], 'any'),
    ('stop', 77, '止', [], ['그칠지'], 'any'),
    ('dog', 94, '犬', ['犭'], ['개견'], 'left'),
    ('cow', 93, '牛', ['牜'], ['소우'], 'left'),
    ('claw', 87, '爪', ['爫'], ['손톱조'], 'top'),
    ('tile', 98, '瓦', [], ['기와와'], 'any'),
    ('foot2', 105, '癶', [], ['필발'], 'top'),
    ('color', 139, '色', [], ['빛색'], 'any'),
    ('tiger', 141, '虍', [], ['범호'], 'top'),
    ('insect', 142, '虫', [], ['벌레충'], 'any'),
    ('blood', 143, '血', [], ['피혈'], 'any'),
    ('see', 147, '見', [], ['볼견'], 'any'),
    ('horn', 148, '角', [], ['뿔각'], 'any'),
    ('valley', 150, '谷', [], ['골곡'], 'any'),
    ('bean', 151, '豆', [], ['콩두'], 'any'),
    ('pig', 152, '豕', [], ['돼지시'], 'any'),
    ('red', 155, '赤', [], ['붉을적'], 'any'),
    ('run', 156, '走', [], ['달릴주'], 'any'),
    ('body', 158, '身', [], ['몸신'], 'any'),
    ('bitter', 160, '辛', [], ['매울신'], 'any'),
    ('morning', 161, '辰', [], ['별진'], 'any'),
    ('village', 166, '里', [], ['마을리'], 'any'),
    ('long', 168, '長', [], ['길장'], 'any'),
    ('blue', 174, '靑', [], ['푸를청'], 'any'),
    ('not', 175, '非', [], ['아닐비'], 'any'),
    ('face', 176, '面', [], ['낯면'], 'any'),
    ('tall', 189, '高', [], ['높을고'], 'any'),
    ('hair', 190, '髟', [], ['터럭발'], 'top'),
    ('fight', 191, '鬥', [], ['싸울투'], 'any'),
    ('salt', 197, '鹵', [], ['소금로'], 'any'),
    ('wheat', 199, '麥', [], ['보리맥'], 'any'),
    ('straw', 204, '黹', [], ['바느질자'], 'any'),
    ('frog', 205, '黽', [], ['맹꽁이맹'], 'any'),
    ('cauldron', 206, '鼎', [], ['솥정'], 'any'),
    ('even', 210, '齊', [], ['가지런할제'], 'any'),
    ('flute', 214, '龠', [], ['피리약'], 'any'),
]


def load_unihan(zip_path):
    z = zipfile.ZipFile(zip_path)
    txt = z.read('Unihan_IRGSources.txt').decode('utf-8')
    rad, strokes = {}, {}
    for line in txt.splitlines():
        if line.startswith('#'):
            continue
        parts = line.split('\t')
        if len(parts) < 3:
            continue
        cp, field, val = parts[0], parts[1], parts[2]
        try:
            ch = chr(int(cp[2:], 16))
        except ValueError:
            continue
        if field == 'kRSUnicode':
            m = re.match(r"(\d+)'?\.(-?\d+)", val.split()[0])
            if m:
                rad[ch] = int(m.group(1))
        elif field == 'kTotalStrokes':
            m = re.match(r'(\d+)', val)
            if m:
                strokes[ch] = int(m.group(1))
    chars = {}
    for ch in sorted(rad):
        o = ord(ch)
        if 0x4E00 <= o <= 0x9FFF and ch in strokes:
            chars[ch] = [rad[ch], strokes[ch]]
    return chars


def build(clues):
    return {
        'version': VERSION,
        'source': 'Unihan kRSUnicode · kTotalStrokes (unicode.org UCD latest) — BMP 한자 20,990자',
        'note': '부수 번호는 강희자전 214부수. 변형(氵·亻·訁 …)은 같은 부수로 본다. '
                '글자→[부수, 총획] 표에 없는 글자는 단서 판정을 하지 않는다(모른다고 단정하지 않음).',
        'clues': [
            # 한 글자 이름('수'·'문'·'시' …)은 여러 부수에 겹쳐 단서로 쓰기 위험하다 — 두 글자 이상만 남긴다.
            {'id': cid, 'radical': no, 'char': ch, 'variants': variants,
             'names': [n for n in names if len(n) > 1], 'position': pos}
            for cid, no, ch, variants, names, pos in clues
        ],
        'chars': {},
    }


def render_json(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n'


def render_js(data):
    head = (
        '// 자동 생성 파일 — 손으로 고치지 마세요.\n'
        '// 원본: plugins/lacuna-inference/skills/lacuna-inference/references/radicals.json\n'
        '// 다시 만들기: python3 mcp/scripts/build_lacuna_radicals.py --unihan Unihan.zip\n'
    )
    return head + 'export const LACUNA_RADICALS = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--unihan', help='Unihan.zip 경로 (unicode.org)')
    ap.add_argument('--check', action='store_true', help='산출물이 이 생성기 정의와 같은지')
    a = ap.parse_args()

    if a.check:
        if not os.path.exists(JSON_OUT) or not os.path.exists(JS_OUT):
            print('radicals.json / lacuna_radicals.js 가 없습니다 — 먼저 생성하세요.', file=sys.stderr)
            return 2
        data = json.load(open(JSON_OUT, encoding='utf-8'))
        same_clues = data.get('clues') == build(CLUES)['clues']
        js = open(JS_OUT, encoding='utf-8').read()
        same_js = js == render_js(data)
        if same_clues and same_js:
            print(f'lacuna_radicals.js 동기화 정상 — 단서 {len(data["clues"])}종 · 글자 {len(data["chars"]):,}자')
            return 0
        if not same_clues:
            print('radicals.json 의 단서 표가 생성기 CLUES 와 다릅니다 — 다시 만드세요.', file=sys.stderr)
        if not same_js:
            print('lacuna_radicals.js 가 radicals.json 과 다릅니다 — 다시 만드세요.', file=sys.stderr)
        return 1

    if not a.unihan or not os.path.exists(a.unihan):
        print('--unihan Unihan.zip 경로가 필요합니다 (https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip)',
              file=sys.stderr)
        return 2
    data = build(CLUES)
    data['chars'] = load_unihan(a.unihan)
    os.makedirs(os.path.dirname(JSON_OUT), exist_ok=True)
    with open(JSON_OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(render_json(data))
    with open(JS_OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(render_js(data))
    print(f'→ {os.path.relpath(JSON_OUT, ROOT)} ({os.path.getsize(JSON_OUT) / 1024:.0f} KB)')
    print(f'→ {os.path.relpath(JS_OUT, ROOT)} ({os.path.getsize(JS_OUT) / 1024:.0f} KB)')
    print(f'단서 {len(data["clues"])}종 · 글자 {len(data["chars"]):,}자')
    return 0


if __name__ == '__main__':
    sys.exit(main())
