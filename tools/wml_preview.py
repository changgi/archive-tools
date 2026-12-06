#!/usr/bin/env python3
"""wml_preview.py — WordprocessingML 2003 `.doc` 미리보기(HTML + 스크린샷 + 쪽수 추정)

워드가 없는 리눅스에서 「이 .doc이 어떻게 조판되는지」를 눈으로 확인하기 위한 도구입니다.
WordML을 그대로 읽어 A4 한 쪽(위 23mm · 좌우 20mm · 폭 9638twip = 642.5px)로 HTML을 만들고,
Chromium으로 그려 스크린샷을 찍고 **쪽수를 추정**합니다(1쪽 = 14400twip = 960px).

  python3 tools/wml_preview.py reports/student-report/xxx.doc --out browser/preview
  python3 tools/wml_preview.py a.doc b.doc --shot          # 스크린샷까지

한계 — 워드의 줄바꿈·표 높이 계산과 100% 같지는 않습니다. 쪽수는 **추정**이며,
2쪽 계약을 확인할 때 10% 여유를 두고 판단합니다.
"""
from __future__ import annotations

import argparse
import html
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

W = "{http://schemas.microsoft.com/office/word/2003/wordml}"
TWIP_PX = 1.3333 / 20  # 1twip = 1/20pt, 1pt = 1.3333px (96dpi)
PAGE_H_PX = 14400 * TWIP_PX  # 960px — A4 높이 - 위아래 여백
CONTENT_W_PX = 9638 * TWIP_PX  # 642.5px


def w(el, name: str, default=None):
    e = el.find(W + name)
    if e is None:
        return default
    return e.get(W + "w", e.get("w", default))


def align(el) -> str:
    jc = el.find(W + "pPr/" + W + "jc")
    if jc is None:
        return "left"
    v = jc.get(W + "val")
    return {"both": "justify", "center": "center", "right": "right", "left": "left"}.get(v, "left")


def run_html(r) -> str:
    rpr = r.find(W + "rPr")
    text = "".join(t.text or "" for t in r.findall(W + "t"))
    if not text:
        return ""
    sz, bold, color, under, italic = 20, False, "000000", False, False
    if rpr is not None:
        s = rpr.find(W + "sz")
        if s is not None:
            sz = int(s.get(W + "val", 20))
        bold = rpr.find(W + "b") is not None
        italic = rpr.find(W + "i") is not None
        under = rpr.find(W + "u") is not None
        c = rpr.find(W + "color")
        if c is not None:
            color = c.get(W + "val", "000000")
    style = f"font-size:{sz / 2:.1f}pt;color:#{color}"
    if bold:
        style += ";font-weight:700"
    if italic:
        style += ";font-style:italic"
    if under:
        style += ";text-decoration:underline"
    return f'<span style="{style}">{html.escape(text)}</span>'


def para_html(p) -> tuple[str, float]:
    ppr = p.find(W + "pPr")
    shade = ""
    border = ""
    before = after = 0.0
    line = 1.15
    left = first = 0.0
    brk = False
    if ppr is not None:
        if ppr.find(W + "pageBreakBefore") is not None:
            brk = True
        sp = ppr.find(W + "spacing")
        if sp is not None:
            before = float(sp.get(W + "before", 0)) * TWIP_PX
            after = float(sp.get(W + "after", 0)) * TWIP_PX
            line = float(sp.get(W + "line", 280)) / 240.0
        ind = ppr.find(W + "ind")
        if ind is not None:
            left = float(ind.get(W + "left", 0)) * TWIP_PX
            first = float(ind.get(W + "first-line", 0)) * TWIP_PX
        shd = ppr.find(W + "shd")
        if shd is not None:
            shade = f"background:#{shd.get(W + 'fill')};"
        bd = ppr.find(W + "pBdr")
        if bd is not None:
            b = bd.find(W + "bottom")
            if b is not None:
                border = f"border-bottom:{max(1.0, int(b.get(W + 'sz', 6)) / 8):.1f}pt solid #{b.get(W + 'color', '808080')};"
    runs = "".join(run_html(r) for r in p.findall(W + "r"))
    inner = runs if runs else "&nbsp;"
    style = (f"margin:{before:.1f}px 0 {after:.1f}px 0;line-height:{line:.2f};text-align:{align(p)};"
             f"padding-left:{left:.1f}px;text-indent:{first:.1f}px;{shade}{border}")
    page = ' data-page-break="1"' if brk else ""
    return f'<div class="p"{page} style="{style}">{inner}</div>', before + after


