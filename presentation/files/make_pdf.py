#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""기획(제안)서·증빙 PDF 조판 — Markdown → A4 PDF.

쓰는 법
  python3 presentation/files/make_pdf.py --doc proposal
  python3 presentation/files/make_pdf.py --doc evidence

- 표지: 제안서는 3D 전시관 장면 한 장(assets/museum_hall.jpg)을 띠로 깔고, 증빙 자료는 제목과 요약 상자를 쓴다.
- 본문: Noto Serif KR 본문 + Noto Sans KR 강조, A4 17mm 여백, 머리글·꼬리글(저자 · 쪽번호 · 자료 기준일).
- 알아보는 Markdown: h1~h4, 문단, 표(|), 인용(>), 목록(-, 1.), 코드블록(```), **강조**, `코드`, [링크](url).
"""
from __future__ import annotations

import argparse
import os
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, CondPageBreak, Frame, Image, KeepTogether, PageBreak,
                                PageTemplate, Paragraph, Spacer, Table, TableStyle)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
FONT_DIR = "/workspace/.fonts"
SERIF_SRC = "/workspace/scratch/og/NotoSerifKR.ttf"

INK = colors.HexColor("#33302A")
GREY = colors.HexColor("#7A7468")
RULE = colors.HexColor("#C9C0AC")
HAIR = colors.HexColor("#D8D2C4")
BEIGE = colors.HexColor("#F5F0E4")
CODEBG = colors.HexColor("#F6F3EA")
ACCENT = colors.HexColor("#8C2F22")

PAGE_W, PAGE_H = A4
LM = RM = 17 * mm
TM = 22 * mm
BM = 18 * mm
AVAIL = PAGE_W - LM - RM

# 표지·꼬리말에 들어가는 값 — fill_and_make_pdf.py 가 build_vars.json 으로 넘긴다.
# (릴리즈가 바뀌면 주소가 바뀌므로, 문서 본문과 표지가 같은 값을 쓰도록 한 곳에서 읽는다)
BV = {"builder": "7cf830", "release": "7cf83047-1370-46f1-b0dc-4749fa73cb73", "date": "12-04", "time": "18:05"}
_vars = os.path.join(HERE, "build_vars.json")
if os.path.exists(_vars):
    with open(_vars, encoding="utf-8") as _f:
        import json as _json
        BV.update(_json.load(_f))
BUILDER_HOST = f"archive-tools-{BV['builder']}.agent.be-myagent.ai"

DOCS = {
    "proposal": {
        "md": "archive_tools_mcp_proposal_v2.md",
        "out": "archive_tools_mcp_proposal_v2.pdf",
        "kicker": "2026 비 마이 에이전트(Be My Agent) 공모전",
        "kicker_right": "기획(제안)서",
        "title": "「고문서 한 장」",
        "subtitle": "읽지 못했던 조선 옛 문서 726건을, 한국어 한 문장으로",
        "tech": "archive-tools 원격 MCP 서버 · 도구 13종 · 읽기 전용 · 빌더 배포 에이전트(claude-opus-5-5) · 1분 체험실(활동지 .doc)",
        "lead": "판독·번역·해제가 붙은 조선시대 고문서 726건을 AI 비서가 한국어 한 문장으로\n꺼내 쓰게 하는 원격 MCP 서버입니다. 설치도 로그인도 없이 주소 하나로 동작하고,\n같은 질문에는 같은 답이 돌아옵니다.",
        "meta": [
            ("팀 이름", "창기창기 (참가자 송창기 · 개인)", "자료 기준일", f"2026-{BV['date']}"),
            ("접수번호", "0381", "운영 엔드포인트", f"https://{BUILDER_HOST}/agent/v1/run"),
            ("제출 마감", "2026-12-12(토) 15:00 (1일 연장)", "문서 번호", "ATC-MCP-2026-02 · REV.10"),
        ],
        "header_left": "「고문서 한 장」 — 2026 비 마이 에이전트 기획(제안)서",
        "header_right": "기획(제안)서",
        "cover_image": "assets/museum_hall.jpg",
        "seal": "古",
    },
    "evidence": {
        "md": "archive_tools_evidence_and_improvements.md",
        "out": "archive_tools_evidence_and_improvements.pdf",
        "header_left": "「고문서 한 장」 — 2026 비 마이 에이전트 증빙·설명 자료",
        "header_right": "증빙·설명 자료",
        "cover_kind": "title",
        "kicker": "2026 비 마이 에이전트(Be My Agent) 공모전",
        "kicker_right": "증빙·설명 자료",
        "cover_stats": [("726", "판독·번역 문서"), ("668,064", "새로 쓴 한국어(자)"), ("13", "새로 만든 MCP 도구"), ("2,934", "실행 · 실패 0")],
        "cover_contents": [
            ("1", "한눈에 — 이 문서가 답하는 네 가지"),
            ("2", "외부 데이터 — 쓴 것과 새로 만든 것"),
            ("3", "외부 코드·도구·서비스 사용 내역"),
            ("4", "우리가 만든 것의 라이선스"),
            ("5", "기존 작품 — 공고 이전에 이미 있던 것"),
            ("6", "이번에 새로 구현·개선한 부분"),
            ("7", "무엇이 '기존'이고 무엇이 '개선'인가"),
            ("8", "재현·확인 절차 · 자주 받는 질문"),
            ("9", "최종 실측 (2026-12-02 · 12-10 운영 기준)"),
            ("10", "문의 · 제출 전 최종 점검표"),
        ],
    },
}
AUTHOR = "송창기 · 팀 창기창기"
DATE = f"자료 기준일 2026-{BV['date']}"


def fonts():
    pdfmetrics.registerFont(TTFont("Serif", SERIF_SRC))
    pdfmetrics.registerFont(TTFont("Sans", f"{FONT_DIR}/NotoSansKR-400.ttf"))
    pdfmetrics.registerFont(TTFont("SansM", f"{FONT_DIR}/NotoSansKR-500.ttf"))
    pdfmetrics.registerFont(TTFont("SansB", f"{FONT_DIR}/NotoSansKR-700.ttf"))
    # 한국어 Noto에 없는 한자(查·羣 등)만 받치는 대체 글꼴 — 두부(□) 대신 같은 글자를 그린다
    pdfmetrics.registerFont(TTFont("Han", "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", subfontIndex=0))
    pdfmetrics.registerFontFamily("Sans", normal="Sans", bold="SansB", italic="Sans", boldItalic="SansB")
    pdfmetrics.registerFontFamily("Serif", normal="Serif", bold="SansB", italic="Serif", boldItalic="SansB")


def styles():
    s = {}
    s["h1"] = ParagraphStyle("h1", fontName="Serif", fontSize=21, leading=30, textColor=INK, spaceAfter=6)
    s["h2"] = ParagraphStyle("h2", fontName="SansB", fontSize=12.6, leading=18, textColor=INK,
                             spaceBefore=15, spaceAfter=5, keepWithNext=1)
    s["h3"] = ParagraphStyle("h3", fontName="SansB", fontSize=10.2, leading=15.4, textColor=INK,
                             spaceBefore=10, spaceAfter=3, keepWithNext=1)
    s["h4"] = ParagraphStyle("h4", fontName="SansM", fontSize=9.4, leading=14.4, textColor=GREY,
                             spaceBefore=8, spaceAfter=2, keepWithNext=1)
    s["body"] = ParagraphStyle("body", fontName="Serif", fontSize=9.5, leading=15.6, textColor=INK,
                               spaceAfter=5, alignment=TA_LEFT, wordWrap="CJK")
    s["lead"] = ParagraphStyle("lead", fontName="Serif", fontSize=10.3, leading=17, textColor=INK,
                               spaceAfter=7, wordWrap="CJK")
    s["cell"] = ParagraphStyle("cell", fontName="Serif", fontSize=8.5, leading=12.6, textColor=INK,
                               wordWrap="CJK", splitLongWords=1)
    s["cellh"] = ParagraphStyle("cellh", fontName="SansB", fontSize=8.4, leading=12.2, textColor=INK,
                                wordWrap="CJK", splitLongWords=1)
    s["quote"] = ParagraphStyle("quote", fontName="Serif", fontSize=9.2, leading=15, textColor=INK, wordWrap="CJK")
    s["code"] = ParagraphStyle("code", fontName="Sans", fontSize=7.7, leading=11.4, textColor=colors.HexColor("#2B2A26"),
                               wordWrap="CJK")
    s["pull"] = ParagraphStyle("pull", fontName="Serif", fontSize=13.2, leading=23, textColor=INK,
                               spaceBefore=6, spaceAfter=8, leftIndent=16*mm, rightIndent=16*mm,
                               alignment=1, wordWrap="CJK")
    s["figcap"] = ParagraphStyle("figcap", fontName="Sans", fontSize=7.6, leading=11.6, textColor=GREY, wordWrap="CJK")
    s["bullet"] = ParagraphStyle("bullet", parent=s["body"], leftIndent=11, bulletIndent=2, spaceAfter=2)
    s["statcard"] = ParagraphStyle("statcard", fontName="Sans", fontSize=8.0, leading=12.5, textColor=INK, wordWrap="CJK")
    return s


def inline(text: str) -> str:
    """`**굵게**`, `` `코드` ``, `[이름](주소)` → reportlab 마크업."""
    t = (text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))
    # 폰트에 없는 대괄호 표시(⟦⟧)는 CJK 괄호로 옮긴다 — PDF에서 두부(□)로 떨어지지 않게
    t = t.replace("⟦", "【").replace("⟧", "】")
    for ch in ("查", "羣"):
        if ch in t:
            t = t.replace(ch, f'<font name="Han">{ch}</font>')
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<link href="\2" color="#2B4A63">\1</link>', t)
    t = re.sub(r"`([^`]+)`", r'<font name="Sans">\1</font>', t)
    t = re.sub(r"\*\*([^*]+)\*\*", r'<font name="SansB">\1</font>', t)
    t = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"\1", t)
    return t


def stats_cards(spec: str, sty, avail):
    """`<!-- stats: 726|문서(건) ; 131|소장처 ; 13|도구 -->` → 핵심 수치 카드 한 줄."""
    items = []
    for part in spec.split(";"):
        part = part.strip()
        if not part:
            continue
        val, _, label = part.partition("|")
        items.append((val.strip(), label.strip()))
    if not items:
        return None
    n = len(items)
    gap = 6
    w = (avail - gap * (n - 1)) / n
    cells, style = [], []
    for k, (val, label) in enumerate(items):
        inner = (f'<font name="SansB" size="16.5" color="#33302A">{inline(val)}</font>'
                 f'<br/><font name="Sans" size="7.4" color="#7A7468">{inline(label)}</font>')
        cells.append(Paragraph(inner, sty["statcard"]))
        style.append(("LINEABOVE", (k, 0), (k, 0), 2.0, ACCENT))
        style.append(("BACKGROUND", (k, 0), (k, 0), colors.HexColor("#FAF6EA")))
        style.append(("LEFTPADDING", (k, 0), (k, 0), 8))
        style.append(("RIGHTPADDING", (k, 0), (k, 0), 6))
        style.append(("TOPPADDING", (k, 0), (k, 0), 8))
        style.append(("BOTTOMPADDING", (k, 0), (k, 0), 8))
    t = Table([cells], colWidths=[w] * n, rowHeights=None)
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")] + style))
    return KeepTogether([Spacer(1, 4), t, Spacer(1, 10)])


def parse_table(lines, sty, avail, cols=None):
    rows, aligns = [], None
    for ln in lines:
        if re.match(r"^\|[\s:\-|]+\|$", ln.strip()):
            aligns = [("right" if c.strip().endswith(":") else "left") for c in ln.strip().strip("|").split("|")]
            continue
        cells = [c.strip() for c in ln.strip().strip("|").split("|")]
        rows.append(cells)
    if not rows:
        return None
    head, body = rows[0], rows[1:]
    ncol = max(len(r) for r in rows)
    head = head + [""] * (ncol - len(head))
    grid = []
    for r in body:
        r = r + [""] * (ncol - len(r))
        grid.append([Paragraph(inline(c), sty["cell"]) for c in r])
    header = [Paragraph(inline(c), sty["cellh"]) for c in head]
    # 열 너비 — 가장 긴 낱말이 잘리지 않을 만큼은 주고, 남는 폭은 글자 수에 비례해 나눈다
    import math
    # 셀 좌우 여백(5+5)보다 넉넉해야 가장 긴 낱말이 줄 안에서 잘리지 않는다.
    # (pad < 여백 합 이면 '운영 엔드포인/트'처럼 낱말 중간에서 끊긴다)
    pad = 16.0
    need, weight = [], []
    for i in range(ncol):
        longest = 6.0
        for r in [head] + body:
            cell = str(r[i]) if i < len(r) else ""
            for tok in cell.replace("/", "/ ").split():
                longest = max(longest, pdfmetrics.stringWidth(tok, "Sans", 7.6))
        need.append(min(longest + pad, avail * 0.42))
        weight.append(max(len(str(r[i])) for r in [head] + body if i < len(r)) or 4)
    # 좁은 라벨 열도 두세 글자에서 끊기지 않도록 바닥 폭을 준다
    floor = min(78.0, avail / ncol * 0.62)
    need = [max(v, floor) for v in need]
    if sum(need) > avail:                      # 바닥 폭 합이 넘치면 비례 축소
        k = avail / sum(need)
        need = [v * k for v in need]
    spare = max(0.0, avail - sum(need))
    totw = sum(weight) or 1
    widths = [need[i] + spare * weight[i] / totw for i in range(ncol)]
    if cols and len(cols) == ncol:
        tot = float(sum(cols)) or 1.0
        widths = [avail * c / tot for c in cols]
    t = Table([header] + grid, colWidths=widths, repeatRows=1)
    style = [
        ("BACKGROUND", (0, 0), (-1, 0), BEIGE),          # 머리행 — 한지색 띠
        ("LINEABOVE", (0, 0), (-1, 0), 1.1, INK),
        ("LINEBELOW", (0, 0), (-1, 0), 0.7, INK),
        ("LINEBELOW", (0, -1), (-1, -1), 0.6, INK),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5.0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5.0),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]
    for i in range(1, len(body)):
        if i % 2 == 0:
            style.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#FCFAF4")))  # 얼룩줄
        style.append(("LINEBELOW", (0, i), (-1, i), 0.3, HAIR))
    t.setStyle(TableStyle(style))
    # 머리행 + 첫 두 줄은 함께 — 표가 쪽 끝에서 머리만 남고 잘리지 않게
    return t



def _wrap(text, font, size, width):
    """한글 문장을 주어진 폭에 맞춰 줄로 나눈다(공백 기준, 길면 글자 단위)."""
    out, cur = [], ""
    for word in str(text).split(" "):
        trial = (cur + " " + word).strip()
        if pdfmetrics.stringWidth(trial, font, size) <= width:
            cur = trial
            continue
        if cur:
            out.append(cur)
        cur = ""
        for ch in word:
            if pdfmetrics.stringWidth(cur + ch, font, size) <= width:
                cur += ch
            else:
                out.append(cur)
                cur = ch
    if cur:
        out.append(cur)
    return out


def _fit(canv, text, size, width):
    """주어진 폭에 들어가도록 글자 크기를 줄인다(넘침 방지)."""
    t = text
    while size > 5.4 and pdfmetrics.stringWidth(t, "Sans", size) > width:
        size -= 0.2
    canv.setFont("Sans", size)
    return t


def _fold_directives(lines):
    """`<!-- pull: … -->`·`<!-- wide: … -->`·`<!-- fig N … -->` 를 한 줄 지시자로 접는다."""
    out, i = [], 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith("<!--") and not s.endswith("-->"):
            buf = [s]
            j = i + 1
            while j < len(lines) and not lines[j].strip().endswith("-->"):
                buf.append(lines[j].strip())
                j += 1
            if j < len(lines):
                buf.append(lines[j].strip())
            out.append(" ".join(buf))
            i = j + 1
            continue
        out.append(lines[i])
        i += 1
    return out


def _directive(text):
    m = re.match(r"^<!--\s*(pull|wide|fig)\s*:?\s*(.*?)\s*-->$", text.strip(), re.S)
    if not m:
        return None, None
    return m.group(1), m.group(2)



def _figure_block(payload, kind, sty, cfg):
    """그림 지시자 → 이미지(있으면) + 캡션. 그림 파일이 없으면 캡션만 남긴다."""
    body = re.sub(r"^\s*\d+\s*", "", payload) if kind == "fig" else payload
    pairs = []
    for m in re.finditer(r"(assets/[^\s|]+)\s*\|\s*(.*?)(?=\s*assets/|$)", body, re.S):
        pairs.append((m.group(1).strip(), re.sub(r"\s+", " ", m.group(2)).strip()))
    if not pairs:
        pairs = [("", re.sub(r"\s+", " ", body).strip())]
    n = max(1, len(pairs))
    have = [path and os.path.exists(os.path.join(HERE, path)) for path, _ in pairs]
    if not any(have):
        # 그림 파일이 없으면 캡션만 — 좁은 여러 칸 대신 한 줄씩 세로로 쌓는다
        blocks = [Paragraph(inline(cap), sty["figcap"]) for _, cap in pairs if cap]
        return KeepTogether(blocks) if blocks else Spacer(1, 0)
    colw = AVAIL / n - 6
    imgs, caps = [], []
    for path, cap in pairs:
        full = os.path.join(HERE, path) if path else ""
        if path and os.path.exists(full):
            img = Image(full)
            ratio = img.imageHeight / img.imageWidth
            w = min(colw, (58 * mm) / max(ratio, 0.01))
            img.drawWidth = w
            img.drawHeight = w * ratio
            imgs.append(img)
        else:
            imgs.append(Paragraph("", sty["figcap"]))
        caps.append(Paragraph(inline(cap), sty["figcap"]))
    widths = [AVAIL / n] * n
    if n == 1:
        block = KeepTogether([imgs[0], Spacer(1, 3), caps[0]])
        return block
    img_row = Table([imgs], colWidths=widths)
    cap_row = Table([caps], colWidths=widths)
    for t in (img_row, cap_row):
        t.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 2), ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ("TOPPADDING", (0, 0), (-1, -1), 1), ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
        ]))
    return KeepTogether([img_row, Spacer(1, 3), cap_row])


