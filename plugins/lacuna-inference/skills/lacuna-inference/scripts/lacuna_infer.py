#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
lacuna_infer.py — 고문서 훼손 빈칸(□) 근거 기반 추정 후보 생성기

원문의 □는 절대 고치지 않는다. 이 스크립트는 읽기만 하고, 별도의 '추정(가설)'
레이어를 JSON과 Markdown으로 낸다. 원문을 되쓰는 옵션은 의도적으로 없다.

근거 5종
  ① 관용구·서간 투식        : references/patterns.md 의 idiom 규칙
  ② 날짜·간지·관직·수량·대칭 : references/patterns.md 의 structural 규칙 + 같은 문서 병렬 줄
  ③ 경전·고전 인용 대조      : references/patterns.md 의 citations
  ④ 코퍼스 내부 교차 검색    : 같은 코퍼스의 다른 문서에서 앞뒤 문맥이 일치하는 구절
  ⑤ 원문 이미지 잔존 필획    : 이미지 주소·캔버스를 함께 내고, 판독은 사람이 한다
  ⑥ 잔획·부수 단서 (v1.2)    : partial_clue로 준 부수·변방·총획에 맞는 글자를 교차 가중·재정렬한다
                               (references/radicals.json — Unihan kRSUnicode·kTotalStrokes)
⑦ 같은 문서 안 대조 (v1.4)  : 원문↔판독문이 같은 자리를 서로 보완하는지, 국역이 같은 날짜를
                               숫자로 적었는지, 연호 원년+문서 연도로 연수를 셀 수 있는지 본다.
                               근거끼리 어긋나면 후보를 내지 않는다(억지 추측 금지).
⑦-d 괄호 판독 보조 (v1.6)  : 빈칸 곁에 전사자가 적어 둔 `(三)` 같은 한 글자 주석은 그의 읽기다.
                               `(?)`·`(…)`는 읽기가 아니므로 쓰지 않는다. (v1.6.0)
⑧ 동일 편·문서 교차 (v1.5)  : 빈칸을 품은 한자 덩어리 전체(예: 養奴□□處)가 같은 문서의 다른 곳(⑧-c),
                               같은 편 다른 문서(⑧-a), 편 해제(⑧-b)에 글자 그대로 있는지 본다.
                               앵커가 짧거나 값이 갈리면 내지 않는다.
⑩ 국역·해제 대조 (v1.7)  : 문서의 국역·해제가 그 자리를 어떤 말로 옮겼는지 보고, 그 말에 해당하는
                               한자 정형이 있을 때만 후보를 낸다. 국역이 `…`로 비워 둔 자리에는 내지 않는다
                               (규칙의 `ko_contains` — 국역·해제 문구가 문서에 있을 때만 규칙이 걸린다).

사용 예
  python3 lacuna_infer.py --curation curation.json --out out
  python3 lacuna_infer.py --curation curation.json --field both --doc EP.02#2
  python3 lacuna_infer.py --text "陰曆八月二十□行 景孝殿忌辰祭"
  python3 lacuna_infer.py --text "兼□□使爲差定事" --ref-curation curation.json --doc-type 전령
  python3 lacuna_infer.py --text "兼□□使爲差定事" --partial-clue "氵"
  python3 lacuna_infer.py --curation curation.json --field both --doc EP.02#2 --clue "氵"
  python3 lacuna_infer.py --curation curation.json --ep EP.136 --limit 20
  python3 lacuna_infer.py --selftest
  python3 lacuna_infer.py --list-rules
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
from bisect import bisect_right

VERSION = "1.7.0"
DEFAULT_BOXES = "□▢"
MAX_QUERY_TEXT = 2000          # 임의 텍스트(text=) 입력 상한 — 넘으면 한국어 안내로 거부
CLUE_WEIGHT = 0.12             # ⑥ 잔획·부수 단서가 맞을 때 더하는 점수
CLUE_ONLY_BASE = 0.06          # 단서만 맞고 문맥 근거가 얕은 후보의 기본 점수
CLUE_ONLY_PER_DOC = 0.04
QUERY_DISCLAIMER = "미확정 추정 가설 — 원문 □ 불변"
WARNING = "미확정 참고용 — 원문 이미지 대조와 사람 검토 없이 인용·전시·간행에 쓰지 않는다."
CROSS_SAME_DOC = 0.36        # ⑧-c 같은 문서 반복어 — 앞뒤 문맥이 모두 잡힐 때
CROSS_SAME_DOC_ONE = 0.30    # ⑧-c 한쪽 문맥만(2자 이상) 잡힐 때
CROSS_SAME_EP = 0.32         # ⑧-a 같은 편 다른 문서 — 양쪽 문맥 + 문서 2건 이상 일치
CROSS_EP_META = 0.28         # ⑧-b 편 해제·이야기 — 양쪽 문맥
CROSS_AGREE = 0.06           # 서로 다른 출처 둘이 같은 글자를 가리킬 때
INTERNAL_ANNOT = 0.44        # ⑦-d 괄호 판독 보조 `(三)` — 전사자가 스스로 적어 둔 읽기
# 후보가 없는 자리의 이유 (v1.6.0) — "실패"와 "일부러 비워 둠"을 가른다
REASON_LABEL = {
    "hangul": "초서·한글 편지 — 한글 음절 자리라 한자 후보를 내지 않는다",
    "name": "인명·지명 — 같은 사람·땅이 확인될 때만 채운다",
    "form": "수량·서식 — 항목마다 값이 달라 다른 항목의 수를 가져오지 않는다",
    "damage": "훼손 과다 — 같은 줄에 □·(?)가 몰려 앵커를 잡을 수 없다",
    "anchor": "앵커 없음 — 빈칸 앞뒤에 남은 글자가 1자 이하다",
    "sparse": "근거 부족 — 문맥은 있으나 어떤 근거도 임계에 못 미쳤다",
}
# 흔한 성씨 — 이름 자리를 알아보는 데만 쓴다(후보를 만들지 않는다)
SURNAMES = set("김리이박최정강조윤장임한오서신권황안송유홍전고문양손배백허남심노하곽성차주우구민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부피"
                "李金朴崔鄭姜趙尹張林韓吳徐申權黃安宋柳洪全高文梁孫裵白許南沈盧河郭成車朱禹具閔陳池嚴蔡元千方孔玄咸邊廉呂秋都蘇石宣薛馬吉延魏表明奇潘王琴玉陸印孟諸牟卓菊魚殷片龍芮慶奉史夫皮"
                "黃甫南宮鮮于西門獨孤")
# 수량·날짜 글자는 ⑧ 후보로 쓰지 않는다 — 서식(양안·배지)의 빈 자리는 항목마다 값이 다르다
# (東西長□拾□尺 → 伍拾 은 우연히 남은 다른 항목의 값, 養奴□□處 → 海金 은 상전이 다른 다른 종).
CROSS_NO_FILL = set("〇元一二三四五六七八九十百千萬億廿卅初壹貳參肆伍陸柒捌玖拾佰仟"
                    "年月日時分寸尺斗升石束負結卜畝反步里間")
STRENGTH = {"high": 0.62, "medium": 0.44, "low": 0.26}
CONF_HIGH, CONF_MID = 0.62, 0.38
FIELD_ORDER = ("original", "read")

_WS = re.compile(r"\s+")
_ANNOT = re.compile(r"\(\?*\)|\(…\)|\(마멸\)|\(훼손\)|…")


def norm(s: str) -> str:
    """비교용 정규화: 모든 공백 제거(한자 문서는 띄어쓰기가 일정하지 않다)."""
    return _WS.sub("", s or "")


def clean_ctx(s: str) -> str:
    """대조용 문맥 정리 — 판독 불확실 표시 `(?)`·`(…)`·`…`는 글자가 아니므로 지운다.

    손상 문서는 거의 모든 줄에 이 표시가 붙어, 지우지 않으면 같은 구절을 맞출 수 없다.
    `□`는 지우지 않는다(손상 글자 자리 — same_char가 '아무 글자'로 대조한다).
    """
    return _ANNOT.sub("", norm(s))


def _strip_annot(s: str) -> tuple[str, list[int]]:
    """주석 표시를 지운 사본과, 사본 글자 → 원문 위치 지도를 만든다."""
    out: list[str] = []
    cmap: list[int] = []
    i = 0
    n = len(s)
    while i < n:
        m = _ANNOT.match(s, i)
        if m:
            i = m.end()
            continue
        out.append(s[i])
        cmap.append(i)
        i += 1
    return "".join(out), cmap


def same_char(a: str, b: str) -> bool:
    """문맥 대조 — 정리된 문맥은 글자 그대로 비교한다( `□`도 한 글자로 본다 )."""
    return a == b


def valid_fill(s: str) -> bool:
    """채울 글자는 한자 또는 한글 음절이어야 한다(구두점·기호·숫자는 후보가 아니다)."""
    if not s:
        return False
    for ch in s:
        o = ord(ch)
        if not (0x4E00 <= o <= 0x9FFF or 0x3400 <= o <= 0x4DBF
                or 0xF900 <= o <= 0xFAFF or 0xAC00 <= o <= 0xD7A3):
            return False
    return True


def cjk_len(s: str) -> int:
    return sum(1 for ch in (s or "") if valid_fill(ch))


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def confidence_of(score: float) -> str:
    if score >= CONF_HIGH:
        return "높음"
    if score >= CONF_MID:
        return "중간"
    if score > 0:
        return "낮음"
    return "없음"


# ---------------------------------------------------------------------------
# 패턴 사전
# ---------------------------------------------------------------------------

def load_patterns(path: str | None) -> dict:
    """references/patterns.md 안의 RULES-JSON 블록을 읽는다."""
    if not path:
        here = os.path.dirname(os.path.abspath(__file__))
        path = os.path.join(here, "..", "references", "patterns.md")
    path = os.path.abspath(path)
    if not os.path.exists(path):
        return {"rules": [], "citations": [], "_path": path, "_error": "패턴 사전을 찾지 못했습니다."}
    with open(path, encoding="utf-8") as f:
        raw = f.read()
    m = re.search(r"<!--\s*RULES-JSON-BEGIN\s*-->(.*?)<!--\s*RULES-JSON-END\s*-->", raw, re.S)
    if not m:
        return {"rules": [], "citations": [], "_path": path, "_error": "RULES-JSON 블록이 없습니다."}
    block = m.group(1)
    block = re.sub(r"^```(?:json)?\s*|\s*```$", "", block.strip(), flags=re.S)
    try:
        data = json.loads(block)
    except json.JSONDecodeError as exc:  # 사전이 깨지면 조용히 넘어가지 않는다
        raise SystemExit(f"패턴 사전 JSON을 읽을 수 없습니다 ({path}): {exc}")
    data["_path"] = path
    return data


# ---------------------------------------------------------------------------
# ⑥ 잔획·부수 단서 (partial_clue) — 부수 번호·총획 사전
# ---------------------------------------------------------------------------

_RADICALS_CACHE: dict | None = None
_STROKE_RE = re.compile(r"(?:총\s*)?(\d{1,2})\s*(?:획|strokes?)", re.I)
_CLUE_SPLIT = re.compile(r"[\s,/·+;|]+")


def load_radicals(path: str | None = None) -> dict:
    """references/radicals.json — 한자→[부수, 총획] 표와 부수 단서 이름표."""
    global _RADICALS_CACHE
    if path is None and _RADICALS_CACHE is not None:
        return _RADICALS_CACHE
    if not path:
        here = os.path.dirname(os.path.abspath(__file__))
        path = os.path.join(here, "..", "references", "radicals.json")
    path = os.path.abspath(path)
    if not os.path.exists(path):
        return {"clues": [], "chars": {}, "_path": path, "_error": "부수 사전을 찾지 못했습니다."}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    data["_path"] = path
    data["_variants"] = {}
    data["_names"] = {}
    for c in data.get("clues") or []:
        for v in [c.get("char")] + list(c.get("variants") or []):
            if v:
                data["_variants"][v] = c
        for n in c.get("names") or []:
            data["_names"][n] = c
    if path is None:
        _RADICALS_CACHE = data
    return data


def parse_clue(raw: str | None, radicals: dict | None = None) -> dict:
    """부분 단서(`氵`, `삼수변`, `氵 10획`, `10획`)를 부수 번호·총획 조건으로 푼다.

    알아보지 못하면 ok=False와 함께 쓸 수 있는 형태를 한국어로 알려 준다(추측해서 끼워 맞추지 않는다).
    """
    radicals = radicals or load_radicals()
    asked = (raw or "").strip()
    out = {"ok": False, "asked": asked, "radical": None, "strokes": None,
           "label": "", "position": "", "note": "", "id": ""}
    if not asked:
        out["note"] = "부분 단서가 비었습니다."
        return out
    if radicals.get("_error"):
        out["note"] = f"{radicals['_error']} — 부수 단서를 쓰지 못했습니다."
        return out
    work = asked
    m = _STROKE_RE.search(work)
    if m:
        out["strokes"] = int(m.group(1))
        if not (1 <= out["strokes"] <= 40):
            out["note"] = f"획수 {out['strokes']}은(는) 1~40 사이로 주세요."
            out["strokes"] = None
            return out
        work = (work[:m.start()] + " " + work[m.end():]).strip()
    tokens = [t for t in _CLUE_SPLIT.split(work) if t]
    clue = None
    rest = []
    for tok in tokens:
        if clue is None and tok in radicals.get("_variants", {}):
            clue = radicals["_variants"][tok]
        elif clue is None and tok in radicals.get("_names", {}):
            clue = radicals["_names"][tok]
        else:
            rest.append(tok)
    if rest:
        out["note"] = (f"부분 단서 '{asked}' 가운데 '{' '.join(rest)}'을(를) 알아보지 못했습니다 — "
                       "부수 글자(예: 氵 亻 訁 辶 日 木 心 艹)나 이름(삼수변·사람인변·책받침·날일·나무목), "
                       "또는 총획(예: 10획)으로 주세요.")
        return out
    if clue is None and out["strokes"] is None:
        out["note"] = (f"부분 단서 '{asked}'을(를) 알아보지 못했습니다 — "
                       "부수 글자(예: 氵 亻 訁 辶 日 木 心 艹)나 이름(삼수변·사람인변·책받침·날일·나무목), "
                       "또는 총획(예: 10획)으로 주세요.")
        return out
    if clue is not None:
        out["radical"] = clue["radical"]
        out["position"] = clue.get("position", "") or ""
        out["id"] = clue.get("id", "")
        variants = clue.get("variants") or []
        names = clue.get("names") or []
        # 쓴 글자가 변형(氵·亻·艹)이면 그 모양의 이름(물수변·사람인변·초두머리)을 보여 준다.
        if clue.get("char") in tokens:
            sym = clue.get("char")
        elif variants:
            sym = variants[0]
        else:
            sym = clue.get("char") or ""
        name = names[0] if names else ""
        if sym in variants:
            shaped = [n for n in names if any(k in n for k in ("변", "머리", "받침"))]
            if shaped:
                name = shaped[0]
        out["label"] = (f"{sym} {name}" if name else sym)
        if out["strokes"]:
            out["label"] += f" · 총 {out['strokes']}획"
    else:
        out["label"] = f"총 {out['strokes']}획"
    out["ok"] = True
    return out


def char_clue_status(ch: str, clue: dict, radicals: dict | None = None) -> bool | None:
    """글자 하나가 단서에 맞는가 — True/False, 표에 없으면 None(모른다고 단정하지 않음)."""
    radicals = radicals or load_radicals()
    info = (radicals.get("chars") or {}).get(ch)
    if not info:
        return None
    if clue.get("radical") is not None and info[0] != clue["radical"]:
        return False
    if clue.get("strokes") is not None and info[1] != clue["strokes"]:
        return False
    return True


def clue_status(text: str, clue: dict, radicals: dict | None = None) -> bool | None:
    """후보 글자(1~3자) 전체가 단서에 맞는가. 한 글자라도 어긋나면 False."""
    if not clue or not clue.get("ok"):
        return None
    unknown = False
    for ch in text or "":
        st = char_clue_status(ch, clue, radicals)
        if st is False:
            return False
        if st is None:
            unknown = True
    return None if unknown else True


def clue_evidence(text: str, clue: dict, radicals: dict | None = None) -> str:
    """보고서에 쓸 ⑥ 근거 한 줄 — 氵(삼수변) 일치 · 海 10획."""
    parts = []
    for ch in text or "":
        info = (radicals or load_radicals()).get("chars", {}).get(ch)
        if info:
            parts.append(f"{ch} {info[1]}획")
    suffix = f" ({', '.join(parts)})" if parts else ""
    return f"{clue.get('label', '')} 일치{suffix}"


