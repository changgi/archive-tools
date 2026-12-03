#!/usr/bin/env python3
"""모바일 뷰포트 UI 점검 — 가로 넘침 · 버튼 겹침 · 작은 글씨 · 누르기 어려운 크기.

Playwright(Python)로 실제 화면을 390×844(iPhone 14/15 크기)에서 열어 잰다.
「고문서 한 장」 발표자료 · 3D 전시관 · MCP 랜딩을 배포 뒤에 그대로 검사한다.

  pip install playwright && python3 -m playwright install chromium
  python3 tools/web-ui-audit.py                       # 기본 URL 4곳
  python3 tools/web-ui-audit.py --url https://...     # 한 곳만
  python3 tools/web-ui-audit.py --width 360 --height 800 --shot-dir browser/audit

종료 코드: 결함이 하나도 없으면 0, 있으면 1. 스크린샷은 --shot-dir에 남는다.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys

DEFAULT_URLS = [
    "https://changgi.github.io/archive-tools/presentation/index.html",
    "https://changgi.github.io/archive-tools/presentation/deck.html",
    "https://changgi.github.io/archive-tools/presentation/lacuna.html",
    "https://changgi.github.io/archive-tools/examples/museum.html#ep17",
    "https://archive-tools-mcp.vercel.app/",
]

# 페이지 안에서 도는 점검 코드 — 결과는 JSON 한 덩어리로 돌려준다.
PROBE = r"""
() => {
  const vw = window.innerWidth, vh = window.innerHeight;
  const docW = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0);
  const docOverflow = docW - vw;
  const label = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = (el.className && typeof el.className === 'string')
      ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const txt = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28);
    return el.tagName.toLowerCase() + id + cls + (txt ? ' “' + txt + '”' : '');
  };
  const rect = (el) => el.getBoundingClientRect();
  const visible = (el) => {
    const r = rect(el);
    const st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'
      && Number(st.opacity) > 0.05;
  };

  // 1) 뷰포트보다 넓은 요소 — 화면 밖으로 밀어 둔 것(건너뛰기 링크, 닫힌 서랍)은 뺀다
  const wide = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const r = rect(el);
    if (r.left <= -500) continue;                       // 화면 왼쪽 밖에 숨긴 접근성 요소
    if (r.left >= vw - 1 && docOverflow <= 1) continue; // 오른쪽 밖에 접어 둔 패널(넘침 없음)
    if (r.width <= vw + 1 && r.right <= vw + 1 && r.left >= -1) continue;
    const st = getComputedStyle(el);
    // 넘침을 스스로 감추는 조상(overflow:hidden/auto)이 있으면 화면에는 안 새어 나온다
    let clipped = false;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p);
      if (['hidden', 'auto', 'scroll', 'clip'].includes(ps.overflowX)) { clipped = true; break; }
    }
    if (clipped) continue;
    if (st.position === 'fixed' && r.width > vw) { /* 고정 배경은 따로 본다 */ }
    wide.push({ el: label(el), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
    if (wide.length > 12) break;
  }

  // 1b) 넘치는 내용을 잘라 숨긴 곳(overflow) — 넘침이 없어도 화면 밖으로 잘린 글자가 있는지
  //     이미지·장식의 의도적 삐침(scale 1.02 포스터 등)은 글이 아니므로 빼고, 글자가 잘린 곳만 센다.
  const textClipped = (el) => {
    const r = rect(el);
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!(n.textContent || '').trim()) continue;
      const p = n.parentElement;
      if (!p || !visible(p)) continue;
      const pr = rect(p);
      if (pr.width === 0) continue;
      if (pr.right > r.right + 2 || pr.left < r.left - 2) return true;
    }
    return false;
  };
  const clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const st = getComputedStyle(el);
    if (!['hidden', 'clip'].includes(st.overflowX)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 40 && textClipped(el)) {
      clipped.push({ el: label(el), scroll: el.scrollWidth, client: el.clientWidth });
      if (clipped.length > 8) break;
    }
  }

  // 2) 누를 수 있는 것들의 겹침 — 다른 판(오버레이)에 가려진 요소는 빼고, 실제로 눌리는 것만 비교한다
  const hitSelf = (el) => {
    const r = rect(el);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx >= vw || cy >= vh) return true;  // 화면 밖 — 가려졌는지 판정하지 않는다
    const hit = document.elementFromPoint(cx, cy);
    return !!hit && (hit === el || el.contains(hit));
  };
  const clickable = [...document.querySelectorAll('a[href], button, [role=button], input, select, summary')]
    .filter(visible).filter((el) => { const r = rect(el); return r.width >= 8 && r.height >= 8; })
    .filter(hitSelf);
  const overlaps = [];
  for (let i = 0; i < clickable.length; i++) {
    for (let j = i + 1; j < clickable.length; j++) {
      const a = clickable[i], b = clickable[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = rect(a), rb = rect(b);
      const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (ox > 2 && oy > 2 && ox * oy > 40) {
        overlaps.push({ a: label(a), b: label(b), area: Math.round(ox * oy) });
        if (overlaps.length > 12) break;
      }
    }
    if (overlaps.length > 12) break;
  }

  // 3) 작은 글씨 — 실제로 그려지는 크기(조상 transform 배율 반영)로 잰다.
  //    슬라이드처럼 통째로 축소해 보여 주는 문서(#stage)는 따로 세어 '확대해서 보는 문서'로 알린다.
  //    반대로 통째로 키워 보여 주는 문서(1920px 화면의 13.333in 덱)는 배율을 곱한 값을 쓴다 —
  //    8pt 라도 화면에 16px로 그려지면 사람이 읽는 크기는 충분하므로 통과로 본다.
  const scaleOf = (el) => {
    let s = 1;
    for (let n = el; n; n = n.parentElement) {
      const t = getComputedStyle(n).transform;
      if (t && t !== 'none') {
        const m = t.match(/matrix\(([^)]+)\)/);
        if (m) { const p = m[1].split(',').map(Number); s *= Math.min(Math.abs(p[0]), Math.abs(p[3])) || 1; }
      }
    }
    return s;
  };
  const small = [];
  let smallCount = 0, scaledCount = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = (n.textContent || '').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || !visible(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs >= 11) continue;
    const eff = fs * scaleOf(el);
    if (eff >= 11) continue;                                        // 통째로 키워 보여 주는 문서 — 화면에 그려지는 크기로 통과
    if (eff < fs * 0.85) { scaledCount++; continue; }                // 축소 렌더링 — 확대해서 보는 문서
    smallCount++;
    if (small.length < 8) small.push({ el: label(el), size: Math.round(fs * 10) / 10, text: t.slice(0, 24) });
  }

  // 4) 누르기 어려운 크기 (24px 미만)
  const tiny = [];
  for (const el of clickable) {
    const r = rect(el);
    if ((r.width < 24 || r.height < 24) && tiny.length < 8) {
      tiny.push({ el: label(el), w: Math.round(r.width), h: Math.round(r.height) });
    }
  }

  return { vw, vh, docW, overflow: docOverflow, wide, clipped, overlaps, smallCount, scaledCount,
           small, tiny, clickable: clickable.length };
}
"""


async def audit(url: str, width: int, height: int, shot_dir: str, wait_ms: int, shot_timeout: int = 90000) -> dict:
    from playwright.async_api import async_playwright

    errors: list[str] = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_BIN") or None,
                                          args=["--no-sandbox", "--enable-unsafe-swiftshader",
                                                "--use-gl=swiftshader"])
        ctx = await browser.new_context(viewport={"width": width, "height": height},
                                        device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        page.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        await page.goto(url, wait_until="load", timeout=90000)
        await page.wait_for_timeout(wait_ms)
        data = await page.evaluate(PROBE)
        name = (url.split("//")[-1].replace("/", "-").replace("#", "-").replace("?", "-"))[:80]
        shot = os.path.join(shot_dir, f"{name}-{width}x{height}.png")
        await page.screenshot(path=shot, full_page=False, timeout=shot_timeout)
        data["shot"] = shot
        data["errors"] = errors[:6]
        await browser.close()
    data["url"] = url
    return data


def verdict(d: dict) -> list[str]:
    bad = []
    if d["overflow"] > 1:
        bad.append(f"가로 넘침 {d['overflow']}px (문서 폭 {d['docW']} > 뷰포트 {d['vw']})")
    if d["wide"]:
        bad.append(f"뷰포트보다 넓은 요소 {len(d['wide'])}개")
    if d.get("clipped"):
        bad.append(f"넘침을 잘라 숨긴 곳 {len(d['clipped'])}곳")
    if d["overlaps"]:
        bad.append(f"겹친 버튼 {len(d['overlaps'])}쌍")
    if d["smallCount"]:
        bad.append(f"11px 미만 글씨 {d['smallCount']}곳")
    if d["tiny"]:
        bad.append(f"24px 미만 누를 것 {len(d['tiny'])}개")
    if d["errors"]:
        bad.append(f"콘솔 오류 {len(d['errors'])}건")
    return bad


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", action="append", default=None, help="점검할 주소(여러 번 가능)")
    ap.add_argument("--width", type=int, default=390)
    ap.add_argument("--height", type=int, default=844)
    ap.add_argument("--shot-dir", default="browser/audit")
    ap.add_argument("--wait", type=int, default=3500, help="로드 뒤 기다리는 ms(3D·애니메이션)")
    ap.add_argument("--shot-timeout", type=int, default=90000, help="스크린샷 한 장의 제한 ms(3D 페이지)")
    ap.add_argument("--json-out", default="")
    a = ap.parse_args()

    urls = a.url or DEFAULT_URLS
    os.makedirs(a.shot_dir, exist_ok=True)
    results, any_bad = [], False
    for u in urls:
        try:
            d = await audit(u, a.width, a.height, a.shot_dir, a.wait, a.shot_timeout)
        except Exception as e:  # noqa: BLE001 — 점검은 실패도 보고한다
            print(f"\n[!] {u}\n    열지 못했습니다: {type(e).__name__}: {str(e)[:200]}")
            any_bad = True
            continue
        bad = verdict(d)
        any_bad = any_bad or bool(bad)
        print(f"\n=== {u}")
        print(f"    뷰포트 {d['vw']}×{d['vh']} · 문서 폭 {d['docW']} · 누를 것 {d['clickable']}개 · 스크린샷 {d['shot']}")
        print("    " + ("OK — 결함 없음" if not bad else " / ".join(bad)))
        for w in d["wide"][:6]:
            print(f"      넓음: {w['el']} → {w['left']}~{w['right']}px ({w['w']}px)")
        for cl in d.get("clipped", [])[:6]:
            print(f"      잘림: {cl['el']} — 내용 {cl['scroll']}px / 보이는 폭 {cl['client']}px")
        for o in d["overlaps"][:6]:
            print(f"      겹침: {o['a']} ↔ {o['b']} ({o['area']}px²)")
        for s in d["small"][:6]:
            print(f"      작은 글씨 {s['size']}px: {s['el']} — “{s['text']}”")
        if d.get("scaledCount"):
            print(f"      (축소 렌더링 {d['scaledCount']}곳 — 통째로 줄여 보여 주는 문서라 확대로 읽어야 함)")
        for t in d["tiny"][:6]:
            print(f"      작은 버튼: {t['el']} {t['w']}×{t['h']}px")
        for e in d["errors"][:4]:
            print(f"      콘솔: {e}")
        results.append(d)

    if a.json_out:
        with open(a.json_out, "w", encoding="utf-8") as f:
            json.dump(results, f, ensure_ascii=False, indent=1)
        print("\njson:", a.json_out)
    print(f"\nRESULT: {'결함 있음' if any_bad else 'PASS'} — {len(results)}/{len(urls)}곳 점검")
    sys.exit(1 if any_bad else 0)


if __name__ == "__main__":
    asyncio.run(main())
