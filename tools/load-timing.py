#!/usr/bin/env python3
"""첫 화면 체감 속도 실측 — 3D 페이지가 '빈 화면'으로 보이는 시간을 잰다.

Playwright(Chromium)로 모바일 390×844 · 느린 회선(4G 하한)에서 열어
  · 첫 그림(FCP) · 가장 큰 그림(LCP)
  · 로딩 안내가 사라진 때(#load gone/off) · 스크립트 준비(__ready)
  · 포스터 이미지가 그려진 때
를 잰다. UTF-8 스트리밍을 끄고(HTML 전체를 받은 뒤 파싱) 실제 모바일 사파리와
비슷하게 만든다.

  python3 tools/load-timing.py                       # 기본 3쪽(운영)
  python3 tools/load-timing.py --url https://... --url https://...
  python3 tools/load-timing.py --throttle none       # 회선 제한 없이
  python3 tools/load-timing.py --json-out browser/load.json
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys

DEFAULT_URLS = [
    "https://changgi.github.io/archive-tools/presentation/3d.html",
    "https://changgi.github.io/archive-tools/presentation/gallery-3d.html",
]
# 4G 하한(느린 편) — Chrome DevTools 'Slow 4G'와 같은 값
THROTTLE = {"offline": False, "latency": 150, "downloadThroughput": int(1.6 * 1024 * 1024 / 8),
            "uploadThroughput": int(750 * 1024 / 8)}


async def measure(url: str, width: int, height: int, throttle: str, timeout: int) -> dict:
    from playwright.async_api import async_playwright

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_BIN") or None,
                                          args=["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=swiftshader"])
        ctx = await browser.new_context(viewport={"width": width, "height": height},
                                        device_scale_factor=2, is_mobile=True, has_touch=True)
        page = await ctx.new_page()
        cdp = await ctx.new_cdp_session(page)
        if throttle != "none":
            await cdp.send("Network.enable")
            await cdp.send("Network.emulateNetworkConditions", THROTTLE)
            await cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})  # 중급 안드로이드 체감
        await page.add_init_script("""
          window.__t0 = performance.now();
          window.__marks = {};
          new PerformanceObserver((l) => { for (const e of l.getEntries()) {
            if (e.name === 'first-contentful-paint') window.__marks.fcp = Math.round(e.startTime);
            if (e.entryType === 'largest-contentful-paint') window.__marks.lcp = Math.round(e.startTime);
          }}).observe({ type: 'paint', buffered: true });
          new PerformanceObserver((l) => { for (const e of l.getEntries())
            window.__marks.lcp = Math.round(e.startTime); }).observe({ type: 'largest-contentful-paint', buffered: true });
        """)
        errs = []
        page.on("pageerror", lambda e: errs.append(str(e)[:120]))
        t0 = asyncio.get_event_loop().time()
        await page.goto(url, wait_until="domcontentloaded", timeout=timeout * 1000)
        dcl = round((asyncio.get_event_loop().time() - t0) * 1000)
        # 로딩 안내가 사라질 때까지(또는 60초)
        gone_at = None
        for _ in range(600):
            state = await page.evaluate("""() => {
              const l = document.getElementById('load');
              const img = document.getElementById('openimg');
              return {
                gone: !l || l.classList.contains('off') || l.classList.contains('gone') ||
                      getComputedStyle(l).display === 'none' || Number(getComputedStyle(l).opacity) < 0.05,
                ready: !!window.__ready,
                poster: !!(img && img.complete && img.naturalWidth > 0),
                posterPainted: !!(img && img.complete && img.naturalWidth > 0 && img.getBoundingClientRect().width > 0),
                fcp: window.__marks.fcp ?? null, lcp: window.__marks.lcp ?? null,
                paint: (performance.getEntriesByType('paint')[0] || {}).startTime ?? null,
                now: Math.round(performance.now()),
              };
            }""")
            if state["gone"]:
                gone_at = state["now"]
                break
            await page.wait_for_timeout(100)
        await page.wait_for_timeout(600)
        state = await page.evaluate("""() => ({
          ready: !!window.__ready,
          fcp: window.__marks.fcp ?? null, lcp: window.__marks.lcp ?? null,
          transfer: performance.getEntriesByType('resource').reduce((n, r) => n + (r.transferSize || 0), 0),
          docTransfer: (performance.getEntriesByType('navigation')[0] || {}).transferSize || 0,
          docDecoded: (performance.getEntriesByType('navigation')[0] || {}).decodedBodySize || 0,
          resources: performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').pop(), start: Math.round(r.startTime), end: Math.round(r.responseEnd), size: r.transferSize })),
        })""")
        name = url.split("//")[-1].replace("/", "-").replace(".", "-")
        shot = os.path.join("browser", "load", f"{name}-{width}x{height}.png")
        os.makedirs(os.path.dirname(shot), exist_ok=True)
        await page.screenshot(path=shot)
        await browser.close()
    return {"url": url, "dcl": dcl, "load_gone": gone_at, "fcp": state.get("fcp"), "lcp": state.get("lcp"),
            "docTransfer": state.get("docTransfer"), "docDecoded": state.get("docDecoded"),
            "ready": state.get("ready"), "resources": state.get("resources"), "shot": shot, "errors": errs[:3]}


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", action="append", default=None)
    ap.add_argument("--width", type=int, default=390)
    ap.add_argument("--height", type=int, default=844)
    ap.add_argument("--throttle", default="slow4g", choices=["slow4g", "none"])
    ap.add_argument("--timeout", type=int, default=120)
    ap.add_argument("--json-out", default="")
    a = ap.parse_args()
    urls = a.url or DEFAULT_URLS
    out = []
    for u in urls:
        try:
            r = await measure(u, a.width, a.height, a.throttle, a.timeout)
        except Exception as e:  # noqa: BLE001
            print(f"[!] {u}\n    {type(e).__name__}: {e}")
            continue
        out.append(r)
        print(f"\n=== {u}")
        print(f"    문서 {r['docTransfer'] / 1024:.0f}KB 전송 / {r['docDecoded'] / 1024:.0f}KB 해제 · 첫 그림 {r['fcp']}ms · 큰 그림 {r['lcp']}ms")
        print(f"    DOM 준비 {r['dcl']}ms · 로딩 안내 사라짐 {r['load_gone']}ms · 준비 완료 {r['ready']}")
        for res in r["resources"][:6]:
            print(f"      자원 {res['name']} {res['start']}→{res['end']}ms {res['size']}B")
        if r["errors"]:
            print("      오류:", r["errors"])
        print("      스크린샷:", r["shot"])
    if a.json_out:
        os.makedirs(os.path.dirname(a.json_out) or ".", exist_ok=True)
        with open(a.json_out, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
        print("\njson:", a.json_out)
    sys.exit(0 if out else 1)


if __name__ == "__main__":
    asyncio.run(main())