def rule_candidates(rule: dict, left: str, right: str, run: int,
                    doc_type: str = "", ko_text: str = "") -> tuple[list[str], str | None]:
    """규칙이 이 빈칸에 적용되면 후보 목록을, 아니면 (빈 목록, None)을 준다.

    `types`가 적힌 규칙은 그 문서 유형에서만 적용한다(v1.1 — 유형 정합 필터).
    유형을 모르는 문서(빈 값)에는 적용한다 — 근거를 모른다고 버리지 않는다.
    `ko_contains`가 적힌 규칙은 문서의 국역·해제에 그 문구가 있을 때만 적용한다(v1.7 ⑩).
    국역이 없거나 그 자리를 `…`로 비워 둔 문서에는 걸리지 않는다.
    """
    lo, hi = rule.get("run", [1, 3])
    if not (lo <= run <= hi):
        return [], None
    if rule.get("types") and doc_type and doc_type not in rule["types"]:
        return [], None
    if rule.get("ko_contains"):
        if not ko_text or not any(s in ko_text for s in rule["ko_contains"]):
            return [], None
    if rule.get("left"):
        if not re.search(r"(?:" + rule["left"] + r")$", left):
            return [], None
    if rule.get("right"):
        if not re.match(r"^(?:" + rule["right"] + r")", right):
            return [], None
    if rule.get("right_contains"):
        if not any(s in right[:8] for s in rule["right_contains"]):
            return [], None
    if "candidates_by_left" in rule:
        cands = rule["candidates_by_left"].get(left[-1:] if left else "")
        if not cands:
            return [], None
    elif "candidates_by_right" in rule:
        cands = rule["candidates_by_right"].get(right[:1])
        if not cands:
            return [], None
    else:
        cands = rule.get("candidates", [])
    cands = [c for c in cands if c and len(c) <= run and valid_fill(c)]
    if not cands:
        return [], None
    return cands, "matched"


# ---------------------------------------------------------------------------
# 코퍼스 (앞뒤 문맥 교차 검색)
# ---------------------------------------------------------------------------

class Corpus:
    """정규화한 문서 텍스트를 한 줄로 이어 붙이고, 2-gram 색인으로 문맥을 찾는다."""

    def __init__(self, entries: list[dict], clean: bool = True):
        self.buf_parts: list[str] = []
        self.info: list[dict] = []
        pos = 0
        for e in entries:
            raw = norm(e.get("text"))
            if not raw:
                continue
            # 대조용으로 `(?)`·`…` 표시를 지운 사본을 쓰고, 위치는 원문으로 되돌릴 수 있게 지도를 남긴다.
            # clean=False 이면 표시를 그대로 둔 '원문 버퍼'가 된다(느슨한 보조 일치용).
            t, cmap = _strip_annot(raw) if clean else (raw, list(range(len(raw))))
            if not t:
                continue
            self.buf_parts.append(t)
            self.info.append({"key": e["key"], "field": e["field"], "start": pos, "length": len(t),
                              "raw": raw, "cmap": cmap})
            pos += len(t)
            self.buf_parts.append("\x00")
            pos += 1
        self.buf = "".join(self.buf_parts)
        self.starts = [i["start"] for i in self.info]
        self.post: dict[str, list[int]] = {}
        buf = self.buf
        for i in range(len(buf) - 1):
            two = buf[i:i + 2]
            if "\x00" in two:
                continue
            self.post.setdefault(two, []).append(i)

    def entry_at(self, pos: int) -> dict | None:
        if not self.info:
            return None
        idx = bisect_right(self.starts, pos) - 1
        if idx < 0:
            return None
        e = self.info[idx]
        if e["start"] <= pos < e["start"] + e["length"]:
            return e
        return None

    def snippet(self, pos: int, fill_len: int, right_len: int, pad: int = 10) -> str:
        """빈칸 자리를 `…`로 표시한 주변 구절 — 원문(표시 그대로)에서 잘라 낸다."""
        e = self.entry_at(pos)
        if not e:
            return ""
        cmap, raw = e["cmap"], e["raw"]
        c0 = pos - e["start"]
        c1 = min(e["length"] - 1, c0 + max(fill_len, 1) - 1)
        o0 = cmap[c0] if 0 <= c0 < len(cmap) else 0
        o1 = cmap[c1] + 1 if 0 <= c1 < len(cmap) else len(raw)
        lo = max(0, o0 - pad)
        hi = min(len(raw), o1 + pad)
        return ("…" if lo > 0 else "") + raw[lo:hi] + ("…" if hi < len(raw) else "")

    def complete(self, left: str, right: str, max_gap: int = 3) -> dict[str, dict[str, dict]]:
        """앞뒤 문맥이 일치하는 다른 자리에서 빈칸을 채울 글자를 찾는다.

        v1.1 — 세 가지를 바꿨다.
          ① 잡음 관용: 문맥의 `(?)`·`(…)`·`…` 표시를 먼저 지운다. 손상 문서는 거의 모든 줄에
             판독 불확실 표시가 붙어 있어, 지우지 않으면 같은 구절을 맞출 수 없다.
          ② 손상 내성: 문맥 속 다른 `□`는 '글자 하나'로 보고 대조한다(양쪽 모두).
          ③ 최장 일치: 앞 문맥 기준점을 잡고, 뒤 문맥은 글자 수를 늘려 가며 가장 길게
             일치하는 경계를 잰다. 예전에는 긴 왼쪽+짧은 오른쪽이 걸리면 바로 돌아가
             다른 조합(짧은 왼쪽+긴 오른쪽)을 보지 못했다.
        """
        lf = clean_ctx(left)[-12:]
        rf = clean_ctx(right)[:12]
        if len(rf) < 2:
            return {}
        if len(lf) >= 2 and lf[-1] not in DEFAULT_BOXES and lf[-2] not in DEFAULT_BOXES:
            return self._scan_complete(lf, rf, max_gap, anchor_side="left")
        if len(rf) >= 3 and rf[0] not in DEFAULT_BOXES and rf[1] not in DEFAULT_BOXES:
            return self._scan_complete(lf, rf, max_gap, anchor_side="right")
        return {}

    def _scan_complete(self, lf: str, rf: str, max_gap: int, anchor_side: str) -> dict[str, dict[str, dict]]:
        buf = self.buf
        out: dict[str, dict[str, dict]] = {}

        def store(fill: str, s: int, g: int, ctx_len: int, rlen: int) -> None:
            e = self.entry_at(s)
            if not e:
                return
            bucket = out.setdefault(fill, {})
            if e["key"] not in bucket:
                bucket[e["key"]] = {"field": e["field"], "snippet": self.snippet(s, g, rlen), "ctx": ctx_len}
            elif bucket[e["key"]]["ctx"] < ctx_len:
                bucket[e["key"]]["ctx"] = ctx_len

        if anchor_side == "left":
            anchor = lf[-2:]
            for p in self.post.get(anchor, ()):
                lmatch = 2
                j, q = len(lf) - 3, p - 1
                while j >= 0 and q >= 0 and same_char(lf[j], buf[q]):
                    lmatch += 1
                    j -= 1
                    q -= 1
                for g in range(1, max_gap + 1):
                    s = p + 2
                    fill = buf[s:s + g]
                    if len(fill) < g or "\x00" in fill or any(b in fill for b in DEFAULT_BOXES):
                        break  # 다음 글자부터 훼손 — 더 긴 후보도 없다
                    if not valid_fill(fill):
                        continue
                    # ① 그대로 맞붙는 자리
                    rmatch, q = 0, s + g
                    while rmatch < len(rf) and q < len(buf) and same_char(rf[rmatch], buf[q]):
                        rmatch += 1
                        q += 1
                    if rmatch >= 2 and lmatch + rmatch >= 4:
                        store(fill, s, g, lmatch + rmatch, rmatch)
                        break
                    # ② 원문 쪽에 글자 하나가 더 남아 있는 자리(삭제 1) — 문맥이 길 때만
                    if lmatch >= 3:
                        rmatch, q = 0, s + g + 1
                        while rmatch < len(rf) and q < len(buf) and same_char(rf[rmatch], buf[q]):
                            rmatch += 1
                            q += 1
                        if rmatch >= 2 and lmatch + rmatch >= 6:
                            store(fill, s, g, lmatch + rmatch, rmatch)
                            break
            return out

        # 오른쪽 기준점 — 앞 문맥이 짧거나 `□`로 시작할 때
        anchor = rf[:2]
        for p in self.post.get(anchor, ()):
            if p + 2 > len(buf):
                continue
            rfix, q = 2, p + 2
            while rfix < len(rf) and q < len(buf) and same_char(rf[rfix], buf[q]):
                rfix += 1
                q += 1
            if rfix < 3:
                continue
            for g in range(1, max_gap + 1):
                s = p - g
                if s < 0:
                    continue
                fill = buf[s:p]
                if len(fill) < g or "\x00" in fill or any(b in fill for b in DEFAULT_BOXES):
                    continue
                if not valid_fill(fill):
                    continue
                lmatch, qq = 0, s - 1
                while lmatch < len(lf) and qq >= 0 and same_char(lf[len(lf) - 1 - lmatch], buf[qq]):
                    lmatch += 1
                    qq -= 1
                # 빈칸 바로 앞 글자가 남아 있으면 반드시 같아야 한다 —
                # `兼□使爲差定事`가 `行節制使爲差定事`(行節制使)에 끌려가지 않게 하는 조건.
                if len(lf) >= 1 and lf[-1] not in DEFAULT_BOXES and lmatch < 1:
                    continue
                if lmatch + rfix < 5:
                    continue
                store(fill, s, g, lmatch + rfix, rfix)
                break
        return out

    def complete_loose(self, left: str, right: str, max_gap: int = 3, clean: bool = True) -> dict[str, dict[str, dict]]:
        """엄격 일치(complete)가 비었을 때만 쓰는 **보조** 일치.

        빈칸 바로 옆이 또 `□`이거나 문맥이 2글자뿐인 자리는 엄격 일치로는 잡히지 않는다.
        그런 자리까지 넓히되, 우연 일치 위험이 커서 결과에 `loose` 표시를 달고 점수를 낮게 묶는다.
        """
        prep = clean_ctx if clean else norm
        lf = prep(left)[-10:]
        rf = prep(right)[:10]
        if len(rf) < 2:
            return {}
        buf = self.buf
        out: dict[str, dict[str, dict]] = {}

        def scan(anchor: str, rlen_fixed: int, gap_after: bool) -> None:
            for p in self.post.get(anchor, ()):
                for g in range(1, max_gap + 1):
                    if gap_after:
                        s = p + len(anchor)
                        fill = buf[s:s + g]
                        tail_start = s + g
                        right_len = rlen_fixed
                    else:
                        s = p - g
                        fill = buf[s:p]
                        tail_start = p
                        right_len = rlen_fixed
                    if s < 0 or len(fill) < g or "\x00" in fill or any(b in fill for b in DEFAULT_BOXES):
                        continue
                    if not valid_fill(fill):
                        continue
                    if right_len and (tail_start + right_len > len(buf) or buf[tail_start:tail_start + right_len] != rf[:right_len]):
                        continue
                    e = self.entry_at(s)
                    if not e:
                        continue
                    bucket = out.setdefault(fill, {})
                    if e["key"] not in bucket:
                        bucket[e["key"]] = {"field": e["field"], "snippet": self.snippet(s, g, max(right_len, 2)),
                                            "ctx": 4, "loose": True}
                    break

        # ① 빈칸 앞 문맥을 기준점으로 (2글자 이상)
        if len(lf) >= 2:
            for rl in range(min(len(rf), 6), 1, -1):
                scan(lf[-2:], rl, True)
                if out:
                    return out
        if len(lf) >= 1:
            for rl in range(min(len(rf), 6), 2, -1):
                scan(lf[-1:], rl, True)
                if out:
                    return out
        # ② 빈칸 뒤 문맥을 기준점으로
        if len(rf) >= 3:
            for rl in range(min(len(rf), 6), 2, -1):
                scan(rf[:rl], 0, False)
                if out:
                    return out
        return out

    def wildcard(self, left: str, right: str, max_gap: int = 2, limit: int = 8) -> dict[str, dict[str, dict]]:
        """한쪽 문맥(3자 이상)만으로 앞/뒤 글자를 훑는다. 확신도가 낮은 보조 근거.

        예: 앞이 `賓客`, 뒤가 `原君者`이고 양쪽을 다 만족하는 구절이 코퍼스에 없을 때,
        `?原君者`만으로 德·綾 같은 봉군 작호 후보를 모은다. 판독 불확실 표시 `(?)`가 문맥을
        덮고 있으면 표시를 지운 사본과 그대로 둔 원본을 **둘 다** 시도한다(v1.1).
        """
        out: dict[str, dict[str, dict]] = {}
        seen = set()
        for lf, rf in ((clean_ctx(left), clean_ctx(right)), (norm(left), norm(right))):
            if (lf, rf) in seen:
                continue
            seen.add((lf, rf))
            self._wild_scan(out, lf[-6:], rf[:6], max_gap, limit)
        return out

    def _wild_scan(self, out: dict, left: str, right: str, max_gap: int, limit: int) -> None:
        buf = self.buf

        def add(fill, pos, glen, rlen):
            if not valid_fill(fill):
                return
            e = self.entry_at(pos)
            if not e:
                return
            bucket = out.setdefault(fill, {})
            if e["key"] not in bucket and len(bucket) < limit:
                bucket[e["key"]] = {"field": e["field"], "snippet": self.snippet(pos, glen, rlen)}

        if len(right) >= 3:
            anchor = right[:3]
            for p in self.post.get(anchor[:2], ()):
                if p + 3 > len(buf) or buf[p:p + 3] != anchor:
                    continue
                for g in range(1, max_gap + 1):
                    st = p - g
                    if st < 0:
                        continue
                    fill = buf[st:p]
                    if len(fill) < g or "\x00" in fill or any(b in fill for b in DEFAULT_BOXES):
                        continue
                    add(fill, st, g, 3)
                    break
        elif len(left) >= 4:
            anchor = left[-3:]
            for p in self.post.get(anchor[:2], ()):
                if p + 3 > len(buf) or buf[p:p + 3] != anchor:
                    continue
                st = p + 3
                for g in range(1, max_gap + 1):
                    fill = buf[st:st + g]
                    if len(fill) < g or "\x00" in fill or any(b in fill for b in DEFAULT_BOXES):
                        break
                    if not valid_fill(fill):
                        break
                    add(fill, st, g, 0)
                    break


# ---------------------------------------------------------------------------
# ⑦ 문서 내부 대조 (v1.4.0) — 같은 문서의 다른 필드·국역·연도가 빈칸을 푼다
# ---------------------------------------------------------------------------

# 연호 원년(서기). patterns.md 1절 표와 같은 값 — ⑦ 연호 연수 계산에 쓴다.
ERAS = (
    ("洪武", 1368), ("萬曆", 1573), ("天啓", 1621), ("崇禎", 1628), ("順治", 1644),
    ("康熙", 1662), ("雍正", 1723), ("乾隆", 1736), ("嘉慶", 1796), ("道光", 1821),
    ("咸豐", 1851), ("同治", 1862), ("光緖", 1875), ("宣統", 1909),
    ("開國", 1392), ("建陽", 1896), ("光武", 1897), ("隆熙", 1907),
)
ERA_NAMES = tuple(n for n, _ in ERAS)
_ERA_ALT = "|".join(sorted(ERA_NAMES, key=len, reverse=True))
HAN_DIGITS = "〇一二三四五六七八九"
_HAN_RUN = "〇元一二十三四五六七八九廿卅百"

INTERNAL_READ = 0.42     # ⑦-a 같은 문서 판독문이 그 글자를 그대로 적은 자리
INTERNAL_FIELD = 0.44    # ⑦-a 본문(원문↔판독) 상호 보완
INTERNAL_TRANS = 0.38    # ⑦-b 국역이 같은 날짜를 숫자로 풀어 적은 자리
INTERNAL_META = 0.34     # ⑦-c 연호 원년 + 문서 연도로 계산한 연수
INTERNAL_AGREE = 0.22    # 서로 다른 근거 두 가지가 같은 글자를 가리킬 때


def han_num(n: int) -> str:
    """1~999 → 한자 숫자(고문서 표기: 10=十, 21=二十一, 504=五百四)."""
    if n is None or n <= 0:
        return ""
    if n < 10:
        return HAN_DIGITS[n]
    if n < 20:
        return "十" + (HAN_DIGITS[n % 10] if n % 10 else "")
    if n < 100:
        t, o = divmod(n, 10)
        return HAN_DIGITS[t] + "十" + (HAN_DIGITS[o] if o else "")
    h, rem = divmod(n, 100)
    s = (HAN_DIGITS[h] if h > 1 else "") + "百"
    if rem:
        s += HAN_DIGITS[rem] if rem < 10 else han_num(rem)
    return s


def han_value(s: str) -> int | None:
    """한자 숫자 문자열 → 값. 알아보지 못하면 None(추측하지 않는다)."""
    total, cur, ok = 0, 0, False
    for ch in s or "":
        if ch in HAN_DIGITS and ch != "〇":
            cur, ok = HAN_DIGITS.index(ch), True
        elif ch == "十":
            total += (cur or 1) * 10
            cur, ok = 0, True
        elif ch == "百":
            total += (cur or 1) * 100
            cur, ok = 0, True
        elif ch == "廿":
            total, cur, ok = total + 20, 0, True
        elif ch == "卅":
            total, cur, ok = total + 30, 0, True
        elif ch == "元":
            cur, ok = 1, True
        else:
            return None
    return total + cur if ok else None