def build(md_path, cfg, out_path):
    sty = styles()
    raw = open(md_path, encoding="utf-8").read().split("\n")
    # 지시자 뽑기
    doc_line = ""
    cover = ""
    body_lines = []
    for ln in raw:
        m = re.match(r"^<!--\s*doc:\s*(.+?)\s*-->\s*$", ln)
        if m:
            doc_line = m.group(1)
            continue
        m = re.match(r"^<!--\s*cover:\s*(.+?)\s*-->\s*$", ln)
        if m:
            cover = m.group(1)
            continue
        if re.match(r"^<!--\s*tint\b.*-->\s*$", ln):
            continue
        body_lines.append(ln)
    body_lines = _fold_directives(body_lines)

    if cfg.get("cover_kind") == "title":
        # H1 한 줄과 이어지는 인용 블록을 표지로 옮긴다
        for k, ln in enumerate(body_lines):
            if ln.strip().startswith("# "):
                cfg["cover_title"] = ln.strip()[2:].strip()
                body_lines[k] = ""
                j = k + 1
                quote = []
                while j < len(body_lines) and not body_lines[j].strip():
                    j += 1
                while j < len(body_lines) and body_lines[j].strip().startswith(">"):
                    quote.append(body_lines[j].strip()[1:].strip())
                    body_lines[j] = ""
                    j += 1
                cfg["cover_lines"] = [q for q in quote if q]
                break

    story = []
    cols_spec = None      # 바로 다음 표의 열 비율(<!-- cols 26 74 -->)
    pending = []          # 제목 블록 — 다음 덩이와 함께 놓는다

    def emit(f, stay=False):
        if stay:
            pending.append(f)
            return
        if pending:
            story.append(KeepTogether(pending + [f]))
            pending.clear()
        else:
            story.append(f)

    i = 0
    first_h1 = None
    while i < len(body_lines):
        ln = body_lines[i]
        s = ln.strip()
        if not s:
            i += 1
            continue
        if s in ("---", "***"):
            emit(Spacer(1, 4))
            i += 1
            continue
        if s.startswith("```"):
            j = i + 1
            buf = []
            while j < len(body_lines) and not body_lines[j].strip().startswith("```"):
                buf.append(body_lines[j].rstrip())
                j += 1
            txt = "<br/>".join(inline(b).replace(" ", "&nbsp;") or "&nbsp;" for b in buf)
            box = Table([[Paragraph(txt, sty["code"])]], colWidths=[AVAIL])
            box.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), CODEBG),
                ("BOX", (0, 0), (-1, -1), 0.4, HAIR),
                ("LEFTPADDING", (0, 0), (-1, -1), 7), ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]))
            emit(Spacer(1, 3))
            emit(KeepTogether(box))
            emit(Spacer(1, 6))
            i = j + 1
            continue
        mcols = re.match(r"^<!--\s*cols\s+([\d\s]+?)\s*-->$", s)
        if mcols:
            cols_spec = [int(x) for x in mcols.group(1).split()]
            i += 1
            continue
        if s in ("<!-- break -->", "<!-- pagebreak -->"):
            story.append(PageBreak())
            i += 1
            continue
        m = re.match(r"^<!--\s*stats:\s*(.+?)\s*-->$", s)
        if m:
            cards = stats_cards(m.group(1), sty, AVAIL)
            if cards:
                emit(cards)
            i += 1
            continue
        if s.startswith("<!--"):
            kind, payload = _directive(s)
            if kind == "pull":
                emit(Spacer(1, 4)); emit(Paragraph(inline(payload), sty["pull"])); emit(Spacer(1, 8))
            elif kind in ("wide", "fig"):
                emit(Spacer(1, 3))
                emit(_figure_block(payload, kind, sty, cfg))
                emit(Spacer(1, 8))
            i += 1
            continue
        if s.startswith("|"):
            j = i
            block = []
            while j < len(body_lines) and body_lines[j].strip().startswith("|"):
                block.append(body_lines[j].strip())
                j += 1
            t = parse_table(block, sty, AVAIL, cols=cols_spec)
            cols_spec = None
            if t is not None:
                # 큰 표는 통째로 묶지 않는다 — 쪽 끝에서 표가 통째로 밀려 빈 반 쪽이 생기는 것을 막고,
                # 머리행을 반복해(repeatRows) 다음 쪽에서 이어지게 한다.
                try:
                    h = t.wrap(AVAIL, PAGE_H)[1]
                except Exception:
                    h = 0.0   # KeepTogether로 감싼 작은 표 — 그대로 묶어 놓는다
                if h > 150:
                    if pending:
                        # 표 앞 라벨(**기대 결과** 등)이 쪽 끝에 홀로 남지 않게 — 45mm 미만이면 함께 넘긴다
                        story.append(CondPageBreak(45 * mm))
                        story.extend(pending)
                        pending.clear()
                    story.append(Spacer(1, 2))
                    story.append(t)
                    story.append(Spacer(1, 7))
                else:
                    emit(Spacer(1, 2), stay=True)
                    emit(t)
                    emit(Spacer(1, 7))
            i = j
            continue
        if s.startswith("#"):
            level = len(s) - len(s.lstrip("#"))
            text = s[level:].strip()
            if level == 1:
                first_h1 = text if first_h1 is None else first_h1
                if cover_image_fails(cfg):
                    emit(Paragraph(inline(text), sty["h1"]))
                    emit(Spacer(1, 6))
                i += 1
                continue
            key = {2: "h2", 3: "h3", 4: "h4"}.get(level, "h4")
            if level == 2:
                block = Table([[Paragraph(inline(text), sty["h2"])]], colWidths=[AVAIL])
                block.setStyle(TableStyle([
                    ("LINEABOVE", (0, 0), (-1, 0), 2.4, ACCENT),   # 장 표시 — 먹빛 붉은 괘선
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("LINEBELOW", (0, 0), (-1, -1), 0.7, INK),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]))
                block.keepWithNext = 1
                if not pending:
                    story.append(CondPageBreak(190))   # 제목이 쪽 끝에 홀로 남지 않게 (인용·표까지 함께)
                emit(Spacer(1, 14), stay=True)
                emit(block, stay=True)
                emit(Spacer(1, 4), stay=True)
            else:
                if key == "h3":
                    if not pending:
                        story.append(CondPageBreak(86))
                    emit(Paragraph(inline(text), sty[key]), stay=True)
                else:
                    emit(Paragraph(inline(text), sty[key]))
            i += 1
            continue
        if s.startswith(">"):
            j = i
            buf = []
            while j < len(body_lines) and body_lines[j].strip().startswith(">"):
                buf.append(body_lines[j].strip()[1:].strip())
                j += 1
            inner = "<br/>".join(inline(b) for b in buf if b)
            box = Table([[Paragraph(inner, sty["quote"])]], colWidths=[AVAIL])
            box.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), BEIGE),
                ("LINEBEFORE", (0, 0), (0, -1), 2.2, GREY),
                ("LEFTPADDING", (0, 0), (-1, -1), 9), ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]))
            emit(Spacer(1, 3))
            emit(box)
            emit(Spacer(1, 8))
            i = j
            continue
        if re.match(r"^([-*])\s+", s) or re.match(r"^\d+\.\s+", s):
            j = i
            while j < len(body_lines):
                cur = body_lines[j].strip()
                if not (re.match(r"^([-*])\s+", cur) or re.match(r"^\d+\.\s+", cur)):
                    break
                m = re.match(r"^([-*])\s+(.*)$", cur) or re.match(r"^(\d+)\.\s+(.*)$", cur)
                mark = "•" if m.group(1) in "-*" else m.group(1) + "."
                emit(Paragraph(inline(m.group(2)), sty["bullet"], bulletText=mark))
                j += 1
            emit(Spacer(1, 3))
            i = j
            continue
        # 문단 — 빈 줄까지 모은다
        j = i
        buf = []
        while j < len(body_lines) and body_lines[j].strip() and not re.match(
                r"^(#|\||>|```|---|\*\*\*|[-*]\s|\d+\.\s)", body_lines[j].strip()):
            buf.append(body_lines[j].strip())
            j += 1
        text = " ".join(buf)
        # 표·그림 앞의 짧은 굵은 라벨(**…**)은 다음 덩이와 함께 놓는다 — 라벨만 남는 쪽을 막는다
        label = bool(re.fullmatch(r"\*\*[^*]{1,60}\*\*", text.strip()))
        emit(Paragraph(inline(text), sty["lead"] if len(story) < 3 else sty["body"]), stay=label)
        i = j

    doc = BaseDocTemplate(out_path, pagesize=A4, leftMargin=LM, rightMargin=RM,
                          topMargin=TM, bottomMargin=BM, title=cfg.get("header_left", ""),
                          author="송창기", subject="ATC-MCP-2026-02")
    frame = Frame(LM, BM, AVAIL, PAGE_H - TM - BM, id="body", leftPadding=0, rightPadding=0,
                  topPadding=0, bottomPadding=0)

    def chrome(canv, d):
        canv.saveState()
        canv.setFont("Sans", 7.2)
        canv.setFillColor(GREY)
        canv.drawString(LM, PAGE_H - 13 * mm, cfg["header_left"])
        canv.drawRightString(PAGE_W - RM, PAGE_H - 13 * mm, cfg["header_right"])
        canv.setFont("Sans", 7.2)
        canv.drawString(LM, 11 * mm, AUTHOR)
        canv.setFont("SansB", 7.6)
        canv.drawCentredString(PAGE_W / 2, 11 * mm, str(canv.getPageNumber()))
        canv.setFont("Sans", 7.2)
        canv.setFillColor(GREY)
        canv.drawRightString(PAGE_W - RM, 11 * mm, DATE)
        canv.restoreState()

    def cover_page(canv, d):
        if cfg.get("cover_kind") == "title":
            canv.saveState()
            y = PAGE_H - 32 * mm
            canv.setFont("Sans", 7.6)
            canv.setFillColor(GREY)
            canv.drawString(LM, y, cfg.get("kicker", ""))
            canv.drawRightString(PAGE_W - RM, y, cfg.get("kicker_right", ""))
            y -= 14 * mm
            canv.setFillColor(INK)
            canv.setFont("Serif", 20.5)
            for line in _wrap(cfg.get("cover_title", ""), "Serif", 20.5, AVAIL):
                canv.drawString(LM, y, line)
                y -= 10.5 * mm
            y -= 4 * mm
            lines = cfg.get("cover_lines") or []
            if lines:
                inner_w = AVAIL - 20
                paras = [Paragraph(inline(l), sty["quote"]) for l in lines]
                heights = [p.wrapOn(canv, inner_w, PAGE_H)[1] for p in paras]
                h = sum(heights) + 16
                canv.setFillColor(BEIGE)
                canv.rect(LM, y - h, AVAIL, h, stroke=0, fill=1)
                canv.setFillColor(GREY)
                canv.rect(LM, y - h, 2.2, h, stroke=0, fill=1)
                yy = y - 8
                for p, ph in zip(paras, heights):
                    p.drawOn(canv, LM + 10, yy - ph)
                    yy -= ph
            st = cfg.get("cover_stats") or []
            if st:
                y2 = y - h - 18 * mm
                canv.setStrokeColor(RULE)
                canv.setLineWidth(0.5)
                canv.line(LM, y2 + 10 * mm, PAGE_W - RM, y2 + 10 * mm)
                colw = AVAIL / len(st)
                for k, (val, label) in enumerate(st):
                    x = LM + k * colw
                    canv.setFont("SansB", 17)
                    canv.setFillColor(INK)
                    canv.drawString(x, y2, val)
                    canv.setFont("Sans", 7.6)
                    canv.setFillColor(GREY)
                    canv.drawString(x, y2 - 5.6 * mm, label)
            toc = cfg.get("cover_contents") or []
            if toc:
                ty = y2 - 26 * mm
                canv.setFont("Sans", 7.0)
                canv.setFillColor(GREY)
                canv.drawString(LM, ty, cfg.get("cover_contents_title", "이 문서의 구성"))
                ty -= 3 * mm
                canv.setStrokeColor(RULE)
                canv.setLineWidth(0.5)
                canv.line(LM, ty, PAGE_W - RM, ty)
                ty -= 6.4 * mm
                half = (len(toc) + 1) // 2
                colw2 = AVAIL / 2
                for k, (num, title) in enumerate(toc):
                    cx = LM + (k // half) * colw2
                    cy = ty - (k % half) * 8.2 * mm
                    canv.setFont("SansB", 8.2)
                    canv.setFillColor(ACCENT)
                    canv.drawString(cx, cy, num)
                    canv.setFont("Sans", 8.6)
                    canv.setFillColor(INK)
                    canv.drawString(cx + 9 * mm, cy, title[:34])
            canv.setFont("Sans", 7.6)
            canv.setFillColor(GREY)
            canv.drawString(LM, 24 * mm, "「고문서 한 장」 · 팀 창기창기 · 접수번호 0381")
            canv.drawRightString(PAGE_W - RM, 24 * mm, "github.com/changgi/archive-tools")
            canv.restoreState()
            return
        img = cfg.get("cover_image")
        path = os.path.join(HERE, img) if img else ""
        if path and os.path.exists(path):
            band = PAGE_W * (828 / 1500)
            canv.drawImage(path, 0, PAGE_H - band, width=PAGE_W, height=band, mask=None)
            top = PAGE_H - band
        else:
            top = PAGE_H - 30 * mm
        canv.saveState()
        y = top - 24 * mm
        canv.setFont("Sans", 7.6)
        canv.setFillColor(GREY)
        canv.drawString(LM, y, cfg.get("kicker", ""))
        canv.drawRightString(PAGE_W - RM, y, cfg.get("kicker_right", ""))
        y -= 16 * mm
        canv.setFont("Serif", 30)
        canv.setFillColor(INK)
        canv.drawString(LM, y, cfg.get("title", ""))
        y -= 12 * mm
        canv.setFont("Serif", 12.6)
        canv.setFillColor(colors.HexColor("#4A453C"))
        canv.drawString(LM, y, cfg.get("subtitle", ""))
        y -= 8 * mm
        canv.setFont("Sans", 8.4)
        canv.setFillColor(GREY)
        canv.drawString(LM, y, cfg.get("tech", ""))
        y -= 10 * mm
        canv.setStrokeColor(RULE)
        canv.setLineWidth(0.8)
        canv.line(LM, y, PAGE_W - RM, y)
        y -= 12 * mm
        canv.setFont("Serif", 10.2)
        canv.setFillColor(INK)
        for line in (cfg.get("lead") or "").split("\n"):
            canv.drawString(LM, y, line)
            y -= 7.2 * mm
        # 아래쪽 메타 격자
        meta = cfg.get("meta") or []
        if meta:
            base_y = 60 * mm
            col2 = PAGE_W / 2 + 4 * mm
            canv.setStrokeColor(RULE)
            canv.setLineWidth(0.5)
            canv.line(LM, base_y + 8 * mm, PAGE_W - RM, base_y + 8 * mm)
            for r, row in enumerate(meta):
                yy = base_y + 1.5 * mm - r * 9.5 * mm
                canv.setFont("Sans", 7.2)
                canv.setFillColor(GREY)
                canv.drawString(LM, yy, row[0])
                canv.setFont("Sans", 8.4)
                canv.setFillColor(INK)
                canv.drawString(LM + 24 * mm, yy, _fit(canv, row[1], 8.4, col2 - 6 * mm - (LM + 24 * mm)))
                canv.setFont("Sans", 7.2)
                canv.setFillColor(GREY)
                canv.drawString(col2, yy, row[2])
                canv.setFont("Sans", 8.4)
                canv.setFillColor(INK)
                canv.drawString(col2 + 24 * mm, yy, _fit(canv, row[3], 8.4, PAGE_W - RM - (col2 + 24 * mm) - 14 * mm))
        # 인장
        seal = cfg.get("seal")
        if seal:
            canv.setFillColor(ACCENT)
            canv.rect(PAGE_W - RM - 12 * mm, 34 * mm, 12 * mm, 12 * mm, stroke=0, fill=1)
            canv.setFillColor(colors.white)
            canv.setFont("Serif", 9)
            canv.drawCentredString(PAGE_W - RM - 6 * mm, 38 * mm, seal)
        canv.restoreState()

    doc.addPageTemplates([
        PageTemplate(id="cover", frames=[Frame(LM, BM, AVAIL, PAGE_H - TM - BM)], onPage=cover_page),
        PageTemplate(id="body", frames=[frame], onPage=chrome),
    ])
    # 표지 다음에 본문
    from reportlab.platypus import NextPageTemplate
    flow = [NextPageTemplate("body"), PageBreak()] + story
    if pending:
        story.extend(pending)
        pending.clear()
    doc.build(flow)
    return out_path


def cover_image_fails(cfg):
    img = cfg.get("cover_image")
    return not (img and os.path.exists(os.path.join(HERE, img)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--doc", choices=sorted(DOCS), required=True)
    ap.add_argument("--md", default="")
    ap.add_argument("--out", default="")
    a = ap.parse_args()
    fonts()
    cfg = DOCS[a.doc]
    md = os.path.join(HERE, a.md or cfg["md"])
    out = os.path.join(HERE, a.out or cfg["out"])
    build(md, cfg, out)
    size = os.path.getsize(out)
    print(f"→ {out} ({size:,}B)")


if __name__ == "__main__":
    main()