def table_html(tbl) -> str:
    grid = [float(g.get(W + "w", 0)) * TWIP_PX for g in tbl.findall(W + "tblGrid/" + W + "gridCol")]
    pr = tbl.find(W + "tblPr")
    ecol, esz = "595959", 4
    if pr is not None:
        bd = pr.find(W + "tblBorders")
        if bd is not None:
            top = bd.find(W + "top")
            if top is not None:
                ecol = top.get(W + "color", ecol)
                esz = int(top.get(W + "sz", esz))
    bpx = max(0.5, esz / 8)
    out = [f'<table style="border-collapse:collapse;width:{sum(grid):.1f}px;table-layout:fixed;'
           f'border:{bpx:.1f}pt solid #{ecol};margin:0 auto">']
    if grid:
        out.append("<colgroup>" + "".join(f'<col style="width:{g:.1f}px">' for g in grid) + "</colgroup>")
    for tr in tbl.findall(W + "tr"):
        out.append("<tr>")
        for tc in tr.findall(W + "tc"):
            tcpr = tc.find(W + "tcPr")
            shade = ""
            if tcpr is not None:
                shd = tcpr.find(W + "shd")
                if shd is not None:
                    shade = f"background:#{shd.get(W + 'fill')};"
            cell = "".join(para_html(p)[0] for p in tc.findall(W + "p"))
            out.append(f'<td style="border:{bpx:.1f}pt solid #{ecol};vertical-align:middle;{shade}">{cell}</td>')
        out.append("</tr>")
    out.append("</table>")
    return "".join(out)


def doc_html(xml: str, title: str) -> str:
    root = ET.fromstring(xml)
    body = root.find(W + "body")
    blocks = []
    for el in list(body):
        if el.tag == W + "p":
            blocks.append(para_html(el)[0])
        elif el.tag == W + "tbl":
            blocks.append(table_html(el))
        elif el.tag == W + "sectPr":
            continue
        elif el.tag.endswith("sect"):
            for sub in list(el):
                if sub.tag == W + "p":
                    blocks.append(para_html(sub)[0])
                elif sub.tag == W + "tbl":
                    blocks.append(table_html(sub))
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><style>
@page {{ size: A4; margin: 0 }}
body {{ margin:0; background:#e8e2d4; font-family:'Noto Serif KR','Nanum Myeongjo','Apple SD Gothic Neo',serif;
  -webkit-font-smoothing:antialiased }}
.sheet {{ width:{CONTENT_W_PX}px; margin:0 auto; background:#fff; padding:24.2px 0 10px;
  box-shadow:0 2px 18px rgba(0,0,0,.18); color:#111 }}
.p {{ word-break:break-word; overflow-wrap:anywhere }}
td .p {{ margin:0.4px 0 }}
.hdr {{ width:{CONTENT_W_PX}px; margin:0 auto 6px; font:12px/1.4 system-ui; color:#6b5b3e; letter-spacing:.06em }}
.brk {{ height:0; border-top:2px dashed #c4964a; margin:14px 0; position:relative }}
.brk span {{ position:absolute; right:0; top:-10px; background:#e8e2d4; color:#8a6b3f; font:11px system-ui; padding:0 6px }}
</style></head><body>
<div class="hdr">{html.escape(title)}</div>
<div class="sheet" id="sheet">{''.join(blocks)}</div>
</body></html>"""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--out", default="browser/wml-preview")
    ap.add_argument("--shot", action="store_true", help="Chromium 스크린샷까지")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    pages: list[tuple[str, float, int]] = []
    for f in a.files:
        p = Path(f)
        raw = p.read_bytes()
        bom = raw[:3] == b"\xef\xbb\xbf"
        xml = raw.decode("utf-8-sig")
        h = doc_html(xml, p.name)
        hp = out / (re.sub(r"[^\w.-]+", "_", p.stem)[:60] + ".html")
        hp.write_text(h, encoding="utf-8")

        height, p2 = 0.0, 0.0
        breaks = h.count('data-page-break="1"')
        if a.shot:
            from playwright.sync_api import sync_playwright
            with sync_playwright() as pw:
                b = pw.chromium.launch()
                pg = b.new_page(viewport={"width": int(CONTENT_W_PX) + 40, "height": 1400},
                                device_scale_factor=2)
                pg.goto(hp.resolve().as_uri(), wait_until="domcontentloaded", timeout=60000)
                m = pg.evaluate("""() => {
                  const sh = document.getElementById('sheet');
                  const box = sh.getBoundingClientRect();
                  const brk = sh.querySelector('[data-page-break=\"1\"]');
                  return { h: box.height, brk: brk ? (brk.getBoundingClientRect().top - box.top) : null };
                }""")
                height = m["h"]; p2 = height - (m["brk"] or 0)
                shot = out / (re.sub(r"[^\w.-]+", "_", p.stem)[:60] + ".png")
                pg.screenshot(path=str(shot), full_page=True)
                b.close()
        est = (1 + (-(-p2 // PAGE_H_PX))) if p2 else ((-(-height // PAGE_H_PX)) if height else 0)
        print(f"{p.name}  BOM={'예' if bom else '아니오'}  쪽나눔={breaks}  1쪽={height - p2:.0f}px  2쪽={p2:.0f}px  "
              f"추정쪽수={max(1, est):.0f}  → {hp}")
        pages.append((p.name, height, breaks))
    return 0


if __name__ == "__main__":
    sys.exit(main())