_YEAR_TOK = re.compile(r"(?:(崇禎紀元後|" + _ERA_ALT + r")\s*)?([" + _HAN_RUN + r"□▢]{1,4})年")
_MONTH_TOK = re.compile(r"(閏?)([正" + _HAN_RUN + r"□▢]{1,3})月")
_DAY_TOK = re.compile(r"(초?)([" + _HAN_RUN + r"□▢]{1,4})(日|行)")
_TR_DATE = re.compile(
    r"(\d{1,4})\s*년\s*(?:\(\s*(\d{3,4})\s*\))?\s*"
    r"(?:(\d{1,2})\s*월\s*)?(?:(\d{1,2})\s*일)?")
_TR_MD = re.compile(r"(?<![\d년])(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?")


def _tok_value(body: str) -> int | None:
    if not body or any(b in body for b in DEFAULT_BOXES):
        return None
    if body == "正":
        return 1
    return han_value(body)


def date_tokens(line: str) -> list[dict]:
    """한 줄에서 날짜 토큰(연·월·일)을 뽑는다 — 위치·연호·값·빈칸 수·남은 글자."""
    out = []
    for m in _YEAR_TOK.finditer(line):
        body = m.group(2)
        out.append({"kind": "year", "start": m.start(2), "end": m.end(2), "era": m.group(1) or "",
                    "body": body, "value": _tok_value(body),
                    "boxes": sum(1 for c in body if c in DEFAULT_BOXES)})
    for m in _MONTH_TOK.finditer(line):
        body = m.group(2)
        out.append({"kind": "month", "start": m.start(2), "end": m.end(2), "era": "", "body": body,
                    "value": _tok_value(body),
                    "boxes": sum(1 for c in body if c in DEFAULT_BOXES)})
    for m in _DAY_TOK.finditer(line):
        body = m.group(2)
        out.append({"kind": "day", "start": m.start(2), "end": m.end(2), "era": "", "body": body,
                    "value": _tok_value(body),
                    "boxes": sum(1 for c in body if c in DEFAULT_BOXES)})
    out.sort(key=lambda t: t["start"])
    return out


def fill_for_value(v: int | None, boxes_n: int, body: str = "") -> str:
    """값 → 채울 글자. 날짜틀에 남은 글자가 있으면 그 앞뒤만 채운다(三□十八 · 二十□).

    남은 글자와 어긋나는 값은 버린다 — 틀에 맞추어 글자를 만들지 않는다.
    """
    full = han_num(v) if v else ""
    if not full:
        return ""
    known = "".join(ch for ch in (body or "") if ch not in DEFAULT_BOXES)
    if len(full) == boxes_n:
        return full
    if known and len(full) > boxes_n:
        if full.startswith(known) and len(full) - len(known) == boxes_n:
            return full[len(known):]
        if full.endswith(known) and len(full) - len(known) == boxes_n:
            return full[:len(full) - len(known)]
    return ""


def frame_around(tokens: list[dict], off: int) -> dict | None:
    """빈칸이 속한 날짜틀 — 같은 줄의 연·월·일 토큰을 이어 붙인다."""
    owner = None
    for t in tokens:
        if t["start"] <= off < max(t["end"], t["start"] + 1):
            owner = t
            break
    if not owner:
        return None
    frame = {"year": None, "month": None, "day": None, "comp": owner["kind"]}
    frame[owner["kind"]] = owner
    idx = tokens.index(owner)
    # 앞뒤 토큰을 거리 안에서만 잇는다(다른 줄·다른 날짜와 섞이지 않게).
    def take(kind, order):
        best = None
        seq = tokens[idx + 1:] if order > 0 else list(reversed(tokens[:idx]))
        for t in seq:
            if t["kind"] == kind:
                gap = t["start"] - owner["end"] if order > 0 else owner["start"] - t["end"]
                if -2 <= gap <= 14:
                    best = t
                break
            if order > 0 and t["start"] - owner["end"] > 14:
                break
            if order < 0 and owner["start"] - t["end"] > 14:
                break
        return best
    if owner["kind"] == "year":
        frame["month"] = take("month", 1)
        if frame["month"]:
            base = frame["month"]
            for t in tokens:
                if t["kind"] == "day" and 0 <= t["start"] - base["end"] <= 10:
                    frame["day"] = t
                    break
    elif owner["kind"] == "month":
        frame["year"] = take("year", -1)
        base = owner
        for t in tokens:
            if t["kind"] == "day" and 0 <= t["start"] - base["end"] <= 10:
                frame["day"] = t
                break
    else:
        frame["month"] = take("month", -1)
        if frame["month"]:
            frame["year"] = take("year", -1) if False else None
            for t in tokens[:idx][::-1]:
                if t["kind"] == "year" and 0 <= frame["month"]["start"] - t["end"] <= 14:
                    frame["year"] = t
                    break
    return frame


def _era_start(era: str) -> int | None:
    for name, start in ERAS:
        if era and era.startswith(name):
            return start
    return None


def doc_date_frames(text: str) -> list[dict]:
    """문서 한 필드에서 날짜틀을 모두 뽑는다 — 같은 문서의 판독문·국역 대조용."""
    frames = []
    for line in (text or "").split("\n"):
        toks = date_tokens(line)
        for t in toks:
            if t["kind"] != "year":
                continue
            f = frame_around(toks, t["start"])
            if f:
                frames.append(f)
        if not any(t["kind"] == "year" for t in toks):
            for t in toks:
                if t["kind"] == "month":
                    f = frame_around(toks, t["start"])
                    if f:
                        frames.append(f)
    return frames


def translation_dates(tr: str) -> list[dict]:
    """국역에서 날짜를 뽑는다 — (연수, 서기, 월, 일)."""
    out = []
    for m in _TR_DATE.finditer(tr or ""):
        if not any(m.groups()):
            continue
        out.append({"y": int(m.group(1)) if m.group(1) else None,
                    "gy": int(m.group(2)) if m.group(2) else None,
                    "m": int(m.group(3)) if m.group(3) else None,
                    "d": int(m.group(4)) if m.group(4) else None})
    for m in _TR_MD.finditer(tr or ""):
        out.append({"y": None, "gy": None, "m": int(m.group(1)),
                    "d": int(m.group(2)) if m.group(2) else None})
    return out


def _frame_conflict(frame: dict, era: str, year, month, day, doc_year) -> tuple[bool, int]:
    """날짜틀과 후보 날짜가 어긋나는가 — (어긋남, 맞은 구성요소 수)."""
    hits = 0
    fy = frame["year"]["value"] if frame.get("year") else None
    fm = frame["month"]["value"] if frame.get("month") else None
    fd = frame["day"]["value"] if frame.get("day") else None
    fera = (frame["year"]["era"] if frame.get("year") else "") or ""
    if fy is not None and year is not None:
        if fy != year:
            return True, hits
        hits += 1
    if fm is not None and month is not None:
        if fm != month:
            return True, hits
        hits += 1
    if fd is not None and day is not None:
        if fd != day:
            return True, hits
        hits += 1
    if fera and era and fera != era:
        return True, hits
    if fy is None and fera and doc_year and year is None and frame.get("year") is not None:
        start = _era_start(fera)
        if start:
            hits += 1  # 연호가 같으면 같은 날짜틀로 본다
    return False, hits


def internal_evidence(doc: dict, field: str, left: str, right: str, run: int,
                      raw_line: str, off: int, boxes: str = DEFAULT_BOXES) -> dict[str, list[dict]]:
    """⑦ 같은 문서 안 대조 — 다른 필드(원문↔판독)·국역 날짜·연호+문서 연도.

    돌려주는 값: {채울 글자: [{source, basis, weight}]}. 근거가 서로 어긋나면 아무것도 내지 않는다.
    """
    found: dict[str, list[dict]] = {}

    def add(ch: str, source: str, basis: str, weight: float) -> None:
        if not ch or not valid_fill(ch):
            return
        found.setdefault(ch, []).append({"source": source, "basis": basis, "weight": weight})

    # ⑦-d 전사자가 빈칸 바로 뒤에 적어 둔 괄호 읽기 `(三)` — 그 자체가 그의 판독이다.
    # `(?)`·`(…)`는 읽기가 아니고, 앞 글자에 붙은 `幼(學)`은 빈칸의 읽기가 아니므로 쓰지 않는다.
    m_ann = re.match(r"^\(([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff])\)", clean_ctx(right) if right else "")
    if m_ann:
        ch = m_ann.group(1)
        add(ch, "판독 보조", f"전사자가 빈칸 바로 뒤에 '({ch})'으로 읽기를 적어 두었다", INTERNAL_ANNOT)

    # ⑦-a 다른 필드(원문↔판독)가 같은 자리에 글자를 적었는가 — 날짜가 아닌 자리
    other = doc.get("read" if field == "original" else "original") or ""
    if other:
        ot = clean_ctx(other)
        lf = clean_ctx(left)[-8:]
        rf = clean_ctx(right)[:8]
        hit = None
        for L in range(min(len(lf), 8), 2, -1):
            seg = lf[-L:]
            for m in re.finditer(re.escape(seg), ot):
                s = m.end()
                fill = ot[s:s + run]
                if len(fill) < run or any(b in fill for b in boxes) or not valid_fill(fill):
                    continue
                if rf and not ot[s + run:].startswith(rf[:min(len(rf), 3)]):
                    continue
                hit = (fill, L, ot[max(0, s - 8):s + run + 8])
                break
            if hit:
                break
        if not hit and len(rf) >= 3:
            for L in range(min(len(rf), 8), 2, -1):
                seg = rf[:L]
                for m in re.finditer(re.escape(seg), ot):
                    s = m.start() - run
                    if s < 0:
                        continue
                    fill = ot[s:m.start()]
                    if len(fill) < run or any(b in fill for b in boxes) or not valid_fill(fill):
                        continue
                    if lf and not ot[:s].endswith(lf[-min(len(lf), 4):]):
                        continue
                    hit = (fill, L, ot[max(0, s - 8):s + run + 8])
                    break
                if hit:
                    break
        if hit:
            src = "read" if field == "original" else "original"
            add(hit[0], src,
                f"{src} 필드 같은 자리에 '{hit[0]}' — 「…{hit[2]}…」", INTERNAL_FIELD)

    # ⑦ 날짜틀 — 연·월·일 구성요소를 같은 문서의 판독문·국역·문서 연도로 푼다
    toks = date_tokens(raw_line)
    frame = frame_around(toks, off)
    if not frame:
        return found
    comp = frame["comp"]
    my = frame.get(comp) or {}
    boxes_n = my.get("boxes") or run
    era = (frame.get("year") or {}).get("era") or ""
    fy = (frame.get("year") or {}).get("value")
    fm = (frame.get("month") or {}).get("value")
    fd = (frame.get("day") or {}).get("value")
    doc_year = doc.get("year")
    doc_year = doc_year if isinstance(doc_year, int) else None
    era_year = None
    if era and doc_year:
        start = _era_start(era)
        era_year = doc_year - start + 1 if start else None
    values: list[tuple[str, str, str, float]] = []  # (값, 출처, 근거, 가중)

    def usable(v, n) -> bool:
        return bool(fill_for_value(v, n, my.get("body") or ""))

    # ⑦-b 같은 문서 판독문의 날짜틀 — 남은 구성요소가 모두 맞을 때만
    for f in doc_date_frames(other):
        qy = (f.get("year") or {}).get("value")
        qm = (f.get("month") or {}).get("value")
        qd = (f.get("day") or {}).get("value")
        qera = ((f.get("year") or {}).get("era") or "") if f.get("year") else ""
        if era and qera and era != qera:
            continue
        if fy is not None and qy is not None and fy != qy:
            continue
        if fm is not None and qm is not None and fm != qm:
            continue
        if fd is not None and qd is not None and fd != qd:
            continue
        hits = sum(1 for a, b in ((fy, qy), (fm, qm), (fd, qd)) if a is not None and b is not None)
        v = {"year": qy, "month": qm, "day": qd}[comp]
        if v is None or hits < 1 or not usable(v, boxes_n):
            continue
        src = "read" if field == "original" else "original"
        h = fill_for_value(v, boxes_n, my.get("body") or "")
        values.append((h, f"{src} 날짜", f"{src} 필드의 같은 날짜틀 — {comp}={v}「{h}」", INTERNAL_READ))

    tr_dates = translation_dates(doc.get("translation") or "")
    for e in tr_dates:
        if comp == "year":
            cand = e.get("y")
        elif comp == "month":
            cand = e.get("m")
        else:
            cand = e.get("d")
        if cand is None:
            continue
        # 이 국역 날짜가 같은 날짜인가 — 남은 구성요소끼리 숫자가 맞아야 한다.
        if fy is not None and e.get("y") is not None and fy != e["y"]:
            continue
        if fm is not None and e.get("m") is not None and fm != e["m"]:
            continue
        if fd is not None and e.get("d") is not None and fd != e["d"]:
            continue
        hits = sum(1 for a, b in ((fy, e.get("y")), (fm, e.get("m")), (fd, e.get("d")))
                   if a is not None and b is not None)
        if fy is None and era_year is not None and e.get("y") == era_year:
            hits += 1   # 연호 연수가 맞으면 같은 날짜로 본다
        if e.get("gy") and doc_year and e["gy"] == doc_year:
            hits += 1   # 국역의 서기 표기가 문서 연도와 같다
        if hits < 1:
            continue
        if comp == "day":
            m = re.search(r"([" + _HAN_RUN + r"]+)$", left)
            pre = han_value(m.group(1)) if m else None
            if pre is not None and 0 < cand - pre < 10 and boxes_n == 1:
                values.append((han_num(cand - pre), "국역 날짜",
                               f"국역 '{cand}일' − 앞자리 {pre} = {cand - pre}", INTERNAL_TRANS))
                continue
        if usable(cand, boxes_n):
            label = {"year": "년", "month": "월", "day": "일"}[comp]
            values.append((fill_for_value(cand, boxes_n, my.get("body") or ""), "국역 날짜",
                           f"국역이 같은 날짜를 '{cand}{label}'로 적었다", INTERNAL_TRANS))

    if comp == "year" and era and doc_year and fy is None:
        start = _era_start(era)
        if start:
            v = doc_year - start + 1
            # 같은 날짜(월·일이 맞는 국역 날짜)가 다른 연수를 적으면 이 줄은 그 해가 아니다.
            clash = any(
                (fm is None or e.get("m") is None or fm == e.get("m"))
                and (fd is None or e.get("d") is None or fd == e.get("d"))
                and (e.get("y") is not None and e["y"] != v)
                and (e.get("m") is not None or e.get("d") is not None)
                for e in tr_dates)
            if clash:
                v = None
            if v and 1 <= v <= 400 and usable(v, boxes_n):
                h = fill_for_value(v, boxes_n, my.get("body") or "")
                gy_ok = any(e.get("gy") == doc_year for e in tr_dates)
                agree = any(e.get("y") == v for e in tr_dates)
                values.append((h, "연호·연도",
                               f"연호 {era} 원년 {start} · 문서 연도 {doc_year} → {v}년"
                               + (" · 국역의 서기 표기와 일치" if gy_ok else "")
                               + (" · 국역의 연수와 일치" if agree else ""),
                               INTERNAL_META + (0.06 if (gy_ok or agree) else 0)))

    # 채울 글자마다 근거를 모으고, 출처가 둘 이상이면 서로 같은 글자일 때만 인정한다.
    out: dict[str, list[dict]] = {}
    seen: set[tuple[str, str, str]] = set()
    for ch, source, basis, weight in values:
        if not ch or not valid_fill(ch):
            continue
        key = (ch, source, basis)
        if key in seen:
            continue
        seen.add(key)
        out.setdefault(ch, []).append({"source": source, "basis": basis, "weight": weight})
    for ch, evs in out.items():
        srcs = {e["source"] for e in evs}
        if len(srcs) >= 2:
            evs.append({"source": "대조 일치", "basis": f"서로 다른 근거 {len(srcs)}가지가 모두 '{ch}'",
                        "weight": INTERNAL_AGREE})
    if len(out) > 1:
        for ch in list(out):
            if len({e["source"] for e in out[ch] if e["source"] != "대조 일치"}) < 2:
                out.pop(ch)
    return out


# ---------------------------------------------------------------------------
# ⑧ 동일 편·문서 교차 (v1.5.0) — 같은 문서의 반복어(⑧-c) · 같은 편 다른 문서(⑧-a) · 편 해제(⑧-b)
# ---------------------------------------------------------------------------

_CROSS_HAN = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
_CROSS_TERM = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]{2,}")
CROSS_FIELDS = ("read", "original", "title", "caption", "story", "summary", "note", "translation", "tdesc")
CROSS_EP_FIELDS = ("title", "purpose", "message", "question", "wish", "backstage", "collection", "holder")
# ⑩ 국역·해제 대조 (v1.7.0) — 규칙의 `ko_contains`를 확인할 문서 필드(한국어 서술)
KO_FIELDS = ("translation", "note", "story", "summary", "caption")


def _han_terms(s) -> set:
    if not isinstance(s, str) or not s:
        return set()
    return {m.group(0) for m in _CROSS_TERM.finditer(s)}


def term_pools(docs: list[dict], keys: list[str], episodes: dict | None) -> dict:
    """⑧ 교차용 한자 용어 색인 — 문서 전체 필드(보조 필드 포함)와 편 메타데이터.

    ④ 코퍼스 교차는 문서마다 본문 한 필드(판독이 있으면 판독)만 본다. 그래서 해제·이야기·제목에만
    적힌 완전한 이름/구절, 같은 문서의 다른 구절, 편 해제가 만든 근거는 잡지 못했다. 이 색인이 그 틈을 메운다.
    """
    doc_terms: dict[str, set] = {}
    ep_terms: dict[str, dict[str, set]] = {}
    for i, d in enumerate(docs):
        key = keys[i]
        s: set = set()
        for f in CROSS_FIELDS:
            s |= _han_terms(d.get(f))
        for p in d.get("persons") or []:
            s |= _han_terms(p)
        doc_terms[key] = s
        ep_terms.setdefault(d.get("ep"), {})[key] = s
    meta: dict[str, set] = {}
    for ep, e in (episodes or {}).items():
        s = set()
        for f in CROSS_EP_FIELDS:
            s |= _han_terms((e or {}).get(f))
        meta[ep] = s
    return {"doc": doc_terms, "ep": ep_terms, "meta": meta}


def cross_evidence(key: str, ep, text: str, off: int, run: int, pools: dict | None,
                   boxes: str = DEFAULT_BOXES) -> dict[str, list[dict]]:
    """⑧ 한 자리의 교차 근거 — 빈칸을 품은 한자 덩어리 전체가 다른 곳에 그대로 있을 때만.

    앵커 규칙(∵지 추측 금지)
      · ⑧-c 같은 문서: 앞 글자·뒤 글자가 둘 다 있고 합쳐 3자 이상, 또는 한쪽이 2자 이상
      · ⑧-a 같은 편: 양쪽 문맥(합 3자 이상) + **서로 다른 문서 2건 이상**이 같은 용어를 쓸 때만
        — 서식만 같고 상전·사람이 다른 문서(배지 養奴□□處 ↔ 다른 집 養奴海金處)를 끌어오지 않는다
      · ⑧-b 편 해제: 양쪽 문맥일 때만
      · 채울 글자가 수량·날짜 글자(伍·拾·年·日·尺 …)면 버린다 — 양안의 東西長□拾□尺 같은 빈 자리는
        항목마다 값이 다르므로, 남은 다른 항목의 수치를 가져오면 오답이다
      · 채울 글자가 둘 이상으로 갈리면 아무것도 내지 않는다(예: 盧□□ → 祥憲·道淳)
    날짜틀 안은 ⑦·② 이 다루므로 ⑧을 걸지 않는다(五月□日 → 今 같은 우연 일치 방지).
    """
    if not pools:
        return {}
    s = off
    while s > 0 and text[s - 1] not in boxes and _CROSS_HAN.match(text[s - 1]):
        s -= 1
    e = off + run
    while e < len(text) and text[e] not in boxes and _CROSS_HAN.match(text[e]):
        e += 1
    P, S = text[s:off], text[off + run:e]
    if len(P) + len(S) < 2:
        return {}
    both = bool(P) and bool(S) and len(P) + len(S) >= 3
    one_side = (not P and len(S) >= 2) or (not S and len(P) >= 2)
    if not (both or one_side):
        return {}
    want = len(P) + run + len(S)
    siblings: dict[str, set] = {}
    for k2, t2 in (pools["ep"].get(ep) or {}).items():
        if k2 == key:
            continue
        for t in t2:
            if len(t) == want and t.startswith(P) and t.endswith(S):
                siblings.setdefault(t, set()).add(k2)
    groups: list[tuple[str, list[str]]] = []
    doc_hits = sorted(t for t in (pools["doc"].get(key) or set())
                      if len(t) == want and t.startswith(P) and t.endswith(S))
    if doc_hits:
        groups.append(("same_doc", doc_hits))
    if both:
        # 같은 편 다른 문서 — 문서 2건 이상이 같은 용어를 쓸 때만(서식만 같은 경우를 가른다)
        sib = sorted(t for t, ks in siblings.items() if len(ks) >= 2 and t not in set(doc_hits))
        if sib:
            groups.append(("same_ep", sib))
        meta_hits = sorted(t for t in (pools["meta"].get(ep) or set())
                           if len(t) == want and t.startswith(P) and t.endswith(S))
        if meta_hits:
            groups.append(("ep_meta", meta_hits))
    if not groups:
        return {}
    values = {t[len(P):len(P) + run] for _, found in groups for t in found}
    if len(values) != 1:
        return {}
    ch = next(iter(values))
    if not valid_fill(ch) or any(c in CROSS_NO_FILL for c in ch):
        return {}
    out: dict[str, list[dict]] = {}
    for name, found in groups:
        if name == "same_doc":
            label, term = "같은 문서", found[0]
            weight = CROSS_SAME_DOC if both else CROSS_SAME_DOC_ONE
            basis = f"같은 문서 다른 곳에 '{term}'가 글자 그대로 있다 — 이 자리만 □"
        elif name == "same_ep":
            label, term = "같은 편", found[0]
            weight = CROSS_SAME_EP
            where = " · ".join(sorted(siblings.get(term) or [])[:3])
            basis = f"같은 편 다른 문서 {len(siblings.get(term) or [])}건({where})에 '{term}'가 글자 그대로 있다"
        else:
            label, term = "편 해제", found[0]
            weight = CROSS_EP_META
            basis = f"편 해제·이야기에 '{term}'가 적혀 있다"
        out.setdefault(ch, []).append({"source": label, "basis": basis, "weight": weight, "term": term})
    if len(out) == 1 and len({ev["source"] for ev in out[ch]}) >= 2:
        out[ch].append({"source": "교차 일치", "basis": "서로 다른 출처가 같은 글자를 가리킨다",
                        "weight": CROSS_AGREE, "term": ""})
    return out


# ---------------------------------------------------------------------------
# 분석
# ---------------------------------------------------------------------------

def lacuna_positions(text: str, boxes: str = DEFAULT_BOXES) -> list[dict]:
    pat = re.compile("[" + re.escape(boxes) + "]+")
    items = []
    for m in pat.finditer(text):
        start, end = m.start(), m.end()
        line_no = text.count("\n", 0, start) + 1
        line_start = text.rfind("\n", 0, start) + 1
        line_end = text.find("\n", start)
        if line_end == -1:
            line_end = len(text)
        items.append({
            "offset": start,
            "end": end,
            "run": end - start,
            "line": line_no,
            "line_start": line_start,
            "col": start - line_start + 1,
            "line_text": text[line_start:line_end].strip(),
            "left": norm(text[max(0, start - 40):start])[-16:],
            "right": norm(text[end:end + 40])[:16],
        })
    return items


def parallel_candidates(text: str, offset: int, run: int, boxes: str) -> list[dict]:
    """같은 문서 안에서 길이와 글자가 거의 같은 다른 줄을 대칭 근거로 쓴다."""
    lines = text.split("\n")
    if len(lines) < 2:
        return []
    # 빈칸이 있는 줄 찾기
    acc = 0
    target_idx = None
    target_col = None
    for i, ln in enumerate(lines):
        if acc <= offset < acc + len(ln) + 1:
            target_idx = i
            target_col = offset - acc
            break
        acc += len(ln) + 1
    if target_idx is None:
        return []
    target = lines[target_idx]
    t_norm = norm(target)
    box_norm_pos = len(norm(target[:target_col]))
    out = []
    for j, ln in enumerate(lines):
        if j == target_idx or not ln.strip():
            continue
        o_norm = norm(ln)
        if len(o_norm) != len(t_norm) or len(o_norm) < 2:
            continue
        diffs = [k for k in range(len(t_norm)) if t_norm[k] != o_norm[k]]
        if not diffs or len(diffs) > max(1, len(t_norm) // 12):
            continue
        # 빈칸 자리만 다르고 나머지는 같아야 한다
        if any(not (t_norm[k] in boxes) for k in diffs):
            continue
        cand = o_norm[box_norm_pos:box_norm_pos + run]
        if len(cand) == run and not any(b in cand for b in boxes):
            out.append({"text": cand, "line": j + 1, "source_line": ln.strip()})
    return out


def analyze(docs: list[dict], episodes: dict, patterns: dict, fields: tuple[str, ...],
            boxes: str, max_gap: int, only: dict | None = None,
            corpus_source: list[dict] | None = None, clue: dict | None = None,
            radicals: dict | None = None) -> dict:
    """문서 목록을 훑어 빈칸마다 후보를 낸다.

    corpus_source 를 주면 **분석 대상은 docs 뿐이지만 교차 검색 기준 코퍼스는 corpus_source** 로 만든다.
    임의 텍스트(text=) 추론이 코퍼스 748건을 기준으로 문맥을 찾게 하려고 둔 갈래다(원문 불변은 그대로).
    """
    keys = assign_keys(docs)
    # 1) 코퍼스 구성 (판독이 있으면 판독을, 없으면 원문을 쓴다 — 문서당 한 벌)
    corpus_docs = docs if corpus_source is None else corpus_source
    corpus_keys = keys if corpus_source is None else assign_keys(corpus_docs)
    corpus_entries = []
    for i, d in enumerate(corpus_docs):
        key = corpus_keys[i]
        for f in FIELD_ORDER:
            t = d.get(f) or ""
            if t:
                corpus_entries.append({"key": key, "field": f, "text": t})
                break
    corpus = Corpus(corpus_entries)
    corpus_raw = Corpus(corpus_entries, clean=False)

    # 2) 전거 대조용 작은 코퍼스
    cite_entries = []
    for i, c in enumerate(patterns.get("citations", [])):
        for v in [c["text"]] + list(c.get("variants") or []):
            if v:
                cite_entries.append({"key": f"CITE{i}:{c['source']}", "field": "citation", "text": v})
    cites = Corpus(cite_entries)
    cite_source = {}
    for i, c in enumerate(patterns.get("citations", [])):
        cite_source[f"CITE{i}"] = c["source"]

    # ⑧ 동일 편·문서 교차용 용어 색인 — 분석 대상 코퍼스 전체(보조 필드·편 해제 포함)
    pools = term_pools(corpus_docs, corpus_keys, episodes)

    rules = patterns.get("rules", [])
    documents: dict[str, dict] = {}
    items: list[dict] = []
    rule_usage: dict[str, int] = {}
    evidence_slots = {"idiom": 0, "structural": 0, "citation": 0, "corpus": 0, "parallel": 0,
                      "image": 0, "internal": 0, "cross": 0, "translation": 0}

    for i, d in enumerate(docs):
        key = keys[i]
        ep = episodes.get(d.get("ep")) or {}
        doc_meta = {
            "ep": d.get("ep"),
            "o": d.get("o"),
            "title": d.get("title", ""),
            "type": d.get("type", ""),
            "year": d.get("year"),
            "note": (d.get("note") or "")[:600],
            "viewer": d.get("viewer", ""),
            "iiif": ep.get("iiif", ""),
            "img": d.get("img", ""),
            "lacunae": 0,
            "with_candidate": 0,
        }
        for f in fields:
            text = d.get(f) or ""
            if boxes[0] not in text and not any(b in text for b in boxes):
                continue
            for pos in lacuna_positions(text, boxes):
                if only and not _selected(key, only):
                    continue
                run = pos["run"]
                item = build_item(key, d, f, pos, run, corpus, cites, cite_source, rules,
                                  text, boxes, max_gap, corpus_raw, clue=clue, radicals=radicals, pools=pools)
                if item.get("legend"):
                    # 해설·범례 문구 속 기호만 있는 문서는 '빈칸 문서'로 세지 않는다(v1.6.0)
                    items.append(item)
                    continue
                if not doc_meta["lacunae"]:
                    documents[key] = doc_meta
                doc_meta["lacunae"] += 1
                items.append(item)
                ids = {r["id"] for c in item["candidates"] for r in c["rules"]}
                for rid in ids:
                    rule_usage[rid] = rule_usage.get(rid, 0) + 1
                if any(r.get("evidence_type") == "idiom" for c in item["candidates"] for r in c["rules"]):
                    evidence_slots["idiom"] += 1
                if any(r.get("evidence_type") not in ("idiom", "translation")
                       for c in item["candidates"] for r in c["rules"]):
                    evidence_slots["structural"] += 1
                if any(r.get("evidence_type") == "translation" for c in item["candidates"] for r in c["rules"]):
                    evidence_slots["translation"] += 1
                if any(c["corpus"] for c in item["candidates"]):
                    evidence_slots["corpus"] += 1
                if any(c["citations"] for c in item["candidates"]):
                    evidence_slots["citation"] += 1
                if any(c["parallel"] for c in item["candidates"]):
                    evidence_slots["parallel"] += 1
                if any(c.get("internal") for c in item["candidates"]):
                    evidence_slots["internal"] += 1
                if any(c.get("cross") for c in item["candidates"]):
                    evidence_slots["cross"] += 1
                if item["candidates"]:
                    doc_meta["with_candidate"] += 1
    evidence_slots["image"] = len(items)
    evidence_slots["legend"] = sum(1 for it in items if it.get("legend"))
    if clue and clue.get("ok"):
        real = [it for it in items if not it.get("legend")]
        evidence_slots["clue"] = sum(1 for it in real if it.get("clue_match"))
        evidence_slots["clue_mismatch"] = sum(1 for it in real if it.get("clue_mismatch"))
    return {
        "documents": documents,
        "items": items,
        "rule_usage": rule_usage,
        "evidence_slots": evidence_slots,
    }


def query_text_doc(text: str, doc_type: str = "") -> dict:
    """임의 텍스트 한 건을 코퍼스 문서와 같은 모양으로 감싼다(키는 TEXT#1)."""
    return {"ep": "TEXT", "o": 1, "title": "직접 입력한 한문", "type": doc_type or "", "year": None,
            "read": "", "original": text, "viewer": "", "img": ""}


def analyze_text(text: str, doc_type: str = "", patterns: dict | None = None,
                 ref_docs: list[dict] | None = None, ref_episodes: dict | None = None,
                 boxes: str = DEFAULT_BOXES, max_gap: int = 3, clue: dict | None = None,
                 radicals: dict | None = None) -> dict:
    """id·ep 없이 임의 텍스트만으로 추론한다 — 같은 엔진, 같은 점수, 같은 구조.

    ref_docs 를 주면 그 코퍼스(예: 「고문서 한 장」 748건)의 문맥 대조를 근거로 쓴다.
    주지 않으면 입력 텍스트 한 건만으로 보므로 ① ② 규칙 근거만 남는다.
    """
    patterns = patterns if patterns is not None else load_patterns(None)
    doc = query_text_doc(text, doc_type)
    return analyze([doc], ref_episodes or {}, patterns, ("original",), boxes, max_gap, None,
                   corpus_source=ref_docs, clue=clue, radicals=radicals)


def text_arg_problem(text: str | None) -> str:
    """text 인자의 문제를 한국어 안내 한 줄로 돌려준다(문제가 없으면 빈 문자열)."""
    s = text or ""
    if not s.strip():
        return ('text가 비었습니다 — □(빈칸)를 넣은 한문 한두 줄을 주세요.'
                ' 예: text="陰曆八月二十□行 景孝殿忌辰祭"')
    if len(s) > MAX_QUERY_TEXT:
        return (f'text는 {MAX_QUERY_TEXT:,}자까지입니다 — 받은 값 {len(s):,}자. '
                '문서 한두 줄로 줄이거나, 코퍼스에 있는 문서는 curation_lacuna(id="EP.01#1")처럼 id로 불러 주세요.')
    if not any(b in s for b in DEFAULT_BOXES):
        return ('text에 □(빈칸)가 없습니다 — 추정할 자리가 없어 결과를 낼 수 없습니다. '
                '지워졌거나 읽지 못한 자리를 □로 바꿔 다시 보내 주세요. 예: "陰曆八月二十□行"')
    return ""


def assign_keys(docs: list[dict]) -> list[str]:
    """문서 키를 유일하게 붙인다.

    회차가 없는 옛 문서는 폴더 이름(slug)#순서로 부른다 — MCP 서버의 docRef 와 같은 이름이라
    같은 문서를 두 판(파이썬·JS)이 같은 출처 이름으로 보여 준다. slug 마저 없으면 PS#n.
    """
    keys, used, ps = [], {}, 0
    for d in docs:
        ep = d.get("ep")
        if ep in (None, "", "None"):
            if d.get("slug"):
                k = f"{d.get('slug')}#{d.get('o')}"
            else:
                ps += 1
                k = f"PS#{ps}"
        else:
            k = f"{ep}#{d.get('o')}"
        if k in used:
            used[k] += 1
            k = f"{k}~{used[k]}"
        else:
            used[k] = 0
        keys.append(k)
    return keys


def _selected(key: str, only: dict) -> bool:
    if only.get("doc") and key != only["doc"]:
        return False
    if only.get("ep") and not key.startswith(only["ep"] + "#"):
        return False
    return True


def is_legend(text: str, pos: dict) -> bool:
    """`(… □·(?)는 확인 필요)` 처럼 해설 문구 안에 든 기호는 문서 글자가 아니다."""
    line_start = pos.get("line_start", 0)
    line = text[line_start:line_start + 200]
    idx = pos["offset"] - line_start
    seg = line[:idx]
    if seg.count("(") <= seg.count(")") and seg.count("[") <= seg.count("]"):
        return False
    near = line[max(0, idx - 40): idx + 60]
    return bool(re.search(r"판독|확인\s*필요|흘림|글씨|범례|메모|해설", near))


def build_item(key, d, field, pos, run, corpus, cites, cite_source, rules,
               text, boxes, max_gap, corpus_raw=None, clue=None, radicals=None, pools=None) -> dict:
    left, right = pos["left"], pos["right"]
    radicals = radicals or (load_radicals() if clue else None)
    if is_legend(text, pos):
        return {
            "id": f"{key}:{field}:{pos['offset']}",
            "doc": key, "field": field, "offset": pos["offset"],
            "line": pos["line"], "col": pos["col"], "run": run,
            "left": pos["left"][-12:], "right": pos["right"][:12],
            "snippet": _snippet(text, pos, run),
            "legend": True, "candidates": [],
            "warnings": ["이 □는 문서 본문이 아니라 해설·범례 문구 안의 기호다 — 추정 대상이 아니다."],
            "image": image_refs(d),
        }
    cand_map: dict[str, dict] = {}

    def slot(c: str) -> dict:
        return cand_map.setdefault(c, {"rules": [], "corpus": {}, "cites": {}, "parallel": [], "wildcard": {}, "loose": {}, "internal": [], "cross": []})

    # ⑦ 같은 문서 안 대조 (v1.4.0) — 판독문·국역·연호+문서 연도
    line_end = text.find("\n", pos["offset"])
    if line_end == -1:
        line_end = len(text)
    raw_line = text[pos["line_start"]:line_end]
    for c, evs in internal_evidence(d, field, left, right, run, raw_line,
                                   pos["offset"] - pos["line_start"], boxes).items():
        slot(c)["internal"] = evs

    # ⑧ 같은 문서·같은 편 교차 (v1.5.0) — 날짜틀 안은 ②·⑦ 이 다룬다
    if pools and not frame_around(date_tokens(raw_line), pos["offset"] - pos["line_start"]):
        for c, evs in cross_evidence(key, d.get("ep"), text, pos["offset"], run, pools, boxes).items():
            slot(c)["cross"] = evs

    # ① ② 패턴 규칙
    doc_type = str(d.get("type") or "")
    ko_text = " ".join(str(d.get(f) or "") for f in KO_FIELDS)
    for rule in rules:
        cands, _ = rule_candidates(rule, left, right, run, doc_type, ko_text)
        if not cands:
            continue
        for rank, c in enumerate(cands):
            e = slot(c)
            e["rules"].append((rule, rank))

    # ③ 전거 대조
    cite_hits = cites.complete(left, right, max_gap=min(max_gap, max(1, run)))
    for c, hits in cite_hits.items():
        e = slot(c)
        for k, info in hits.items():
            e["cites"][k] = {"source": cite_source.get(k.split(":")[0], k), "snippet": info["snippet"]}

    # ④ 코퍼스 교차
    corpus_hits = corpus.complete(left, right, max_gap=min(max_gap, max(1, run)))
    for c, hits in corpus_hits.items():
        e = slot(c)
        for k, info in hits.items():
            if k == key:  # 같은 문서의 다른 필드일 수 있으므로 버리지 않고 표시만 한다
                e["corpus"][k + " (같은 문서)"] = info
            else:
                e["corpus"][k] = info

    # ④-b 느슨한 앞뒤 일치 (엄격 일치가 비었을 때만, 우연 일치 위험 표시)
    if not cand_map:
        gap = min(max_gap, max(1, run))
        loose = corpus.complete_loose(left, right, max_gap=gap)
        if not loose and corpus_raw is not None:
            # 표시까지 그대로 둔 원문 버퍼 — 같은 손상 구절이 여러 벌 있는 문서(초안·등본)에서만 걸린다.
            loose = corpus_raw.complete_loose(left, right, max_gap=gap, clean=False)
        ranked_loose = sorted(loose.items(), key=lambda kv: (-len(kv[1]), kv[0]))[:6]
        for c, hits in ranked_loose:
            slot(c)["loose"] = hits

    # ④-c 한쪽 문맥만 맞는 보조 후보 (앞뒤 일치가 없을 때만)
    if not cand_map:
        wild = corpus.wildcard(left, right, max_gap=min(max_gap, max(1, run)))
        ranked = sorted(wild.items(), key=lambda kv: (-len(kv[1]), kv[0]))
        strong = [x for x in ranked if len(x[1]) >= 2]
        ranked = (strong or ranked)[:6]
        for c, hits in ranked:
            e = slot(c)
            for k, info in hits.items():
                e["wildcard"] = e.get("wildcard", {})
                e["wildcard"][k] = info

    # ②-b 같은 문서 병렬 줄
    for pc in parallel_candidates(text, pos["offset"], run, boxes):
        e = slot(pc["text"])
        e["parallel"].append(pc)

    # 점수
    use_clue = bool(clue and clue.get("ok"))
    if use_clue:
        for c, e in cand_map.items():
            e["clue"] = clue_status(c, clue, radicals)
    corpus_cands = [c for c, e in cand_map.items() if e["corpus"]]
    # 만장일치 — 같은 문맥 틀에서 나온 후보 가운데 이 글자를 지지한 문서 비율
    frame_docs = set()
    for e in cand_map.values():
        frame_docs.update(e["corpus"].keys())
    scored = []
    for c, e in cand_map.items():
        s = 0.0
        if e["rules"]:
            best_rule, rank = max(e["rules"], key=lambda rr: STRENGTH.get(rr[0].get("strength", "low"), 0.26))
            s += STRENGTH.get(best_rule.get("strength", "low"), 0.26) / (1 + 0.12 * rank)
        n = len(e["corpus"])
        if n:
            ctx = max((v.get("ctx", 0) for v in e["corpus"].values()), default=0)
            # 일치한 문맥이 길수록 강한 근거 — 8자 이상 0.14, 6자 0.11, 4자 0.07
            per = 0.14 if ctx >= 8 else (0.11 if ctx >= 6 else (0.07 if ctx >= 4 else 0.04))
            s += min(0.32, per * n) + (0.06 if n >= 2 else 0.0)
            if n >= 2 and frame_docs and n / len(frame_docs) >= 0.8:
                s += 0.05  # 같은 틀의 후보가 모두 이 글자를 가리킨다
            if len(corpus_cands) == 1 and n >= 2:
                s += 0.06
        nl = len(e.get("loose") or {})
        if nl:
            s += min(0.16, 0.05 * nl)  # 느슨한 일치 — 우연일 수 있어 낮게 묶는다
        if e["cites"]:
            s += 0.25
        if e.get("internal"):
            by_src: dict[str, float] = {}
            for ev in e["internal"]:
                if ev.get("source") == "대조 일치":
                    continue
                by_src[ev["source"]] = max(by_src.get(ev["source"], 0.0), ev.get("weight", 0.0))
            s += sum(by_src.values())
            if len(by_src) >= 2:
                s += INTERNAL_AGREE
        if e.get("cross"):
            weights = [ev.get("weight", 0.0) for ev in e["cross"] if ev.get("source") != "교차 일치"]
            if weights:
                s += max(weights)
            if any(ev.get("source") == "교차 일치" for ev in e["cross"]):
                s += CROSS_AGREE
        if e["parallel"]:
            s += 0.12
        if e.get("wildcard"):
            s += min(0.20, 0.09 * len(e["wildcard"]))
        if use_clue and e.get("clue") is True:
            s += CLUE_WEIGHT  # ⑥ 잔획·부수 단서가 맞는 글자를 우선 가중
        s = round(min(s, 0.95), 3)
        scored.append({
            "text": c,
            "score": s,
            "confidence": confidence_of(s),
            "rules": [{"id": r["id"], "slot": r.get("slot", ""), "strength": r.get("strength", ""),
                       "basis": r.get("basis", ""), "evidence_type": r.get("evidence_type", "structural")}
                      for r, _ in e["rules"]],
            "corpus": [{"doc": k, "field": v["field"], "snippet": v["snippet"]} for k, v in e["corpus"].items()],
            "wildcard": [{"doc": k, "field": v["field"], "snippet": v["snippet"]} for k, v in e.get("wildcard", {}).items()],
            "loose": [{"doc": k, "field": v["field"], "snippet": v["snippet"]} for k, v in (e.get("loose") or {}).items()],
            "citations": [{"source": v["source"], "snippet": v["snippet"]} for v in e["cites"].values()],
            "parallel": e["parallel"],
            "internal": [{"source": v["source"], "basis": v["basis"]} for v in e.get("internal") or []],
            "cross": [{"source": v["source"], "term": v.get("term", ""), "basis": v["basis"]}
                      for v in e.get("cross") or []],
            "clue_match": (True if e.get("clue") is True else (False if e.get("clue") is False else None)),
        })

    # ⑥-b 단서만 맞는 보조 후보 — 단서에 맞는 후보가 하나도 없고, 코퍼스 한쪽 문맥에 그 글자가 있을 때
    if use_clue and not any(x.get("clue_match") for x in scored):
        for c, hits in _clue_hints(corpus, left, right, clue, radicals, max_gap):
            if any(x["text"] == c for x in scored):
                continue
            s = round(min(CLUE_ONLY_BASE + CLUE_ONLY_PER_DOC * len(hits), 0.22), 3)
            scored.append({
                "text": c, "score": s, "confidence": confidence_of(s),
                "rules": [], "corpus": [],
                "wildcard": [{"doc": k, "field": v["field"], "snippet": v["snippet"]} for k, v in hits.items()],
                "loose": [], "citations": [], "parallel": [], "clue_match": True, "clue_only": True,
            })

    if use_clue:
        # 단서에 맞는 글자를 먼저 — 다른 근거가 강해도 보이는 필획과 어긋나는 후보를 앞세우지 않는다.
        scored.sort(key=lambda x: (0 if x.get("clue_match") else 1, -x["score"], x["text"]))
    else:
        scored.sort(key=lambda x: (-x["score"], x["text"]))

    warnings = [WARNING]
    if run > 1:
        if scored and len(scored[0]["text"]) < run:
            warnings.append(f"빈칸 {run}자 중 {len(scored[0]['text'])}자만 채우는 후보다 — 나머지 자리는 공백·훼손일 수 있다.")
        else:
            warnings.append(f"연속 빈칸 {run}자 — 후보를 붙여 읽기 전에 이미지로 자리 수를 확인한다.")
    if not scored:
        warnings.append("자동 후보 없음 — 이 빈칸은 사람이 원문 이미지를 보고 판독해야 한다.")
    reason = unresolved_reason(d, field, text, pos, run, boxes) if not scored else None
    if pos["line_text"].count("(?)") or "(?)" in text[max(0, pos["offset"] - 3):pos["offset"] + run + 3]:
        warnings.append("원 판독에 (?) 표시가 붙은 자리다 — 판독자도 확신하지 못한 글자다.")
    clue_mismatch = False
    if use_clue:
        if not any(x.get("clue_match") for x in scored):
            clue_mismatch = True
            warnings.append(f"부분 단서 '{clue.get('label', clue.get('asked', ''))}'에 맞는 후보가 없습니다 — "
                            "후보를 단서에 끼워 맞추지 않았습니다. 단서(부수·총획)를 다시 확인하거나, "
                            "원문 이미지에서 필획을 확인한 뒤 후보 없음으로 두세요.")
        elif scored[0].get("clue_only"):
            warnings.append(f"⑥ 단서 '{clue.get('label', '')}'만 맞는 보조 후보다 — 문맥 근거가 얕으니 "
                            "단서 자체가 맞는지 원문 이미지로 확인하세요.")

    return {
        "id": f"{key}:{field}:{pos['offset']}",
        "doc": key,
        "field": field,
        "offset": pos["offset"],
        "line": pos["line"],
        "col": pos["col"],
        "run": run,
        "left": pos["left"][-12:],
        "right": pos["right"][:12],
        "snippet": _snippet(text, pos, run),
        "doc_note_hint": note_hint(d.get("note") or "", pos["left"], pos["right"]),
        "candidates": scored[:5],
        "unresolved_reason": reason,
        "warnings": warnings,
        "image": image_refs(d),
        "clue": {"asked": clue.get("asked", ""), "label": clue.get("label", ""),
                  "radical": clue.get("radical"), "strokes": clue.get("strokes")} if use_clue else None,
        "clue_mismatch": clue_mismatch,
    }


def unresolved_reason(doc: dict, field: str, text: str, pos: dict, run: int,
                      boxes: str = DEFAULT_BOXES) -> dict | None:
    """후보가 하나도 없는 빈칸에 **왜 비었는지**를 붙인다 (v1.6.0).

    억지 추측을 막는 것만으로는 사용자가 "실패"와 "일부러 비움"을 가를 수 없다.
    같은 엔진의 판단 근거를 그대로 문장으로 돌려주어, 사람이 이미지 한 장만 보고
    확인하면 되는 자리와 기계가 넘겨야 하는 자리를 나눈다.
    """
    off = pos["offset"]
    line = pos.get("line_text") or ""
    left = clean_ctx(pos.get("left") or "")
    right = clean_ctx(pos.get("right") or "")
    snip = (text[max(0, off - 12):off] + "□" * run + text[off + run:off + run + 12])
    hang = sum(1 for c in snip if 0xAC00 <= ord(c) <= 0xD7A3)
    han = sum(1 for c in snip if 0x3400 <= ord(c) <= 0x4DBF or 0x4E00 <= ord(c) <= 0x9FFF
              or 0xF900 <= ord(c) <= 0xFAFF)
    if hang >= 3 and hang >= han:
        return {"code": "hangul", "label": REASON_LABEL["hangul"],
                "basis": f"앞뒤 12자에 한글 {hang}자 · 한자 {han}자 — 한글 편지·초서 자리"}

    def adj(s: str, side: str) -> str:
        out = []
        seq = s[::-1] if side == "left" else s
        for c in seq:
            if 0x3400 <= ord(c) <= 0x4DBF or 0x4E00 <= ord(c) <= 0x9FFF or 0xF900 <= ord(c) <= 0xFAFF:
                out.append(c)
            else:
                break
        return "".join(reversed(out)) if side == "left" else "".join(out)

    la, ra = adj(left, "left"), adj(right, "right")
    # 인명·지명 — 성씨 한 글자 + 이름, 또는 동·리·면·산 같은 땅이름 접미가 붙은 자리
    if (la and la[-1] in SURNAMES and len(la) + run <= 4) or (ra and ra[0] in SURNAMES and len(ra) + run <= 3):
        return {"code": "name", "label": REASON_LABEL["name"],
                "basis": f"'{(la + '□' * run + ra)[-10:]}' — 성씨로 시작하는 이름 자리"}
    if re.search(r"[氏奴婢員君公宅洞里面郡縣山江浦寺院村坊居]", right[:2] + left[-2:]):
        return {"code": "name", "label": REASON_LABEL["name"],
                "basis": f"'{(la + '□' * run + ra)[-10:]}' — 사람·땅 이름이 붙는 자리"}
    # 수량·서식 — 날짜틀 안이거나 단위가 바로 뒤에 붙는 자리
    line_start = pos.get("line_start", 0)
    line_end = text.find("\n", off)
    if line_end == -1:
        line_end = len(text)
    raw_line = text[line_start:line_end]
    if frame_around(date_tokens(raw_line), off - line_start) or re.match(
            r"^(束|負|結|斗|升|石|兩|錢|匹|凡事|間|尺|寸|口|里)", right):
        return {"code": "form", "label": REASON_LABEL["form"],
                "basis": f"'{(la + '□' * run + ra)[-10:]}' — 날짜·수량 서식의 빈 자리"}
    # 훼손 과다 — 한 줄에 □·(?)가 몰린 자리
    if line.count("□") + line.count("▢") >= 3 or line.count("(?)") >= 3:
        return {"code": "damage", "label": REASON_LABEL["damage"],
                "basis": f"한 줄에 □ {line.count('□') + line.count('▢')}자 · (?) {line.count('(?)')}곳"}
    # 앵커 없음 — 빈칸 앞뒤에 남은 한자가 1자 이하
    if len(la) + len(ra) <= 1:
        return {"code": "anchor", "label": REASON_LABEL["anchor"],
                "basis": f"남은 한자 앞 {len(la)}자 · 뒤 {len(ra)}자"}
    return {"code": "sparse", "label": REASON_LABEL["sparse"],
            "basis": f"앞 '{la[-6:]}' · 뒤 '{ra[:6]}'"}


def _clue_hints(corpus, left: str, right: str, clue: dict, radicals: dict, max_gap: int) -> list[tuple]:
    """한쪽 문맥만 맞는 후보 가운데 ⑥ 단서(부수·총획)에 맞는 글자만 골라 낸다.

    후보가 하나도 없을 때 억지로 글자를 만들지 않고, 코퍼스에 실제로 쓰인 글자 중에서만 고른다.
    """
    wild = corpus.wildcard(left, right, max_gap=min(max_gap, 2), limit=40)
    out = []
    for c, hits in wild.items():
        if clue_status(c, clue, radicals) is True:
            out.append((c, hits))
    out.sort(key=lambda kv: (-len(kv[1]), kv[0]))
    return out[:6]


def _snippet(text: str, pos: dict, run: int) -> str:
    """빈칸 자리를 ⟦□⟧로 표시한 앞뒤 문맥(같은 줄 안에서)."""
    ls = pos.get("line_start", 0)
    le = text.find("\n", pos["end"])
    if le == -1:
        le = len(text)
    lo = max(ls, pos["offset"] - 18)
    hi = min(le, pos["end"] + 18)
    pre = text[lo:pos["offset"]]
    post = text[pos["end"]:hi]
    return ("…" if lo > ls else "") + pre + "⟦" + "□" * run + "⟧" + post + ("…" if hi < le else "")


NOTE_MARK = re.compile(r"가렸|먹\s*얼룩|먹으로|훼손|판독|결손|번짐|흘림|지워|마모|보입니다")


def note_hint(note: str, left: str, right: str, limit: int = 220) -> str:
    """해제에서 *이* 빈칸을 설명한 문장만 뽑는다(사람이 쓴 근거)."""
    if not note:
        return ""
    toks = [t for t in (left[-4:], left[-3:], left[-2:], right[:2], right[:3], right[:4])
            if t and len(t) >= 2]
    parts = re.split(r"(?<=다\.)\s+|(?<=。)\s*", note)
    picked = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if "□" in p:
            picked.append(p)
        elif any(t in p for t in toks) and NOTE_MARK.search(p):
            picked.append(p)
    return " ".join(picked[:2])[:limit]


def image_refs(d: dict) -> dict:
    ep = d.get("_ep_iiif") or ""
    img = d.get("img") or ""
    refs = {"viewer": d.get("viewer") or "", "canvas": "", "image": ""}
    if ep:
        refs["canvas"] = f"{ep}canvas/{d.get('o')}"
        if img:
            img = re.sub(r"^(?:\./|/)?images?/", "", img.lstrip("/"))
            refs["image"] = ep + img
    return refs


# ---------------------------------------------------------------------------
# 보고서
# ---------------------------------------------------------------------------

def summarize(result: dict, meta: dict) -> dict:
    items = result["items"]
    legend = [it for it in items if it.get("legend")]
    real = [it for it in items if not it.get("legend")]
    runs = {}
    for it in real:
        runs[it["run"]] = runs.get(it["run"], 0) + 1
    conf = {"높음": 0, "중간": 0, "낮음": 0, "없음": 0}
    with_candidate = 0
    reasons: dict[str, int] = {}
    for it in real:
        if it["candidates"]:
            with_candidate += 1
            conf[it["candidates"][0]["confidence"]] += 1
        else:
            conf["없음"] += 1
            code = (it.get("unresolved_reason") or {}).get("code") or "sparse"
            reasons[code] = reasons.get(code, 0) + 1
    return {
        "docs_scanned": meta["docs_scanned"],
        "docs_with_lacunae": len(result["documents"]),
        "docs_with_candidate": sum(1 for v in result["documents"].values() if v["with_candidate"]),
        "lacunae": len(real),
        "boxes": sum(it["run"] for it in real),
        "legend_positions": len(legend),
        "legend_boxes": sum(it["run"] for it in legend),
        "runs": {str(k): v for k, v in sorted(runs.items())},
        "with_candidate": with_candidate,
        "without_candidate": len(real) - with_candidate,
        "confidence": conf,
        "unresolved_reasons": dict(sorted(reasons.items(), key=lambda kv: (-kv[1], kv[0]))),
        "unresolved_reason_labels": {k: REASON_LABEL[k] for k in reasons if k in REASON_LABEL},
        "evidence": result["evidence_slots"],
        "rule_usage": dict(sorted(result["rule_usage"].items(), key=lambda kv: -kv[1])),
    }


def ev_label(ev: dict) -> str:
    """근거 번호 — 규칙의 evidence_type 보다 slot 이 더 정확한 경우가 있다."""
    et = ev.get("evidence_type", "structural")
    slot = ev.get("slot", "") or ""
    if et == "internal":
        return "⑦ 문서 내부 대조"
    if et == "translation":
        return "⑩ 국역·해제 대조"
    if any(k in slot for k in ("날짜", "간지", "수량")):
        return "② 날짜·간지·수량"
    if any(k in slot for k in ("관직", "관제", "관청", "품계", "서식")):
        return "② 관직·관제·정형"
    if et == "citation":
        return "③ 경전·고전 인용"
    if et == "idiom":
        return "① 관용구·서간 투식"
    return "② 날짜·간지·관직·수량"


def render_markdown(result: dict, summary: dict, meta: dict, md_limit: int, md_all: bool) -> str:
    docs = result["documents"]
    items = result["items"]
    out = []
    w = out.append
    w("# 고문서 빈칸(□) 추정 후보 보고서")
    w("")
    w("> **원문 불변 원칙** — 이 보고서는 *추정(가설)*이다. 원문·판독의 `□`를 대체하지 않으며, "
      "전시·간행·연구 인용에는 ⑤ 원문 이미지 대조와 사람 검토가 반드시 앞선다.")
    w("")
    w(f"- 대상: `{meta['curation']}` (sha256 `{meta['sha256'][:16]}…`, 필드 `{meta['fields']}`)")
    w(f"- 도구: `lacuna_infer.py v{VERSION}` · 패턴 사전: `{meta['patterns']}`")
    if meta.get("clue"):
        any_match = any(c.get("clue_match") for it in items for c in it.get("candidates") or [])
        if any_match:
            w(f"- ⑥ 잔획·부수 단서: **{meta['clue'].get('label', '')}** — 단서에 맞는 글자를 후보 앞에 놓았습니다 "
              "(맞는 후보가 없으면 끼워 맞추지 않고 그대로 알립니다).")
        else:
            w(f"- ⑥ 잔획·부수 단서: **{meta['clue'].get('label', '')}** — 단서에 맞는 후보가 없어 "
              "끼워 맞추지 않았습니다. 단서(부수·총획)를 다시 확인하세요.")
    if meta.get("clue_note"):
        w(f"- ⑥ 잔획·부수 단서: {meta['clue_note']}")
    if meta.get("generated_at"):
        w(f"- 생성: {meta['generated_at']}")
    w("")
    w("## 요약")
    w("")
    w("| 항목 | 값 |")
    w("|---|---:|")
    w(f"| 코퍼스 문서 | {summary['docs_scanned']:,} |")
    w(f"| 빈칸이 있는 문서 | {summary['docs_with_lacunae']:,} |")
    w(f"| 문서 본문 빈칸(□) | **{summary['boxes']:,}자** / {summary['lacunae']:,}자리 |")
    for k, v in summary["runs"].items():
        w(f"|　연속 {k}자 묶음 | {v:,} |")
    w(f"| 범례·해설 문구 속 기호 | {summary['legend_boxes']:,}자 / {summary['legend_positions']:,}자리 (추정 대상 아님) |")
    w(f"| 자동 후보가 잡힌 빈칸 | **{summary['with_candidate']:,}** / {summary['lacunae']:,} ({pct(summary['with_candidate'], summary['lacunae'])}) |")
    w(f"| 후보 없음(수동 판독) | {summary['without_candidate']:,} |")
    w(f"| 신뢰도 높음 / 중간 / 낮음 | {summary['confidence']['높음']:,} / {summary['confidence']['중간']:,} / {summary['confidence']['낮음']:,} |")
    w("")
    w("### 근거 유형별 적용")
    w("")
    ev = summary["evidence"]
    w("| 근거 | 적용된 빈칸 | 설명 |")
    w("|---|---:|---|")
    w(f"| ① 관용구·서간 투식 | {ev['idiom']:,} | 伏惟·謹拜·右謹言 등 정형구 |")
    w(f"| ② 날짜·간지·관직·수량·대칭 | {ev['structural']:,} | 연호·일자·육조·단위·60갑자 |")
    w(f"| ③ 경전·고전 인용 대조 | {ev['citation']:,} | patterns.md citations |")
    w(f"| ④ 코퍼스 교차 검색 | {ev['corpus']:,} | 앞뒤(또는 한쪽) 문맥이 일치하는 다른 문서 |")
    w(f"| ⑤ 원문 이미지 위치 제공 | {summary['lacunae']:,} | 모든 빈칸에 viewer·IIIF 캔버스·이미지 |")
    w(f"| ⑦ 문서 내부 대조 | {ev.get('internal', 0):,} | 판독문·국역·연호+문서 연도가 같은 자리를 풀어 준 경우 |")
    w(f"| ⑧ 동일 편·문서 교차 | {ev.get('cross', 0):,} | 빈칸을 품은 한자 덩어리가 같은 문서·같은 편에 그대로 있는 경우 |")
    if meta.get("clue"):
        w(f"| ⑥ 잔획·부수 단서 | {ev.get('clue', 0):,} | {meta['clue'].get('label', '')} — 단서 일치 후보"
          + (f" · 불일치 {ev.get('clue_mismatch', 0)}자리" if ev.get('clue_mismatch') else '') + " |")
    w("")
    if ev["citation"] == 0:
        w("> ③ 전거 대조는 사전에 실린 경전·고전 구절 **안에** 빈칸이 있을 때만 걸린다. "
          "이 코퍼스에서는 그런 자리가 없어 0건이다(전거가 없다는 뜻이 아니라, 빈칸이 인용문 밖에 있다는 뜻).")
        w("")
    if summary["rule_usage"]:
        w("### 많이 걸린 패턴 규칙")
        w("")
        w("| 규칙 | 적용 횟수 |")
        w("|---|---:|")
        for rid, n in list(summary["rule_usage"].items())[:15]:
            w(f"| `{rid}` | {n:,} |")
        w("")

    # 대표 사례
    rep = select_representatives(items, md_limit)
    w(f"## 대표 사례 {len(rep)}건")
    w("")
    if not rep:
        w("자동 후보가 잡힌 빈칸이 없다.")
        w("")
    for i, it in enumerate(rep, 1):
        d = docs.get(it["doc"], {})
        best = it["candidates"][0] if it["candidates"] else None
        w(f"### {i}. `{it['doc']}` — {d.get('title', '')}")
        w("")
        w(f"- 유형 {d.get('type', '') or '—'} · 연도 {d.get('year', '—')} · 빈칸 {it['run']}자 "
          f"(`{it['field']}` {it['line']}번째 줄 {it['col']}번째 글자 · "
          f"{'판독문' if it['field'] == 'read' else '원문'} {it['offset'] + 1}번째 글자부터 {it['run']}글자)")
        w(f"- 문맥: `{it['snippet']}`")
        if it.get("doc_note_hint"):
            w(f"- 해제에 적힌 단서: {it['doc_note_hint']}")
        if best:
            w(f"- 추정: **{best['text']}** — 신뢰도 **{best['confidence']}** (점수 {best['score']})")
            for evd in best["rules"][:2]:
                w(f"  - {ev_label(evd)} `{evd['id']}` ({evd['slot']}): {evd['basis']}")
            if best["corpus"]:
                src = ", ".join(f"`{c['doc']}`" for c in best["corpus"][:5])
                w(f"  - ④ 코퍼스 {len(best['corpus'])}건 일치: {src}")
                w(f"    - 예: `{best['corpus'][0]['snippet']}`")
            if best["citations"]:
                w(f"  - ③ 전거: {best['citations'][0]['source']} — `{best['citations'][0]['snippet']}`")
            if best.get("wildcard"):
                src = ", ".join(f"`{c['doc']}`" for c in best["wildcard"][:5])
                w(f"  - ④-b 한쪽 문맥만 일치(보조) {len(best['wildcard'])}건: {src} — `{best['wildcard'][0]['snippet']}`")
            if best.get("clue_match"):
                w(f"  - ⑥ 잔획·부수 단서: {clue_evidence(best['text'], meta['clue'])}"
                  + (" *(단서만 일치 — 문맥 근거 얕음)*" if best.get("clue_only") else ""))
            if it.get("clue_mismatch"):
                w(f"  - ⑥ 잔획·부수 단서 '{meta['clue'].get('label', '')}'와 맞는 후보가 없습니다 — 끼워 맞추지 않았습니다.")
            if best["parallel"]:
                w(f"  - ②-b 같은 문서 병렬 줄 {len(best['parallel'])}건: `{best['parallel'][0]['source_line']}`")
            if best.get("internal"):
                for iv in best["internal"][:3]:
                    w(f"  - ⑦ {iv['source']}: {iv['basis']}")
            if best.get("cross"):
                for cv in best["cross"][:3]:
                    w(f"  - ⑧ {cv['source']}: {cv['basis']}")
            alts = [c for c in it["candidates"][1:4]]
            if alts:
                w("- 대안: " + ", ".join(f"{c['text']}({c['confidence']})" for c in alts))
            if best.get("image", {}).get("image") or it["image"].get("image"):
                img = best.get("image") or it["image"]
                w(f"- ⑤ 원문 이미지: {img.get('image') or img.get('canvas') or img.get('viewer')}")
        else:
            w("- **자동 후보 없음** — 이미지를 보고 사람이 판독해야 한다.")
            if it["image"].get("viewer"):
                w(f"- ⑤ 원문 뷰어: {it['image']['viewer']}")
            if it.get("legend"):
                w("- 이 기호는 문서 본문이 아니므로 후보를 내지 않는다.")
        w("")

    # 문서별 요약
    w("## 문서별 요약")
    w("")
    w("| 문서 | 제목 | 유형 | 빈칸 | 후보 | 최고 신뢰도 |")
    w("|---|---|---|---:|---:|---|")
    by_doc: dict[str, list] = {}
    for it in items:
        by_doc.setdefault(it["doc"], []).append(it)
    for key in sorted(by_doc, key=doc_sort_key):
        d = docs.get(key, {})
        its = [i for i in by_doc[key] if not i.get("legend")]
        cands = [i for i in its if i["candidates"]]
        top = max((i["candidates"][0]["confidence"] for i in cands), default="없음",
                  key=lambda c: {"높음": 3, "중간": 2, "낮음": 1, "없음": 0}[c])
        if not its:
            continue
        w(f"| `{key}` | {md_escape(d.get('title', ''))[:46]} | {d.get('type', '')} | {len(its)} | {len(cands)} | {top} |")
    w("")

    if md_all:
        w("## 전체 빈칸 목록")
        w("")
        w("| # | 문서 | 줄 | 문맥 | 최우선 후보 | 신뢰도 | 근거 |")
        w("|---:|---|---:|---|---|---|---|")
        for i, it in enumerate(items, 1):
            best = it["candidates"][0] if it["candidates"] else None
            evs = []
            if best:
                if best["rules"]:
                    evs.append("패턴")
                if best["corpus"]:
                    evs.append(f"코퍼스{len(best['corpus'])}")
                if best["citations"]:
                    evs.append("전거")
                if best.get("wildcard"):
                    evs.append(f"부분{len(best['wildcard'])}")
                if best["parallel"]:
                    evs.append("병렬")
            w(f"| {i} | `{it['doc']}` | {it['line']} | {md_escape(it['snippet'])[:40]} | "
              f"{best['text'] if best else '—'} | {best['confidence'] if best else '없음'} | {'·'.join(evs) or '—'} |")
        w("")

    # 수동 판독 대상
    unresolved = [it for it in items if not it["candidates"] and not it.get("legend")]
    w(f"## 수동 판독 대상 ({len(unresolved)}건)")
    w("")
    if unresolved:
        w("| 문서 | 줄 | 문맥 | 원문 이미지 |")
        w("|---|---:|---|---|")
        for it in unresolved[:80]:
            link = it["image"].get("viewer") or it["image"].get("canvas") or ""
            w(f"| `{it['doc']}` | {it['line']} | {md_escape(it['snippet'])[:60]} | {md_link(link)} |")
        if len(unresolved) > 80:
            w(f"| … | | 나머지 {len(unresolved) - 80}건은 JSON의 `candidates: []` 항목 | |")
    else:
        w("없음 — 모든 빈칸에 최소 하나의 후보가 붙었다. 그래도 확정은 아니다.")
    w("")
    w("## 방법과 한계")
    w("")
    w("- ④ 코퍼스 교차는 **앞뒤 8자 문맥**이 같은 다른 문서의 구절을 찾아 빈칸 글자를 제안한다. 문맥이 짧거나 흔한 글자면 후보가 많이 나온다.")
    w("- ⑦ 문서 내부 대조는 같은 문서의 다른 필드만 본다 — 판독문이 같은 자리를 적었는지, 국역이 같은 날짜를 숫자로 풀었는지, 연호 원년과 문서 연도로 연수를 셀 수 있는지. 근거끼리 어긋나면 비운다.")
    w("- ⑧ 동일 편·문서 교차는 빈칸을 품은 한자 덩어리 전체가 같은 문서(⑧-c)·같은 편 다른 문서(⑧-a)·편 해제(⑧-b)에 글자 그대로 있을 때만 걸린다. 앵커가 1자짜리뿐이거나 값이 둘로 갈리면 비운다.")
    w("- ② 패턴은 `references/patterns.md`의 규칙 표와 같은 내용이다. 규칙을 고치면 스크립트 적용도 함께 바뀐다.")
    w("- ③ 전거 대조는 사전에 실린 구절만 본다. 사전에 없는 인용은 사람이 원전을 찾아 대조해야 한다.")
    w("- ⑤ 이미지 판독은 자동화하지 않는다. `높음`도 확정이 아니며, 이미지에서 필획이 확인되기 전에는 `[추정]`으로만 쓴다.")
    w(f"- {WARNING}")
    w("")
    return "\n".join(out)


def md_escape(s: str) -> str:
    return (s or "").replace("|", "\\|").replace("\n", " ")


def md_link(url: str) -> str:
    return f"[열기]({url})" if url else "—"


def pct(a: int, b: int) -> str:
    return f"{a / b * 100:.0f}%" if b else "0%"


def doc_sort_key(key: str):
    m = re.match(r"EP\.(\d+)#(\d+)$", key)
    if m:
        return (0, int(m.group(1)), int(m.group(2)))
    return (1, 0, 0)


def select_representatives(items: list[dict], limit: int) -> list[dict]:
    """점수·근거 다양성·문서 중복을 고려해 대표 사례를 고른다."""
    with_c = [it for it in items if it["candidates"]]
    if not with_c:
        return []
    with_c.sort(key=lambda it: (-it["candidates"][0]["score"], -it["run"], it["doc"]))

    def category(it):
        best = it["candidates"][0]
        if any(r.get("evidence_type") == "idiom" for r in best["rules"]):
            return "idiom"
        if best["rules"]:
            return "structural"
        if best["corpus"]:
            return "corpus"
        if best.get("wildcard"):
            return "wildcard"
        return "other"

    picked, seen_docs = [], set()
    # 1차: 근거 유형마다 하나씩(① 관용구 → ② 구조 → ④ 코퍼스 → ④-b 한쪽 문맥)
    for want in ("idiom", "structural", "corpus", "wildcard"):
        for it in with_c:
            if category(it) == want and it["doc"] not in seen_docs:
                picked.append(it)
                seen_docs.add(it["doc"])
                break
        if len(picked) >= limit:
            return picked
    # 2차: 문서가 겹치지 않게 점수순
    for it in with_c:
        if it["doc"] in seen_docs:
            continue
        picked.append(it)
        seen_docs.add(it["doc"])
        if len(picked) >= limit:
            return picked
    # 3차: 남은 자리는 점수순
    for it in with_c:
        if it in picked:
            continue
        picked.append(it)
        if len(picked) >= limit:
            break
    return picked


# ---------------------------------------------------------------------------
# 실행
# ---------------------------------------------------------------------------

def run(args) -> int:
    patterns = load_patterns(args.patterns)
    if patterns.get("_error"):
        print(f"[경고] {patterns['_error']} — 패턴 없이 코퍼스 교차만 사용합니다.", file=sys.stderr)
    if args.list_rules:
        for r in patterns.get("rules", []):
            print(f"{r['id']:24s} {r.get('slot',''):16s} {r.get('strength',''):7s} {r.get('basis','')}")
        print(f"— 규칙 {len(patterns.get('rules', []))}개, 전거 {len(patterns.get('citations', []))}개")
        return 0

    docs: list[dict] = []
    episodes: dict = {}
    ref_docs: list[dict] | None = None
    meta = {"curation": "", "sha256": "", "fields": "", "patterns": patterns.get("_path", "")}
    docs_scanned = 0
    clue = parse_clue(args.partial_clue) if getattr(args, "partial_clue", None) else None
    radicals = load_radicals() if clue and clue.get("ok") else None
    if clue:
        if clue.get("ok"):
            meta["clue"] = clue
        else:
            meta["clue_note"] = clue.get("note", "")
            print(f"[경고] {clue.get('note', '')}", file=sys.stderr)

    if args.text is not None:
        problem = text_arg_problem(args.text)
        if problem:
            print(problem, file=sys.stderr)
            return 2
        docs = [query_text_doc(args.text, args.doc_type)]
        fields = ("original",)
        docs_scanned = 1
        meta["curation"] = "--text"
        meta["sha256"] = hashlib.sha256(args.text.encode("utf-8")).hexdigest()
        if args.ref_curation:   # 임의 텍스트도 코퍼스 교차(④)를 근거로 쓰게 한다
            with open(args.ref_curation, encoding="utf-8") as f:
                ref = json.load(f)
            ref_docs = ref.get("docs") or []
            episodes = {e.get("ep"): e for e in (ref.get("episodes") or [])}
            meta["ref_corpus"] = os.path.abspath(args.ref_curation)
    else:
        if not args.curation:
            print("--curation 또는 --text 가 필요합니다.", file=sys.stderr)
            return 2
        with open(args.curation, encoding="utf-8") as f:
            payload = json.load(f)
        docs = payload.get("docs") or []
        episodes = {e.get("ep"): e for e in (payload.get("episodes") or [])}
        docs_scanned = len(docs)
        meta["curation"] = os.path.abspath(args.curation)
        meta["sha256"] = sha256_file(args.curation)
        fields = FIELD_ORDER if args.field == "both" else (args.field,)
        for d in docs:  # 문서별 iiif 주소를 미리 붙여 둔다
            ep = episodes.get(d.get("ep")) or {}
            d["_ep_iiif"] = ep.get("iiif", "")
    meta["fields"] = "+".join(fields)

    only = {"doc": args.doc, "ep": args.ep} if (args.doc or args.ep) else None
    if not args.text:
        # 필터가 걸리면 대상 문서만 스캔하되 코퍼스는 전체를 쓴다
        pass
    result = analyze(docs, episodes, patterns, fields, args.boxes, args.max_gap, only,
                     corpus_source=ref_docs, clue=clue, radicals=radicals)
    if args.limit:
        result["items"] = result["items"][:args.limit]
        # 필터된 결과에 맞춰 문서 통계 다시 계산
        keep = {it["doc"] for it in result["items"]}
        result["documents"] = {k: v for k, v in result["documents"].items() if k in keep}

    summary = summarize(result, {"docs_scanned": docs_scanned})
    meta["generated_at"] = None if args.no_timestamp else now_iso()
    payload = {
        "tool": "lacuna_infer",
        "version": VERSION,
        "corpus": {"path": meta["curation"], "sha256": meta["sha256"], "docs": docs_scanned, "fields": meta["fields"]},
        "policy": {
            "original_immutable": True,
            "note": WARNING,
            "no_write_back": "이 도구는 원문 파일을 수정하지 않는다.",
        },
        "summary": summary,
        "documents": result["documents"],
        "items": result["items"],
        "patterns": {"path": meta["patterns"], "rules": len(patterns.get("rules", [])),
                     "citations": len(patterns.get("citations", []))},
        "partial_clue": ({"asked": clue.get("asked"), "ok": True, "label": clue.get("label"),
                          "radical": clue.get("radical"), "strokes": clue.get("strokes")}
                         if clue and clue.get("ok") else
                         ({"asked": clue.get("asked"), "ok": False, "note": clue.get("note", "")}
                          if clue else None)),
    }
    if meta["generated_at"]:
        payload["generated_at"] = meta["generated_at"]

    os.makedirs(args.out, exist_ok=True)
    json_path = os.path.join(args.out, args.json_name)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=1)
        f.write("\n")
    md_path = os.path.join(args.out, args.md_name)
    if not args.json_only:
        md = render_markdown(result, summary, meta, args.md_limit, args.md_all)
        with open(md_path, "w", encoding="utf-8") as f:
            f.write(md)
            f.write("\n")

    print(f"문서 {summary['docs_with_lacunae']:,}/{docs_scanned:,}건, 빈칸 {summary['boxes']:,}자({summary['lacunae']:,}자리), "
          f"후보 {summary['with_candidate']:,}개 "
          f"(높음 {summary['confidence']['높음']}, 중간 {summary['confidence']['중간']}, 낮음 {summary['confidence']['낮음']})")
    print(f"→ {json_path}")
    if not args.json_only:
        print(f"→ {md_path}")
    return 0


def now_iso() -> str:
    import datetime
    return datetime.datetime.now(datetime.timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S %Z")


# ---------------------------------------------------------------------------
# 셀프테스트
# ---------------------------------------------------------------------------

def selftest() -> int:
    import tempfile
    ok = True
    checks = []

    def check(name, cond, detail=""):
        nonlocal ok
        checks.append((name, bool(cond), detail))
        if not cond:
            ok = False

    patterns = load_patterns(None)
    check("패턴 사전 로드", len(patterns.get("rules", [])) >= 10, f"규칙 {len(patterns.get('rules', []))}개")
    check("전거 사전 로드", len(patterns.get("citations", [])) >= 5, f"전거 {len(patterns.get('citations', []))}개")

    docs = [
        {"ep": "EP.01", "o": 1, "title": "가상 차첩", "type": "차첩", "year": 1901,
         "original": "陰曆八月二十□行 景孝殿忌辰祭\n光武五年九月 日", "read": "", "viewer": "", "img": "images/01.jpg"},
        {"ep": "EP.02", "o": 1, "title": "가상 간찰", "type": "간찰", "year": 1901,
         "original": "伏□ 尊照 上狀\n金某 謹拜", "read": "", "viewer": "", "img": ""},
        {"ep": "EP.03", "o": 1, "title": "가상 추증", "type": "추증교지", "year": 1700,
         "original": "贈嘉善大夫 □曹參判兼同知經筵", "read": "", "viewer": "", "img": ""},
        {"ep": "EP.04", "o": 1, "title": "가상 대조문", "type": "차첩", "year": 1910,
         "original": "陰曆八月二十日行 景孝殿忌辰祭", "read": "", "viewer": "", "img": ""},
    ]
    for d in docs:
        d["_ep_iiif"] = "https://example.org/iiif/x/"
    res = analyze(docs, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    items = res["items"]
    check("빈칸 3개 추출", len(items) == 3, f"{len(items)}개")

    def item_of(snippet_part):
        for it in items:
            if snippet_part in it["snippet"].replace("⟦", "").replace("⟧", ""):
                return it
        return None

    it1 = item_of("二十□行")
    check("二十□行 항목", it1 is not None)
    if it1:
        best = it1["candidates"][0]
        check("日 후보", best["text"] == "日", f"최우선 {best['text']} ({best['confidence']})")
        check("日 근거: 패턴+코퍼스",
              any(r["id"] == "day-haeng" for r in best["rules"]) and any("EP.04#1" in c["doc"] for c in best["corpus"]),
              f"rules={[r['id'] for r in best['rules']]} corpus={[c['doc'] for c in best['corpus']]}")
        check("日 신뢰도 높음", best["confidence"] == "높음", best["confidence"])
        check("이미지 주소", "01.jpg" in (it1["image"].get("image") or ""), it1["image"].get("image", ""))

    it2 = item_of("伏□")
    check("伏□ → 惟", it2 is not None and it2["candidates"][0]["text"] == "惟",
          it2["candidates"][0]["text"] if it2 and it2["candidates"] else "없음")

    it3 = item_of("□曹參判")
    check("□曹 → 육조 후보", it3 is not None and {c["text"] for c in it3["candidates"]} >= {"吏", "禮", "兵"},
          ",".join(c["text"] for c in it3["candidates"]) if it3 else "없음")

    # 원문 불변: analyze가 입력 문자열을 바꾸지 않는다
    check("원문 불변", docs[0]["original"].startswith("陰曆八月二十□行"))

    # 결정성: 두 번 돌려 JSON이 같은가
    r1 = analyze(docs, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    r2 = analyze(docs, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    j1 = json.dumps({"d": r1["documents"], "i": r1["items"]}, ensure_ascii=False, sort_keys=True)
    j2 = json.dumps({"d": r2["documents"], "i": r2["items"]}, ensure_ascii=False, sort_keys=True)
    check("결정적 출력", j1 == j2)

    # --text 모드가 같은 결과를 내는가
    with tempfile.TemporaryDirectory() as td:
        p = os.path.join(td, "p.md")
        with open(p, "w", encoding="utf-8") as f:
            f.write("<!-- RULES-JSON-BEGIN -->\n```json\n" + json.dumps(
                {"rules": patterns["rules"], "citations": patterns["citations"]}, ensure_ascii=False) + "\n```\n<!-- RULES-JSON-END -->\n")
        reloaded = load_patterns(p)
        check("패턴 사전 재파싱", len(reloaded["rules"]) == len(patterns["rules"]))

    # ── 임의 텍스트(text=) 추론 — id·ep 없이 같은 엔진으로 ──
    tref = [dict(x) for x in docs]
    t1 = analyze_text("陰曆八月二十□行 景孝殿忌辰祭", "", patterns, tref)
    check("text= 즉시 추론 — 日", len(t1["items"]) == 1 and
          (t1["items"][0]["candidates"] or [{}])[0].get("text") == "日",
          f"{t1['items'][0]['candidates'][0]['text'] if t1['items'] and t1['items'][0]['candidates'] else '없음'}")
    check("text= 코퍼스 교차가 근거로 붙는다",
          any("EP.04#1" in [c["doc"] for c in cand["corpus"]] for cand in t1["items"][0]["candidates"]),
          str([c["doc"] for cand in t1["items"][0]["candidates"] for c in cand["corpus"]]))
    t2 = analyze_text("兼□□使爲差定事", "전령", patterns, tref)
    check("text= + doc_type", (t2["items"][0]["candidates"] or [{}])[0].get("text") == "防禦",
          f"{t2['items'][0]['candidates'][0]['text'] if t2['items'] and t2['items'][0]['candidates'] else '없음'}")
    check("text 빈 값 안내", "비었습니다" in text_arg_problem(""))
    check("text 공백만 안내", "비었습니다" in text_arg_problem("  \n "))
    check("text □ 없음 안내", "□(빈칸)가 없습니다" in text_arg_problem("陰曆八月二十行"))
    check("text 길이 초과 안내", "2,000자까지" in text_arg_problem("□" * (MAX_QUERY_TEXT + 1)))
    check("text 정상은 안내 없음", text_arg_problem("陰曆八月二十□行") == "")
    t1b = analyze_text("陰曆八月二十□行 景孝殿忌辰祭", "", patterns, tref)
    check("text 추론 결정적",
          json.dumps(t1["items"], ensure_ascii=False, sort_keys=True) == json.dumps(t1b["items"], ensure_ascii=False, sort_keys=True))
    check("text 추론 원문 불변", docs[0]["original"].startswith("陰曆八月二十□行") and tref[0]["original"] == docs[0]["original"])

    # ── ⑥ 잔획·부수 단서(partial_clue) ──
    c1 = parse_clue("氵")
    c2 = parse_clue("삼수변")
    c3 = parse_clue("10획")
    c4 = parse_clue("氵 10획")
    c5 = parse_clue("가")
    check("clue 氵 → 물수변(85)", c1["ok"] and c1["radical"] == 85 and ("삼수변" in c1["label"] or "물수변" in c1["label"]), str(c1))
    check("clue 삼수변 = 氵", c2["ok"] and c2["radical"] == 85, str(c2))
    check("clue 10획", c3["ok"] and c3["strokes"] == 10 and c3["radical"] is None, str(c3))
    check("clue 氵+10획", c4["ok"] and c4["radical"] == 85 and c4["strokes"] == 10, str(c4))
    check("clue 모르는 값 안내", (not c5["ok"]) and "알아보지 못했습니다" in c5["note"], c5["note"][:40])
    check("clue 표에 없는 글자는 None(단정 안 함)", char_clue_status("☃", c1) is None)

    base_noclue = analyze_text("陰曆八月二十□行 景孝殿忌辰祭", "", patterns, tref)["items"][0]
    with_day = analyze_text("陰曆八月二十□行 景孝殿忌辰祭", "", patterns, tref, clue=parse_clue("日"))["items"][0]
    check("clue 日 — 단서 일치 표시", bool(with_day["candidates"]) and with_day["candidates"][0].get("clue_match") is True,
          str(with_day["candidates"][0].get("clue_match")) if with_day["candidates"] else "없음")
    check("clue 日 — 점수 가중", bool(with_day["candidates"]) and
          with_day["candidates"][0]["score"] > base_noclue["candidates"][0]["score"],
          f"{with_day['candidates'][0]['score']} > {base_noclue['candidates'][0]['score']}" if with_day["candidates"] else "없음")
    with_water = analyze_text("陰曆八月二十□行 景孝殿忌辰祭", "", patterns, tref, clue=parse_clue("氵"))["items"][0]
    check("clue 氵 — 일치 없으면 불일치로 솔직히", with_water.get("clue_mismatch") is True and
          all(x.get("clue_match") is not True for x in with_water["candidates"]),
          str(with_water.get("clue_mismatch")))
    check("clue 氵 — 끼워 맞추지 않음(후보 글자 그대로)",
          [x["text"] for x in with_water["candidates"]] == [x["text"] for x in base_noclue["candidates"]],
          ",".join(x["text"] for x in with_water["candidates"]))
    stroke1 = analyze_text("崇禎紀元後四乙卯三月□日", "", patterns, tref, clue=parse_clue("1획"))["items"][0]
    check("clue 1획 — 一획 후보를 앞에", bool(stroke1["candidates"]) and stroke1["candidates"][0]["text"] == "一"
          and stroke1["candidates"][0].get("clue_match") is True,
          stroke1["candidates"][0]["text"] if stroke1["candidates"] else "없음")
    check("clue 원문 불변", docs[0]["original"].startswith("陰曆八月二十□行"))

    # ── ⑦ 같은 문서 안 대조 (v1.4) ──
    d7 = [{"ep": "EP.90", "o": 1, "title": "가상 교지", "type": "교지", "year": 1699,
           "original": "康熙□十八年十二月二十四日",
           "read": "康熙三十八年十二月二十四日",
           "translation": "교지. 강희 38년(1699) 12월 24일.", "viewer": "", "img": ""},
          {"ep": "EP.90", "o": 2, "title": "가상 차용증", "type": "차용증", "year": 1906,
           "original": "還報期限은□年□月로定ᄒᆞ되\n丙午九月初三日",
           "read": "還報期限은 … / 丙午九月初三日",
           "translation": "갚을 기한은 ○년 ○월로 정하되. 병오년 9월 초3일.", "viewer": "", "img": ""},
          {"ep": "EP.90", "o": 3, "title": "가상 입안", "type": "입안", "year": 1756,
           "original": "乾隆二十一年□月二十八日",
           "read": "乾隆二十一年八月 日",
           "translation": "건륭 21년(1756) 8월 일.", "viewer": "", "img": ""}]
    for x in d7:
        x["_ep_iiif"] = ""
    r7 = analyze(d7, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    i7 = {it["doc"]: it for it in r7["items"]}
    c1_7 = i7.get("EP.90#1", {}).get("candidates") or [{}]
    check("⑦ 연호+문서 연도 — 康熙□十八年 → 三", c1_7[0].get("text") == "三",
          f"{c1_7[0].get('text')} ({c1_7[0].get('confidence')})")
    check("⑦ 두 근거 일치 — 높음", c1_7[0].get("confidence") == "높음", str(c1_7[0].get("confidence")))
    check("⑦ 판독문·국역 근거가 근거 목록에 남는다",
          len(c1_7[0].get("internal") or []) >= 2, str(c1_7[0].get("internal")))
    c2_7 = i7.get("EP.90#2", {}).get("candidates") or []
    check("⑦ 날짜가 아닌 □年□月 — 국역 다른 날짜로 채우지 않음",
          all(x.get("text") != "九" for x in c2_7), str([x.get("text") for x in c2_7][:3]))
    c3_7 = i7.get("EP.90#3", {}).get("candidates") or [{}]
    check("⑦ 판독문 날짜틀 — 乾隆二十一年□月 → 八", c3_7[0].get("text") == "八", str(c3_7[0].get("text")))
    check("⑦ 날짜 계산 함수", han_num(38) == "三十八" and han_num(504) == "五百四" and han_value("二十七") == 27)
    check("⑦ 남은 글자 맞춤", fill_for_value(38, 1, "□十八") == "三" and fill_for_value(25, 1, "二十□") == "五"
          and fill_for_value(27, 2, "□□") == "",
          f"{fill_for_value(38, 1, '□十八')}/{fill_for_value(25, 1, '二十□')}")
    check("⑦ 원문 불변", d7[0]["original"] == "康熙□十八年十二月二十四日")

    # ── ⑧ 동일 편·문서 교차 (v1.5) ──
    d8 = [{"ep": "EP.91", "o": 1, "title": "가상 약도", "type": "지도", "year": 1900,
           "original": "所有者 金東周 / (지도 안) 崔□□山林",
           "read": "所有者 金東周 / (지도 안) 崔□□山林",
           "note": "이웃 산의 주인은 최□□입니다.", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 2, "title": "가상 약도 2", "type": "지도", "year": 1900,
           "original": "(지도 안) 金東周山林 · 崔漢述山林",
           "read": "(지도 안) 金東周山林 · 崔漢述山林",
           "note": "최한술(崔漢述)의 산이 옆에 있습니다.", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 3, "title": "가상 완문", "type": "완문", "year": 1900,
           "original": "成羣作黨 亂斫松楸 載至灌 / 民之入山 數百年之間 □□松楸 亦已五六次",
           "read": "成羣作黨 亂斫松楸 載至灌 / 民之入山 數百年之間 □□松楸 亦已五六次",
           "note": "", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 4, "title": "가상 노비 명단", "type": "분재기", "year": 1700,
           "original": "二所生 婢後化 年乙亥 / 三所生 婢□化 年癸未",
           "read": "二所生 婢後化 年乙亥 / 三所生 婢□化 年癸未",
           "note": "", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 5, "title": "가상 약도 3", "type": "지도", "year": 1900,
           "original": "(지도 안) 崔漢述山林 · 宋仁學山林",
           "read": "(지도 안) 崔漢述山林 · 宋仁學山林",
           "note": "", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 6, "title": "가상 배지 1", "type": "배지", "year": 1753,
           "original": "養奴海金處 無他 要用所致",
           "read": "養奴海金處 無他 要用所致",
           "note": "상전 조(曹)씨가 양노 해금(海金)에게 써 준 배지입니다.", "translation": "", "viewer": "", "img": ""},
          {"ep": "EP.91", "o": 7, "title": "가상 배지 2", "type": "배지", "year": 1763,
           "original": "養奴□□處 此上典宅以要用所致",
           "read": "養奴□□處 此上典宅以要用所致",
           "note": "상전 김(金)씨가 양노에게 써 준 배지입니다. 종의 이름은 확정하지 못했습니다.",
           "translation": "", "viewer": "", "img": ""}]
    for x in d8:
        x["_ep_iiif"] = ""
    r8 = analyze(d8, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    i8 = {it["doc"]: it for it in r8["items"]}
    c8a = (i8.get("EP.91#1", {}).get("candidates") or [{}])[0]
    check("⑧-a 같은 편 다른 문서 2건 일치 — 崔□□山林 → 漢述", c8a.get("text") == "漢述",
          f"{c8a.get('text')} ({c8a.get('confidence')})")
    check("⑧-a 근거 출처를 남긴다", any(ev.get("source") == "같은 편" for ev in c8a.get("cross") or []),
          str(c8a.get("cross")))
    c8c = (i8.get("EP.91#3", {}).get("candidates") or [{}])[0]
    check("⑧-c 같은 문서 반복어 — □□松楸 → 亂斫", c8c.get("text") == "亂斫", str(c8c.get("text")))
    c8d = i8.get("EP.91#4", {}).get("candidates") or []
    check("⑧-c 앵커 1자뿐 — 이웃 항목 婢後化를 끌어오지 않음",
          all(not x.get("cross") for x in c8d),
          str([(x.get("text"), x.get("cross")) for x in c8d][:3]))
    c8e = i8.get("EP.91#7", {}).get("candidates") or []
    check("⑧-a 서식만 같고 상전·사람이 다른 문서(배지 한 건)는 쓰지 않음",
          all(not x.get("cross") for x in c8e), str([(x.get("text"), x.get("cross")) for x in c8e][:3]))
    check("⑧ 원문 불변", d8[2]["original"].count("□□松楸") == 1 and d8[0]["original"].endswith("崔□□山林"))

    # ── ⑦-d 괄호 판독 보조 · 미해결 이유 분류 · 택일 투식 (v1.6) ──
    d9 = [{"ep": "EP.92", "o": 1, "title": "가상 고신", "type": "고신", "year": 1699,
           "original": "敎旨 昑爲延礽君者 康熙□十八年十二月二十四日",
           "read": "敎旨 昑爲延礽君者 康熙□(三)十八年十二月二十四日",
           "translation": "교지. 금을 연잉군으로 삼는다. 강희 38년(1699) 12월 24일.",
           "note": "", "viewer": "", "img": ""},
          {"ep": "EP.92", "o": 2, "title": "가상 택일기", "type": "혼례택일기", "year": 1800,
           "original": "涓吉 四月初三日 行禮 / □吉 十□月 二十□日 行禮",
           "read": "涓吉 四月初三日 行禮 / □吉 十□月 二十□日 行禮",
           "translation": "", "note": "", "viewer": "", "img": ""},
          {"ep": "EP.92", "o": 3, "title": "가상 한글 편지", "type": "언간", "year": 1890,
           "original": "오ᄂᆞᆯ 일긔ᄂᆞᆫ □□ᄒᆞ여 충졍이 □□",
           "read": "오ᄂᆞᆯ 일긔ᄂᆞᆫ □□ᄒᆞ여 충졍이 □□",
           "translation": "", "note": "", "viewer": "", "img": ""},
          {"ep": "EP.92", "o": 4, "title": "가상 노비안", "type": "노비안", "year": 1700,
           "original": "二所生 婢今今 年癸酉 居□□",
           "read": "二所生 婢今今 年癸酉 居□□",
           "translation": "", "note": "", "viewer": "", "img": ""}]
    for x in d9:
        x["_ep_iiif"] = ""
    r9 = analyze(d9, {}, patterns, ("original", "read"), DEFAULT_BOXES, 3, None)
    i9 = {(it["doc"], it["field"]): it for it in r9["items"]}
    read_item = i9.get(("EP.92#1", "read"))
    c9 = (read_item or {}).get("candidates") or [{}]
    check("⑦-d 괄호 판독 보조 — 판독문 康熙□(三)十八年 → 三", c9[0].get("text") == "三",
          f"{c9[0].get('text')} ({c9[0].get('confidence')})")
    check("⑦-d 근거 출처를 남긴다", any(ev.get("source") == "판독 보조" for ev in c9[0].get("internal") or []),
          str(c9[0].get("internal")))
    orig_item = i9.get(("EP.92#1", "original"))
    check("⑦-d 괄호가 없어도 ⑦-c 연호+연도로 三 — 두 필드 같은 답",
          ((orig_item or {}).get("candidates") or [{}])[0].get("text") == "三",
          str(((orig_item or {}).get("candidates") or [{}])[0].get("text")))
    gy = [it for it in r9["items"] if it["doc"] == "EP.92#2" and "⟦□⟧吉" in it["snippet"]]
    check("택일 투식 涓吉 — □吉 → 涓 (택일기에서만)",
          bool(gy) and (gy[0].get("candidates") or [{}])[0].get("text") == "涓",
          str([(x.get("col"), ((x.get('candidates') or [{}])[0].get('text'))) for x in gy][:2]))
    hang = [it for it in r9["items"] if it["doc"] == "EP.92#3"][0]
    check("미해결 이유 — 한글 편지는 hangul", (hang.get("unresolved_reason") or {}).get("code") == "hangul",
          str(hang.get("unresolved_reason")))
    nm = [it for it in r9["items"] if it["doc"] == "EP.92#4"][0]
    check("미해결 이유 — 사람·땅 이름 자리는 name", (nm.get("unresolved_reason") or {}).get("code") == "name",
          str(nm.get("unresolved_reason")))
    s9 = summarize(r9, {"docs_scanned": len(d9)})
    check("미해결 이유 집계가 합계에 남는다", (s9.get("unresolved_reasons") or {}).get("hangul", 0) >= 1
          and (s9.get("unresolved_reasons") or {}).get("name", 0) >= 1, str(s9.get("unresolved_reasons")))
    check("v1.6 원문 불변", d9[0]["original"] == "敎旨 昑爲延礽君者 康熙□十八年十二月二十四日")

    # ── ⑩ 국역·해제 대조 (v1.7) ──
    d10 = [{"ep": "EP.93", "o": 1, "title": "가상 산송 소지", "type": "소지", "year": 1841,
            "original": "故 同八起之葬 … 許植松□界是乎乃 年久之後",
            "read": "故 同八起之葬 … 許植松□界是乎乃 年久之後",
            "translation": "팔기의 무덤 … 소나무를 심어 경계로 삼게 했으나, 해가 오래 지나면",
            "note": "", "viewer": "", "img": ""},
           {"ep": "EP.93", "o": 2, "title": "가상 소지(국역 비어 있음)", "type": "소지", "year": 1841,
            "original": "許植松□界是乎乃 年久之後",
            "read": "許植松□界是乎乃 年久之後",
            "translation": "… 소나무를 심어 … 했으나",
            "note": "", "viewer": "", "img": ""},
           {"ep": "EP.93", "o": 3, "title": "가상 정사", "type": "정사", "year": 1775,
            "original": "素患宿疾猝然□發留治達夜",
            "read": "素患宿疾猝然□發留治達夜",
            "translation": "본래 앓던 오랜 병이 갑자기 도져 밤새 치료했으나",
            "note": "", "viewer": "", "img": ""},
           {"ep": "EP.93", "o": 4, "title": "가상 유서", "type": "유서", "year": 1612,
            "original": "惟式有予與卿獨斷處□□[置之事 …]",
            "read": "惟式有予與卿獨斷處□□ …",
            "translation": "", "note": "왼쪽 아래가 찢겨 끝부분은 서식으로 보충해 [ ]로 표시했습니다.", "viewer": "", "img": ""}]
    for x in d10:
        x["_ep_iiif"] = ""
    r10 = analyze(d10, {}, patterns, ("original",), DEFAULT_BOXES, 3, None)
    j10 = {(it["doc"], it["field"]): it for it in r10["items"]}
    k10 = (j10.get(("EP.93#1", "original")) or {}).get("candidates") or [{}]
    check("⑩ 국역 대조 — '경계로 삼' → 植松□界 = 爲", k10[0].get("text") == "爲",
          f"{k10[0].get('text')} ({k10[0].get('confidence')})")
    check("⑩ 근거 이름을 ⑩으로 단다", ev_label((k10[0].get("rules") or [{}])[0]) == "⑩ 국역·해제 대조",
          ev_label((k10[0].get("rules") or [{}])[0]))
    check("⑩ 국역이 비면 후보를 내지 않는다",
          not ((j10.get(("EP.93#2", "original")) or {}).get("candidates")),
          str((j10.get(("EP.93#2", "original")) or {}).get("candidates")))
    k10c = (j10.get(("EP.93#3", "original")) or {}).get("candidates") or [{}]
    check("⑩ 국역 대조 — '갑자기 도져' → 猝然□發 = 復", k10c[0].get("text") == "復",
          f"{k10c[0].get('text')} ({k10c[0].get('confidence')})")
    check("⑩ 원문 불변", d10[0]["original"].endswith("許植松□界是乎乃 年久之後"))
    k10d = (j10.get(("EP.93#4", "original")) or {}).get("candidates") or [{}]
    check("⑩ 유서 서식 보충 — [置之事] 앞 □□ = 置之", k10d[0].get("text") == "置之",
          f"{k10d[0].get('text')} ({k10d[0].get('confidence')})")

    for name, passed, detail in checks:
        print(("PASS " if passed else "FAIL ") + name + (f"  [{detail}]" if detail else ""))
    print("SELFTEST " + ("OK" if ok else "FAILED"))
    return 0 if ok else 1


# ---------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(
        description="고문서 훼손 빈칸(□) 추정 후보 생성기 — 원문은 고치지 않는다.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__)
    ap.add_argument("--curation", help="curation.json 경로 (archive-tools-mcp 형식)")
    ap.add_argument("--text", help='한 줄 텍스트 직접 입력 (예: --text "陰曆八月二十□行")')
    ap.add_argument("--doc-type", default="", help="임의 텍스트(--text)의 문서 유형 — 규칙의 types 필터에 쓴다(예: 전령, 간찰)")
    ap.add_argument("--ref-curation", help="--text 의 교차 검색 기준 코퍼스(예: mcp/data/curation.json)")
    ap.add_argument("--doc", help="문서 하나만: EP.02#2")
    ap.add_argument("--ep", help="회차 하나만: EP.136")
    ap.add_argument("--field", default="original", choices=["original", "read", "both"],
                    help="스캔할 필드 (기본 original)")
    ap.add_argument("--boxes", default=DEFAULT_BOXES, help="빈칸 문자 집합 (기본 □▢)")
    ap.add_argument("--max-gap", type=int, default=3, help="코퍼스 교차 시 빈칸 최대 글자 수 (기본 3)")
    ap.add_argument("--out", default="out", help="결과 폴더 (기본 out)")
    ap.add_argument("--json-name", default="lacuna_results.json")
    ap.add_argument("--md-name", default="lacuna_report.md")
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N개 빈칸만 (0=전체)")
    ap.add_argument("--md-limit", type=int, default=14, help="대표 사례 개수")
    ap.add_argument("--md-all", action="store_true", help="Markdown에 전체 빈칸 표 포함")
    ap.add_argument("--json-only", action="store_true")
    ap.add_argument("--patterns", help="patterns.md 경로 (기본 scripts/../references/patterns.md)")
    ap.add_argument("--partial-clue", "--clue", dest="partial_clue",
                    help='잔획·부수 단서 (예: "氵", "삼수변", "氵 10획", "10획") — 맞는 후보를 앞에 놓는다')
    ap.add_argument("--no-timestamp", action="store_true", help="생성 시각을 넣지 않는다(재현 비교용)")
    ap.add_argument("--list-rules", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    return ap


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    if args.selftest:
        return selftest()
    return run(args)


if __name__ == "__main__":
    sys.exit(main())
